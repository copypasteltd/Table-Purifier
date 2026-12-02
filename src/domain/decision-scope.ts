import type {Transaction} from '../db/database.js';
import {one} from '../db/database.js';
import {get,type Actor,type BindingRow,type SessionRow,type TaskRow} from './models.js';
import type {ResultService} from './result-service.js';
import type {Schema} from '../shared/contracts.js';
import {contentHash} from '../shared/crypto.js';
import {invariant,notFound} from '../shared/errors.js';
import {assertReadyInput} from '../shared/lifecycle.js';
import {validateSchema,validateValue} from '../validation/schema.js';
export async function lockDecisionParent(results:ResultService,tx:Transaction,actor:Actor,runId:string,version?:number):Promise<{result:Awaited<ReturnType<ResultService['result']>>;binding:BindingRow;task:TaskRow}>{
 await tx.query('SELECT pg_advisory_xact_lock_shared(hashtextextended($1,0))',[actor.owner+':decision-processing-consent']);
 const run=await get<{task_id:string}>(tx,'runs',runId),task=await get<TaskRow>(tx,'tasks',run.task_id,true);if(task.deleted_at)notFound();
 const account=await one<{status:string}>(tx,'SELECT status FROM p07.accounts WHERE id=$1 FOR SHARE',[actor.owner]);invariant(account?.status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能批准结果决定。',403);
 const result=await results.result(tx,runId,version);invariant(await one(tx,"SELECT id FROM p07.artifact_sets WHERE result_id=$1 AND status='READY' AND revoked_at IS NULL FOR SHARE",[result.id]),'RESULT_ACCESS_REVOKED','原结果不可访问或已撤销。',410);
 const binding=await get<BindingRow>(tx,'schema_bindings',result.binding_id);invariant(contentHash(binding.content)===binding.content_sha256,'RESULT_SCHEMA_HASH_MISMATCH','结果规范摘要不符。',503);validateSchema(binding.content);return {result,binding,task};
}
export async function preparedDecisionSession(tx:Transaction,runId:string,resultId:string,expectedSessionId?:string){
 const session=await one<SessionRow>(tx,"SELECT s.* FROM p07.revision_intents r JOIN p07.agent_sessions s ON s.id=r.session_id AND s.owner_id=r.owner_id WHERE r.parent_run_id=$1 AND r.parent_result_id=$2 AND r.billing_class='USER_REVISION' AND r.batch_id IS NULL AND s.status='READY_FOR_INPUT' AND ($3::uuid IS NULL OR s.id=$3) ORDER BY r.created_at DESC,r.id DESC LIMIT 1 FOR UPDATE OF s",[runId,resultId,expectedSessionId??null]);
 invariant(session,'REWORK_SESSION_REQUIRED','请先明确准备新调整会话，完整就绪后再预览。',409);assertReadyInput(session.status,session.preload_receipt,session.skill_manifest_sha256);
 invariant(session.cleanup_status==='NOT_REQUESTED'&&session.task_id===null&&(session.idle_expires_at?.getTime()??0)>Date.now(),'REWORK_SESSION_REQUIRED','新调整会话已到期、清理或接收其他任务。',409);return session;
}
export async function decisionFacts(tx:Transaction,runId:string,resultId:string,binding:BindingRow,decisions:Schema['Decision'][],targets:string[]){
 invariant(decisions.length>=1&&decisions.length<=1000&&targets.length>=1&&targets.length<=1000&&new Set(targets).size===targets.length,'DECISION_SCOPE_INVALID','目标范围必须是明确且不重复的记录。',400);
 const issueIds=decisions.map(d=>d.issue_id);invariant(new Set(issueIds).size===issueIds.length,'DECISION_SCOPE_INVALID','问题不能重复。',400);
 const records=(await tx.query<{id:string;ordinal:number;disposition:string}>('SELECT id,ordinal,disposition FROM p07.records WHERE result_id=$1 AND id=ANY($2::uuid[]) ORDER BY ordinal FOR SHARE',[resultId,targets])).rows;
 const values=(await tx.query<Record<string,unknown>>('SELECT v.record_id,v.field_id,v.raw_text,v.typed_value,v.status,v.unit,v.transform_chain FROM p07.field_values v JOIN p07.records r ON r.id=v.record_id AND r.owner_id=v.owner_id WHERE r.result_id=$1 AND r.id=ANY($2::uuid[]) ORDER BY r.ordinal,v.field_id FOR SHARE OF v',[resultId,targets])).rows;
 const issues=(await tx.query<{id:string;record_id:string|null;field_id:string|null;status:string;allowed_decisions:string[];details:{evidence_ids?:string[]}}>('SELECT * FROM p07.issues WHERE result_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR SHARE',[resultId,issueIds])).rows;
 invariant(records.length===targets.length,'DECISION_SCOPE_INVALID','选定范围不属于此结果。',400);const affected=new Set<string>();
 for(const d of decisions){const record=records.find(r=>r.id===d.record_id),issue=issues.find(i=>i.id===d.issue_id),field=binding.content.fields.find(f=>f.field_id===d.field_id),cell=values.find(v=>v.record_id===d.record_id&&v.field_id===d.field_id);
  invariant(record&&record.disposition!=='EXCLUDED'&&issue&&issue.status==='OPEN'&&issue.record_id===d.record_id&&issue.field_id===d.field_id&&issue.allowed_decisions.includes(d.action)&&field&&cell,'DECISION_NOT_ALLOWED','问题资格或对应记录字段已变化，请重新预览。',409);
  invariant(!field.value_rule||d.action==='KEEP_UNRESOLVED','VALUE_RULE_OVERRIDE_UNAVAILABLE','计算输出不能直接覆盖，请调整依赖或重新确认规则。',409);
  if(d.action==='KEEP_UNRESOLVED')invariant(cell.typed_value===null&&['MISSING','CONFLICT','UNREADABLE'].includes(String(cell.status)),'DECISION_NOT_ALLOWED','已有明确值不能借保留待确认清空，请逐条核对。',409);
  if(d.action==='USER_VALUE')validateValue(field,d.user_value!);
  if(d.action==='CHOOSE_EVIDENCE')invariant(issue.details.evidence_ids?.includes(d.evidence_id!)&&await one(tx,'SELECT id FROM p07.evidence WHERE id=$1 AND run_id=$2',[d.evidence_id,runId]),'DECISION_EVIDENCE_INVALID','只能选择该问题关联的原来源证据。',400);affected.add(d.record_id);
 }
 invariant(targets.every(id=>affected.has(id)),'DECISION_SCOPE_INVALID','选定范围存在未关联决定的记录。',400);
 return contentHash({binding_sha256:binding.content_sha256,records,values,issues:issues.map(i=>({id:i.id,record_id:i.record_id,field_id:i.field_id,status:i.status,allowed_decisions:i.allowed_decisions,details:i.details}))});
}
