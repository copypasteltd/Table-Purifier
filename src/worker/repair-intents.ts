import {open} from 'node:fs/promises';
import {join} from 'node:path';
import type {LocalStore} from '../storage/local-store.js';
import {sha256,newId} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import {candidateSchema} from '../validation/result.js';
import {repairFeedbackSchema,type RepairFeedback} from '../validation/repair.js';
export interface RepairIntent {id:string;owner_id:string;session_id:string;run_id:string;source_job_id:string;repair_job_id:string;source_turn_id:string;
 source_checkpoint_id:string;binding_sha256:string;contract_sha256:string;runtime_sha256:string;feedback_sha256:string;original_sha256:string;
 feedback_ref:string|null;original_ref:string|null;status:'PENDING'|'RUNNING'|'SUCCEEDED'|'FAILED'|'CANCELED';purged_at:Date|null;}
export class RepairFiles {
 constructor(readonly store:LocalStore){}
 async stage(feedback:RepairFeedback,original:unknown){
  const parsed=repairFeedbackSchema.parse(feedback),id=newId(),base='sessions/'+parsed.session_id+'/control/repairs/'+id;
  const bytes=Buffer.from(JSON.stringify(original));invariant(bytes.length<=40_000_000&&sha256(bytes)===parsed.original_sha256,'REPAIR_ORIGINAL_CHANGED','原候选摘要不符或超出修复预算。',503);
  const feedbackBytes=Buffer.from(JSON.stringify(parsed));invariant(feedbackBytes.length<=32_000,'REPAIR_FEEDBACK_LIMIT','修复反馈超过独立回读预算。',413);
  const originalFile=await this.store.write(base+'/original.json',bytes),feedbackFile=await this.store.write(base+'/feedback.json',feedbackBytes);
  if(process.platform!=='win32')for(const key of [base,'sessions/'+parsed.session_id+'/control/repairs','sessions/'+parsed.session_id+'/control']){
   const dir=await open(join(this.store.root,key),'r');try{await dir.sync();}finally{await dir.close();}
  }
  invariant((await this.store.inspect(originalFile.key)).sha256===originalFile.sha256&&(await this.store.inspect(feedbackFile.key)).sha256===feedbackFile.sha256,'REPAIR_WRITE_FAILED','修复反馈封存回读失败。',503);
  return {id,original_ref:originalFile.key,original_sha256:originalFile.sha256,feedback_ref:feedbackFile.key,feedback_sha256:feedbackFile.sha256};
 }
 async load(intent:RepairIntent,expected:{owner_id:string;session_id:string;run_id:string;binding_sha256:string;contract_sha256:string;runtime_sha256:string}){
  invariant(!intent.purged_at&&intent.feedback_ref&&intent.original_ref&&['PENDING','RUNNING'].includes(intent.status),'REPAIR_UNAVAILABLE','原修复意图已结束或清理。',409);
  for(const [key,value]of Object.entries(expected))invariant(intent[key as keyof RepairIntent]===value,'REPAIR_SCOPE_CHANGED','修复意图与当前原合同范围不同。',503);
  const base='sessions/'+intent.session_id+'/control/repairs/'+intent.id;
  invariant(intent.feedback_ref===base+'/feedback.json'&&intent.original_ref===base+'/original.json','REPAIR_SCOPE_CHANGED','修复反馈引用不属于原会话。',503);
  const feedbackBytes=await this.store.read(intent.feedback_ref,32_000),originalBytes=await this.store.read(intent.original_ref,40_000_000);
  invariant(sha256(feedbackBytes)===intent.feedback_sha256&&sha256(originalBytes)===intent.original_sha256,'REPAIR_INPUT_CHANGED','原修复反馈或候选文件已损坏。',503);
  const feedback=repairFeedbackSchema.parse(JSON.parse(feedbackBytes.toString('utf8'))),original:unknown=JSON.parse(originalBytes.toString('utf8'));candidateSchema.parse(original);
  invariant(feedback.original_sha256===intent.original_sha256&&feedback.source_turn_id===intent.source_turn_id&&feedback.source_checkpoint_id===intent.source_checkpoint_id
   &&feedback.session_id===intent.session_id&&feedback.run_id===intent.run_id&&feedback.binding_sha256===expected.binding_sha256&&feedback.contract_sha256===expected.contract_sha256&&feedback.runtime_sha256===expected.runtime_sha256,'REPAIR_SCOPE_CHANGED','修复反馈身份与原意图不符。',503);
  return {feedback,original,control:{feedback,candidate_file:'../control/repairs/'+intent.id+'/original.json',candidate_sha256:intent.original_sha256,feedback_sha256:intent.feedback_sha256,
   constraints:['Keep every original record_id and ordinal. Do not drop, add or exclude rows.','Keep original facts, raw text, unit, coverage, limitations and user decisions.','Only fix the named metadata targets. Never change the schema, payment, validator or budget.']}};
 }
}
