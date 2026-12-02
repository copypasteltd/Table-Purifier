import {decisionFacts,lockDecisionParent,preparedDecisionSession} from './decision-scope.js';
import type {BulkSnapshot} from '../shared/bulk-decision.js';
import type { Transaction } from '../db/database.js';
import { insertRow,one } from '../db/database.js';
import type { Body,Schema } from '../shared/contracts.js';
import { contentHash,newId } from '../shared/crypto.js';
import { invariant,notFound } from '../shared/errors.js';
import { get,operationView,type Actor,type OperationRow,type PlanRow,type RunRow,type SessionRow,type TaskRow } from './models.js';
import type { TaskService } from './task-service.js';
import type { ResultService } from './result-service.js';
import type { CommerceService } from './commerce-service.js';

interface Preview {id:string;session_id:string;run_id:string;result_id:string;expected_result_version:number;preview_sha256:string;decisions:Schema['Decision'][];scope:Body<'24'>['scope'];impact:Schema['ChangePreview'];expires_at:Date;decision_facts_sha256:string|null;bulk_scope:BulkSnapshot|null;bulk_scope_sha256:string|null;superseded_at:Date|null;review_scope_sha256:string|null;}
export class DecisionService {
 constructor(readonly tasks:TaskService,readonly results:ResultService,readonly commerce:CommerceService){}
 async prepare(tx:Transaction,actor:Actor,id:string,body:Body<'54'>){
  const {result}=await lockDecisionParent(this.results,tx,actor,id);await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[actor.owner+':rework:'+id]);
  const pending=await one<SessionRow>(tx,`SELECT s.* FROM p07.revision_intents r JOIN p07.agent_sessions s ON s.id=r.session_id
   WHERE r.parent_run_id=$1 AND r.parent_result_id=$2 AND r.billing_class='USER_REVISION' AND r.batch_id IS NULL AND s.status IN('INITIALIZING','READY_FOR_INPUT') ORDER BY r.created_at DESC LIMIT 1`,[id,result.id]);
  if(pending)return {session_id:pending.id,status:pending.status,operation_id:pending.operation_id};
  const session=await this.tasks.session(tx,actor,body);
  await insertRow(tx,'revision_intents',{id:newId(),owner_id:actor.owner,parent_run_id:id,parent_result_id:result.id,session_id:session.session_id});return session;
 }
 async preview(tx:Transaction,actor:Actor,id:string,body:Body<'24'>,options?:{sessionId:string;bulkScope:BulkSnapshot}):Promise<Schema['Data24']>{
  const {result,binding}=await lockDecisionParent(this.results,tx,actor,id,body.expected_result_version),session=await preparedDecisionSession(tx,id,result.id,options?.sessionId);
  await this.tasks.processingConsent(tx);const facts=await decisionFacts(tx,id,result.id,binding,body.decisions,body.scope.target_record_ids);
  const targets=new Set(body.scope.target_record_ids),affected=new Set(body.decisions.map(d=>d.record_id)),fields=new Set(body.decisions.map(d=>d.field_id));
  const impact:Schema['ChangePreview']={changed_field_ids:[...fields].sort(),affected_record_ids:[...affected].sort(),unmapped_important:[],new_issues:['修改后的数据仍需完整分析和独立验收。'],requires_recompute:true};
  const previewId=newId(),expires=new Date(Date.now()+900_000),hash=contentHash({run_id:id,result_id:result.id,result_version:result.version,session_id:session.id,decisions:body.decisions,scope:body.scope,impact,decision_facts_sha256:facts,bulk_scope_sha256:options?contentHash(options.bulkScope):null});
  if(body.scope.predicate_hash)invariant(body.scope.predicate_hash===contentHash([...targets].sort()),'DECISION_SCOPE_STALE','筛选范围摘要已变化。',409);
  await tx.query('UPDATE p07.decision_previews SET superseded_at=clock_timestamp() WHERE session_id=$1 AND superseded_at IS NULL',[session.id]);
  await insertRow(tx,'decision_previews',{id:previewId,owner_id:actor.owner,session_id:session.id,run_id:id,result_id:result.id,expected_result_version:result.version,preview_sha256:hash,decisions:JSON.stringify(body.decisions),scope:body.scope,impact,expires_at:expires,decision_facts_sha256:facts,bulk_scope:options?.bulkScope??null,bulk_scope_sha256:options?contentHash(options.bulkScope):null});
  return {preview_id:previewId,preview_hash:hash,expires_at:expires.toISOString(),affected_records:affected.size,exceptions:[],impact,will_reserve_rounds:0,billing_class:'USER_REVISION'};
 }
 async submit(tx:Transaction,actor:Actor,id:string,body:Body<'25'>,bulkValidated=false):Promise<Schema['Data25']>{
  const {result,binding}=await lockDecisionParent(this.results,tx,actor,id,body.expected_result_version),preview=await get<Preview>(tx,'decision_previews',body.preview_id,true);
  invariant(!preview.superseded_at&&preview.run_id===id&&preview.result_id===result.id&&preview.expected_result_version===result.version&&preview.preview_sha256===body.preview_hash&&preview.expires_at.getTime()>Date.now(),
   'DECISION_PREVIEW_STALE','决定预览已失效，请重新检查影响。');
  invariant(!preview.review_scope_sha256,'ISSUE_REVIEW_CONFIRMATION_REQUIRED','范围复核须明确确认原问题保持开放与新分析范围。',409);
  invariant(!preview.bulk_scope||bulkValidated,'BULK_CONFIRMATION_REQUIRED','批量预览必须明确确认完整范围和例外。',409);
  const old=await one<{id:string;session_id:string}>(tx,'SELECT id,session_id FROM p07.revision_intents WHERE batch_id IN(SELECT id FROM p07.decision_batches WHERE preview_id=$1)',[preview.id]);
  if(old){const session=await get<SessionRow>(tx,'agent_sessions',old.session_id);return {operation_id:session.operation_id,new_session_id:session.id,revision_intent_id:old.id,requires_seven_step_flow:true};}
  const session=await preparedDecisionSession(tx,id,result.id,preview.session_id);await this.tasks.processingConsent(tx);
  const facts=await decisionFacts(tx,id,result.id,binding,preview.decisions,preview.scope.target_record_ids);
  invariant(preview.decision_facts_sha256&&facts===preview.decision_facts_sha256,'DECISION_SCOPE_STALE','原记录或问题资格已变化，请重新预览。',409);
  const hash=contentHash({run_id:id,result_id:result.id,result_version:result.version,session_id:session.id,decisions:preview.decisions,scope:preview.scope,impact:preview.impact,decision_facts_sha256:facts,bulk_scope_sha256:preview.bulk_scope_sha256});
  invariant(hash===preview.preview_sha256,'DECISION_PREVIEW_STALE','预览内容完整性不符，请重新预览。',409);
  const pending=await one<{id:string}>(tx,'SELECT id FROM p07.revision_intents WHERE session_id=$1 AND parent_run_id=$2 AND batch_id IS NULL FOR UPDATE',[session.id,id]);
  invariant(pending,'REWORK_SESSION_REQUIRED','请重新创建调整会话。',409);
  const batch=pending.id,intent=batch;await insertRow(tx,'decision_batches',{id:batch,owner_id:actor.owner,preview_id:preview.id,parent_run_id:id,parent_result_id:result.id,preview_sha256:preview.preview_sha256,billing_class:'USER_REVISION'});
  for(const d of preview.decisions)await insertRow(tx,'decisions',{id:newId(),owner_id:actor.owner,batch_id:batch,issue_id:d.issue_id,action:d.action,evidence_id:d.evidence_id??null,user_value:d.user_value===undefined?null:JSON.stringify(d.user_value),note:d.note??null});
  await tx.query('UPDATE p07.revision_intents SET batch_id=$2 WHERE id=$1',[intent,batch]);
  return {operation_id:session.operation_id,new_session_id:session.id,revision_intent_id:intent,requires_seven_step_flow:true};
 }
 async revision(tx:Transaction,actor:Actor,id:string,body:Body<'27'>):Promise<Schema['Data27']>{
  await this.results.result(tx,id,body.expected_result_version);
  const intent=await one<{id:string;task_id:string|null;session_id:string;parent_result_id:string}>(tx,'SELECT * FROM p07.revision_intents WHERE batch_id=$1 AND parent_run_id=$2',[body.decision_batch_id,id]);if(!intent)notFound();
  invariant(intent.task_id,'SEVEN_STEP_FLOW_REQUIRED','请先等待新会话就绪并提交父结果作为资料。',409,{operation_id:(await get<SessionRow>(tx,'agent_sessions',intent.session_id)).operation_id});
  const task=await get<TaskRow>(tx,'tasks',intent.task_id),plan=task.current_plan_id?await get<PlanRow>(tx,'execution_plans',task.current_plan_id):null;
  const contract=plan?await one<{id:string}>(tx,'SELECT id FROM p07.processing_contracts WHERE task_id=$1 AND confirmed_plan_id=$2 ORDER BY version DESC LIMIT 1',[task.id,plan.id]):null;
  const order=contract?await one<{id:string}>(tx,'SELECT id FROM p07.orders WHERE contract_id=$1',[contract.id]):null;
  invariant(plan&&contract&&order,'SEVEN_STEP_FLOW_REQUIRED','请先完成新方案的分析、确认与原订单付款核验。',409);
  const child=await this.commerce.createRun(tx,actor,task.id,{session_id:intent.session_id,contract_id:contract.id,order_id:order.id,confirmed_plan_hash:plan.plan_sha256});
  await tx.query('UPDATE p07.runs SET parent_run_id=$2,parent_result_id=$3 WHERE id=$1 AND parent_run_id IS NULL',[child.run_id,id,intent.parent_result_id]);
  await tx.query("UPDATE p07.revision_intents SET status='QUEUED' WHERE id=$1",[intent.id]);
  const op=await one<OperationRow>(tx,"SELECT * FROM p07.operations WHERE run_id=$1 AND kind='BATCH' ORDER BY created_at DESC LIMIT 1",[child.run_id]);
  // Initial batch operations store the task before the run exists; resolve the queued job if needed.
  const resolved=op??await one<OperationRow>(tx,'SELECT o.* FROM p07.jobs j JOIN p07.operations o ON o.id=j.operation_id WHERE j.run_id=$1 ORDER BY j.created_at DESC LIMIT 1',[child.run_id]);
  invariant(resolved,'OPERATION_NOT_FOUND','生产操作暂不可查询。',503);return {operation:operationView(resolved),child_run_id:child.run_id,authorized_retry:false};
 }
}
