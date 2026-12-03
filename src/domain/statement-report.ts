import {z} from 'zod';
import {one,insertRow,type Transaction} from '../db/database.js';
import {contentHash,newId,opaquePayload,readOpaquePayload,sha256} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import {STATEMENT_REPORT,saveStatementReport,reportProjection,reportBodySchema,discrepancySchema,triageCommand,allowedTriage,triageEventHash,type TriageEventFact,type TriageState} from '../shared/statement-report.js';
import {statementComparison} from './statement-comparison.js';
interface ReportRow {id:string;owner_id:string;snapshot_identity:string;body:unknown;body_sha256:string;evidence_sha256:string;actor_sha256:string;request_id:string;created_at:Date;}
interface ItemRow {id:string;owner_id:string;report_id:string;item_sha256:string;item:unknown;created_at:Date;}
interface EventRow extends TriageEventFact {id:string;owner_id:string;event_sha256:string;request_id:string;created_at:Date;}
export const statementQueueQuery=z.object({owner_id:z.uuid(),report_id:z.uuid(),limit:z.coerce.number().int().min(1).max(20).default(20),cursor:z.string().min(1).max(8192).optional()}).strict();
const cursorSchema=z.object({protocol:z.literal(STATEMENT_REPORT),owner_id:z.uuid(),report_id:z.uuid(),evidence_sha256:z.string().regex(/^[a-f0-9]{64}$/),after:z.uuid(),expires_at:z.number().int().positive()}).strict();
async function ownerContext(tx:Transaction,owner:string){const row=await one<{owner:string|null;exists:boolean}>(tx,"SELECT current_setting('p07.owner_id',true) owner,EXISTS(SELECT 1 FROM p07.accounts WHERE id=$1) exists",[owner]);invariant(row?.owner===owner,'STATEMENT_OWNER_MISMATCH','账号核对范围不符。',403);invariant(row.exists,'STATEMENT_ACCOUNT_NOT_FOUND','核对账号不存在或不可访问。',404);}
function validateActor(actor:string,requestId:string){invariant(/^[a-f0-9]{64}$/.test(actor)&&z.uuid().safeParse(requestId).success,'STATEMENT_ACTOR_INVALID','运营记录身份不可核对。',503);}
const sortedItems=(rows:ItemRow[])=>rows.map(r=>discrepancySchema.parse(r.item)).sort((a,b)=>contentHash(a)<contentHash(b)?-1:contentHash(a)>contentHash(b)?1:0);
async function loadReport(tx:Transaction,owner:string,id:string){
 await ownerContext(tx,owner);const row=await one<ReportRow>(tx,'SELECT * FROM p07.statement_reports WHERE id=$1 AND owner_id=$2',[id,owner]);invariant(row,'STATEMENT_REPORT_NOT_FOUND','原比较报告不存在或不可访问。',404);
 const parsed=reportBodySchema.safeParse(row.body);invariant(parsed.success,'STATEMENT_REPORT_INTEGRITY','原比较报告结构不可核对。',503);const body=parsed.data;
 const items=(await tx.query<ItemRow>('SELECT * FROM p07.statement_discrepancies WHERE report_id=$1 AND owner_id=$2 ORDER BY id LIMIT 1501',[id,owner])).rows;
 const valid=body.discrepancy_count===body.comparison.counts.difference_rows&&items.length===body.discrepancy_count&&items.length<=1500&&items.every(r=>discrepancySchema.safeParse(r.item).success&&r.item_sha256===contentHash(r.item));
 invariant(valid&&body.comparison.scope.owner_id===owner&&row.snapshot_identity===contentHash({statement_sha256:body.comparison.statement_sha256,local_snapshot_sha256:body.comparison.local_snapshot_sha256})&&row.body_sha256===contentHash(body)&&row.evidence_sha256===contentHash({body,items:sortedItems(items)}),'STATEMENT_REPORT_INTEGRITY','原比较报告或差异摘要不完整。',503);
 return {row,body,items};
}
const reportView=(r:Awaited<ReturnType<typeof loadReport>>)=>({protocol:STATEMENT_REPORT,report_id:r.row.id,owner_id:r.row.owner_id,snapshot_identity:r.row.snapshot_identity,body:r.body,body_sha256:r.row.body_sha256,evidence_sha256:r.row.evidence_sha256,recorded_by_actor_sha256:r.row.actor_sha256,created_at:r.row.created_at.toISOString(),source_authenticity_verified:false as const,financial_resolution:false as const});
export async function saveReport(tx:Transaction,input:unknown,actor:string,requestId:string){
 const body=saveStatementReport.parse(input);validateActor(actor,requestId);
 const comparison=await statementComparison(tx,body.statement);
 invariant(comparison.statement_sha256===body.expected_statement_sha256&&comparison.local_snapshot_sha256===body.expected_local_snapshot_sha256,'STATEMENT_PREVIEW_STALE','比较输入或本地快照已变化，请重新预览。',409);
 const projected=reportProjection(comparison),owner=body.statement.owner_id;
 await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[owner+':statement-report:'+projected.snapshot_identity]);
 const old=await one<{id:string}>(tx,'SELECT id FROM p07.statement_reports WHERE owner_id=$1 AND snapshot_identity=$2',[owner,projected.snapshot_identity]);
 if(old)return {...reportView(await loadReport(tx,owner,old.id)),replayed:true};
 const id=newId();await insertRow(tx,'statement_reports',{id,owner_id:owner,snapshot_identity:projected.snapshot_identity,body:projected.body,body_sha256:projected.body_sha256,evidence_sha256:projected.evidence_sha256,actor_sha256:actor,request_id:requestId});
 for(const item of projected.items)await insertRow(tx,'statement_discrepancies',{id:newId(),owner_id:owner,report_id:id,item_sha256:contentHash(item),item});
 return {...reportView(await loadReport(tx,owner,id)),replayed:false};
}
export async function readReport(tx:Transaction,owner:string,id:string){return reportView(await loadReport(tx,owner,id));}
function eventFact(row:EventRow):TriageEventFact{return {discrepancy_id:row.discrepancy_id,sequence:row.sequence,from_state:row.from_state,to_state:row.to_state,reason_code:row.reason_code,evidence_sha256:row.evidence_sha256,actor_sha256:row.actor_sha256,action_key_sha256:row.action_key_sha256,previous_event_sha256:row.previous_event_sha256};}
async function eventChain(tx:Transaction,owner:string,id:string){
 const rows=(await tx.query<EventRow>('SELECT * FROM p07.statement_triage_events WHERE owner_id=$1 AND discrepancy_id=$2 ORDER BY sequence LIMIT 1001',[owner,id])).rows;
 invariant(rows.length<=1000,'STATEMENT_TRIAGE_INTEGRITY','差异跟进超出允许范围。',503);let state:TriageState='OPEN',prior:string|null=null;
 for(const [index,row]of rows.entries()){invariant(row.sequence===index+1&&row.discrepancy_id===id&&row.owner_id===owner&&row.from_state===state&&row.previous_event_sha256===prior&&allowedTriage(row.from_state,row.to_state,row.reason_code)&&row.event_sha256===triageEventHash(eventFact(row)),'STATEMENT_TRIAGE_INTEGRITY','原差异跟进链不可核对。',503);state=row.to_state;prior=row.event_sha256;}
 return {rows,state,version:rows.length,last_event_sha256:prior};
}
const eventView=(r:EventRow)=>({event_id:r.id,...eventFact(r),event_sha256:r.event_sha256,created_at:r.created_at.toISOString(),financial_resolution:false as const});
export async function readDiscrepancy(tx:Transaction,owner:string,id:string){
 await ownerContext(tx,owner);const item=await one<ItemRow>(tx,'SELECT * FROM p07.statement_discrepancies WHERE id=$1 AND owner_id=$2',[id,owner]);invariant(item,'STATEMENT_DISCREPANCY_NOT_FOUND','原差异不存在或不可访问。',404);
 await loadReport(tx,owner,item.report_id);const chain=await eventChain(tx,owner,id);return {protocol:STATEMENT_REPORT,discrepancy_id:id,report_id:item.report_id,item:discrepancySchema.parse(item.item),item_sha256:item.item_sha256,state:chain.state,version:chain.version,last_event_sha256:chain.last_event_sha256,events:chain.rows.map(eventView),financial_resolution:false as const};
}
export async function listDiscrepancies(tx:Transaction,input:unknown,secret:string){
 const query=statementQueueQuery.parse(input),report=await loadReport(tx,query.owner_id,query.report_id);let after='';let expires=Date.now()+15*60_000;
 if(query.cursor){const raw=cursorSchema.safeParse(readOpaquePayload(secret,query.cursor));invariant(raw.success,'STATEMENT_CURSOR_INVALID','差异队列游标不可核对。',400);const c=raw.data;invariant(c.owner_id===query.owner_id&&c.report_id===query.report_id&&c.evidence_sha256===report.row.evidence_sha256&&c.expires_at>Date.now()&&report.items.some(i=>i.id===c.after),'STATEMENT_CURSOR_STALE','差异队列范围或游标已变化。',409);after=c.after;expires=c.expires_at;}
 const all=report.items.filter(r=>!after||r.id>after),page=all.slice(0,query.limit),items=[];
 for(const row of page){const chain=await eventChain(tx,query.owner_id,row.id);items.push({discrepancy_id:row.id,report_id:row.report_id,item:discrepancySchema.parse(row.item),item_sha256:row.item_sha256,state:chain.state,version:chain.version,last_event_sha256:chain.last_event_sha256,financial_resolution:false as const});}
 return {protocol:STATEMENT_REPORT,report_id:query.report_id,evidence_sha256:report.row.evidence_sha256,total:report.items.length,items,next_cursor:all.length>query.limit?opaquePayload(secret,{protocol:STATEMENT_REPORT,owner_id:query.owner_id,report_id:query.report_id,evidence_sha256:report.row.evidence_sha256,after:page.at(-1)!.id,expires_at:expires}):null,financial_resolution:false as const};
}
export async function appendTriage(tx:Transaction,id:string,input:unknown,key:string,actor:string,requestId:string){
 const command=triageCommand.parse(input);invariant(z.uuid().safeParse(key).success,'IDEMPOTENCY_KEY_REQUIRED','跟进事件需要独立原动作标识。',400);validateActor(actor,requestId);await ownerContext(tx,command.owner_id);
 await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[command.owner_id+':statement-triage:'+id]);
 const current=await readDiscrepancy(tx,command.owner_id,id),chain=await eventChain(tx,command.owner_id,id),actionKey=sha256(key),old=chain.rows.find(r=>r.action_key_sha256===actionKey);
 if(old){invariant(old.sequence===command.expected_version+1&&old.to_state===command.to_state&&old.reason_code===command.reason_code&&old.evidence_sha256===command.evidence_sha256&&old.actor_sha256===actor,'STATEMENT_ACTION_CONFLICT','原跟进动作不能改作其他内容。',409);return {protocol:STATEMENT_REPORT,discrepancy_id:id,event:eventView(old),replayed:true,financial_resolution:false as const};}
 invariant(current.version===command.expected_version,'STATEMENT_TRIAGE_VERSION_CONFLICT','原差异跟进已变化，请重新读取。',409);
 invariant(allowedTriage(current.state,command.to_state,command.reason_code),'STATEMENT_TRIAGE_TRANSITION_INVALID','仅可记录开放、核对中或待来源补证。',409);
 const fact:TriageEventFact={discrepancy_id:id,sequence:current.version+1,from_state:current.state,to_state:command.to_state,reason_code:command.reason_code,evidence_sha256:command.evidence_sha256,actor_sha256:actor,action_key_sha256:actionKey,previous_event_sha256:current.last_event_sha256},eventId=newId();
 await insertRow(tx,'statement_triage_events',{id:eventId,owner_id:command.owner_id,...fact,event_sha256:triageEventHash(fact),request_id:requestId});
 const saved=await one<EventRow>(tx,'SELECT * FROM p07.statement_triage_events WHERE owner_id=$1 AND id=$2',[command.owner_id,eventId]);invariant(saved,'STATEMENT_TRIAGE_INTEGRITY','跟进事件未完整保存。',503);return {protocol:STATEMENT_REPORT,discrepancy_id:id,event:eventView(saved),replayed:false,financial_resolution:false as const};
}
