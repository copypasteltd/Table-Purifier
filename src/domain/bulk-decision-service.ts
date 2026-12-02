import type {Transaction} from '../db/database.js';
import {one} from '../db/database.js';
import type {Actor} from './models.js';
import {get} from './models.js';
import type {DecisionService} from './decision-service.js';
import type {Schema} from '../shared/contracts.js';
import {bulkDecisionRequest,bulkDecisionConfirm,type BulkRequest,type BulkSnapshot} from '../shared/bulk-decision.js';
import {recordMatchPredicate} from './result-query.js';
import {lockDecisionParent,preparedDecisionSession} from './decision-scope.js';
import {contentHash} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import {validateValue} from '../validation/schema.js';
const reasons={EXCLUDED:'记录已排除',MISSING_FIELD:'记录字段缺失',NO_ISSUE:'没有此字段的同类型问题',MULTIPLE_ISSUES:'同类型问题不唯一',ISSUE_CLOSED:'问题已非开放状态',ACTION_UNAVAILABLE:'问题不允许此动作',CALCULATED_OUTPUT:'计算输出不能直接覆盖',RESOLVED_VALUE:'已有明确值不能清空为待确认'};
async function buildScope(service:DecisionService,tx:Transaction,actor:Actor,runId:string,request:BulkRequest){
 const {result,binding}=await lockDecisionParent(service.results,tx,actor,runId,request.query.result_version);await preparedDecisionSession(tx,runId,result.id,request.new_session_id);await service.tasks.processingConsent(tx);
 const query=await service.results.queryRecords(tx,actor,runId,{...request.query,limit:1});invariant(query.query_sha256===request.query_sha256,'DECISION_SCOPE_STALE','筛选范围或显示字段已变化，请重新搜索后预览。',409);
 const field=binding.content.fields.find(f=>f.field_id===request.field_id);invariant(field,'DECISION_FIELD_INVALID','批量字段不属于当前规范。',400);if(request.action==='USER_VALUE')validateValue(field,request.user_value!);
 const q=request.query,rows=(await tx.query<{id:string;ordinal:number;disposition:string}>('SELECT r.id,r.ordinal,r.disposition FROM p07.records r WHERE r.result_id=$1 AND '+recordMatchPredicate+' ORDER BY r.ordinal LIMIT 1001 FOR SHARE OF r',[result.id,q.disposition,q.record_id,q.text,q.search_field_id])).rows;
 invariant(rows.length===query.matched_records&&rows.length<=1000,'DECISION_SCOPE_STALE','完整匹配范围与读取回执不符，不能截断批准。',409);
 const ids=rows.map(r=>r.id),values=ids.length?(await tx.query<{record_id:string;field_id:string;status:string;raw_text:string|null;typed_value:unknown;unit:string|null;transform_chain:unknown}>('SELECT record_id,field_id,status,raw_text,typed_value,unit,transform_chain FROM p07.field_values WHERE record_id=ANY($1::uuid[]) AND field_id=$2 ORDER BY record_id FOR SHARE',[ids,request.field_id])).rows:[];
 const issues=ids.length?(await tx.query<{id:string;record_id:string;field_id:string;status:string;allowed_decisions:string[];code:string}>('SELECT id,record_id,field_id,status,allowed_decisions,code FROM p07.issues WHERE result_id=$1 AND record_id=ANY($2::uuid[]) AND field_id=$3 AND code=$4 ORDER BY record_id,id FOR SHARE',[result.id,ids,request.field_id,request.issue_code])).rows:[];
 const decisions:Schema['Decision'][]=[],exceptions:BulkSnapshot['exceptions']=[],samples:{record_id:string;ordinal:number;field_status:string}[]=[];
 for(const row of rows){const cell=values.find(v=>v.record_id===row.id),matches=issues.filter(i=>i.record_id===row.id);let reason:keyof typeof reasons|null=null;
  if(row.disposition==='EXCLUDED')reason='EXCLUDED';else if(!cell)reason='MISSING_FIELD';else if(!matches.length)reason='NO_ISSUE';else if(matches.length!==1)reason='MULTIPLE_ISSUES';else if(matches[0]!.status!=='OPEN')reason='ISSUE_CLOSED';else if(!matches[0]!.allowed_decisions.includes(request.action))reason='ACTION_UNAVAILABLE';else if(field.value_rule&&request.action!=='KEEP_UNRESOLVED')reason='CALCULATED_OUTPUT';else if(request.action==='KEEP_UNRESOLVED'&&(cell.typed_value!==null||!['MISSING','CONFLICT','UNREADABLE'].includes(cell.status)))reason='RESOLVED_VALUE';
  if(reason){exceptions.push({record_id:row.id,reason});continue;}
  decisions.push({issue_id:matches[0]!.id,record_id:row.id,field_id:request.field_id,action:request.action,...(request.action==='USER_VALUE'?{user_value:request.user_value!}:{})});if(samples.length<5)samples.push({record_id:row.id,ordinal:row.ordinal,field_status:cell!.status});
 }
 const snapshot:BulkSnapshot={protocol:'P07-BULK-DECISION-SCOPE-1',request,run_id:runId,result_id:result.id,binding_sha256:binding.content_sha256,facts_sha256:contentHash({rows,values,issues}),matched_record_ids:ids,eligible_record_ids:decisions.map(d=>d.record_id),exceptions};
 return {result,snapshot,decisions,samples,scopeHash:contentHash(snapshot)};
}
export async function previewBulkDecision(service:DecisionService,tx:Transaction,actor:Actor,runId:string,input:unknown):Promise<Schema['BulkDecisionPreview']>{
 const request=bulkDecisionRequest.parse(input),built=await buildScope(service,tx,actor,runId,request),{snapshot,decisions}=built;
 const preview=decisions.length?await service.preview(tx,actor,runId,{expected_result_version:built.result.version,decisions,scope:{target_record_ids:snapshot.eligible_record_ids,predicate_hash:contentHash([...snapshot.eligible_record_ids].sort())}},{sessionId:request.new_session_id,bulkScope:snapshot}):null;
 if(!decisions.length)await tx.query('UPDATE p07.decision_previews SET superseded_at=clock_timestamp() WHERE session_id=$1 AND superseded_at IS NULL',[request.new_session_id]);
 const summary=Object.entries(reasons).map(([reason,label])=>({reason:label,count:snapshot.exceptions.filter(e=>e.reason===reason).length})).filter(r=>r.count>0);
 return {protocol:'P07-BULK-DECISION-1',run_id:runId,result_id:built.result.id,result_version:built.result.version,new_session_id:request.new_session_id,query_sha256:request.query_sha256,request_sha256:contentHash(request),scope_sha256:built.scopeHash,field_id:request.field_id,issue_code:request.issue_code,action:request.action,matched_records:snapshot.matched_record_ids.length,affected_records:decisions.length,exception_records:snapshot.exceptions.length,exception_summary:summary,sample_only:true,sample_records:built.samples,scope_kind:'ALL_MATCHING_RECORDS',original_result_unchanged:true,preview};
}
export async function confirmBulkDecision(service:DecisionService,tx:Transaction,actor:Actor,runId:string,input:unknown){
 const body=bulkDecisionConfirm.parse(input);await lockDecisionParent(service.results,tx,actor,runId,body.expected_result_version);
 const p=await get<{id:string;run_id:string;result_id:string;session_id:string;preview_sha256:string;expected_result_version:number;bulk_scope:BulkSnapshot|null;bulk_scope_sha256:string|null;expires_at:Date;superseded_at:Date|null}>(tx,'decision_previews',body.preview_id,true);
 invariant(p.bulk_scope&&p.run_id===runId&&p.session_id===body.new_session_id&&p.expected_result_version===body.expected_result_version&&p.preview_sha256===body.preview_hash&&p.bulk_scope_sha256===body.scope_sha256&&contentHash(p.bulk_scope)===body.scope_sha256&&p.expires_at.getTime()>Date.now()&&!p.superseded_at&&p.bulk_scope.eligible_record_ids.length===body.affected_records,'DECISION_PREVIEW_STALE','批量预览已失效，请重新核对完整范围与例外。',409);
 const old=await one(tx,'SELECT id FROM p07.decision_batches WHERE preview_id=$1',[p.id]);if(!old){const current=await buildScope(service,tx,actor,runId,p.bulk_scope.request);invariant(current.scopeHash===body.scope_sha256&&current.decisions.length===body.affected_records&&current.result.id===p.result_id,'DECISION_SCOPE_STALE','原筛选范围、记录或问题资格已变化，请重新预览。',409);}
 return service.submit(tx,actor,runId,{preview_id:body.preview_id,preview_hash:body.preview_hash,expected_result_version:body.expected_result_version},true);
}

export async function verifyBulkPreviewReply(service:DecisionService,tx:Transaction,actor:Actor,runId:string,input:unknown,value:Schema['BulkDecisionPreview']){
 const request=bulkDecisionRequest.parse(input),current=await buildScope(service,tx,actor,runId,request);invariant(current.scopeHash===value.scope_sha256&&current.decisions.length===value.affected_records,'DECISION_SCOPE_STALE','批量范围已变化，请重新预览。',409);
 if(value.preview){const stored=await get<{preview_sha256:string;superseded_at:Date|null;expires_at:Date}>(tx,'decision_previews',value.preview.preview_id);invariant(!stored.superseded_at&&stored.expires_at.getTime()>Date.now()&&stored.preview_sha256===value.preview.preview_hash,'DECISION_PREVIEW_STALE','预览已被新范围取代或到期。',409);}
}
export async function verifyBulkConfirmInput(service:DecisionService,tx:Transaction,actor:Actor,runId:string,input:unknown){
 const body=bulkDecisionConfirm.parse(input);await lockDecisionParent(service.results,tx,actor,runId,body.expected_result_version);
 const p=await get<{session_id:string;run_id:string;preview_sha256:string;bulk_scope:BulkSnapshot|null;bulk_scope_sha256:string|null;expires_at:Date;superseded_at:Date|null}>(tx,'decision_previews',body.preview_id,true);
 invariant(p.run_id===runId&&p.session_id===body.new_session_id&&p.preview_sha256===body.preview_hash&&p.bulk_scope_sha256===body.scope_sha256&&p.bulk_scope&&contentHash(p.bulk_scope)===body.scope_sha256&&p.bulk_scope.eligible_record_ids.length===body.affected_records&&!p.superseded_at&&p.expires_at.getTime()>Date.now(),'DECISION_PREVIEW_STALE','原批量批准快照已失效。',409);
 const session=await get<{status:string;cleanup_status:string;idle_expires_at:Date|null}>(tx,'agent_sessions',p.session_id,true);invariant(!['CLOSED','FAILED','CANCELED','INITIALIZATION_FAILED','RELEASING_RUNTIME'].includes(session.status)&&session.cleanup_status==='NOT_REQUESTED'&&(session.idle_expires_at?.getTime()??0)>Date.now(),'REWORK_SESSION_REQUIRED','原调整会话不可继续，请重新准备。',409);
}
