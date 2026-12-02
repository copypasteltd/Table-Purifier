import type {Transaction} from '../db/database.js';
import {one} from '../db/database.js';
import type {ResultService} from './result-service.js';
import {type Actor} from './models.js';
import type {Schema} from '../shared/contracts.js';
import {issueReviewKind,type IssueReviewScope} from '../shared/issue-review.js';
import {lockDecisionParent} from './decision-scope.js';
import {canonicalJson,contentHash} from '../shared/crypto.js';
import {invariant,notFound} from '../shared/errors.js';
import {compileRule} from '../validation/schema.js';
interface Issue {id:string;record_id:string|null;field_id:string|null;code:string;status:string;severity:string;details:{message?:string;evidence_ids?:string[]};}
interface RecordRow {id:string;ordinal:number;disposition:Schema['Record']['disposition'];exclusion_reason:string|null;}
interface ValueRow {id:string;record_id:string;field_id:string;raw_text:string|null;typed_value:Schema['FieldValue']['typed_value'];status:string;unit:string|null;transform_chain:unknown;}
/** A recheck changes no facts, rules, issue state or result counts. Complete scope is not the sample. */
export async function issueReviewContext(results:ResultService,tx:Transaction,actor:Actor,runId:string,issueId:string,version:number):Promise<{context:Schema['IssueReviewContext'];scope:IssueReviewScope}>{
 const {result,binding}=await lockDecisionParent(results,tx,actor,runId,version),issue=await one<Issue>(tx,'SELECT id,record_id,field_id,code,status,severity,details FROM p07.issues WHERE result_id=$1 AND id=$2 FOR SHARE',[result.id,issueId]);if(!issue)notFound();
 const kind=issueReviewKind(issue);invariant(kind&&issue.status==='OPEN','ISSUE_REVIEW_UNAVAILABLE','当前问题不支持范围复核或已不再开放。',409);
 const rows=(await tx.query<RecordRow>('SELECT id,ordinal,disposition,exclusion_reason FROM p07.records WHERE result_id=$1 ORDER BY ordinal LIMIT 1001 FOR SHARE',[result.id])).rows;
 invariant(rows.length===result.candidate_count&&rows.length<=1000,'RESULT_PROJECTION_INCOMPLETE','原结果完整范围不符，不能预览复核。',503);
 const values=rows.length?(await tx.query<ValueRow>('SELECT v.id,v.record_id,v.field_id,v.raw_text,v.typed_value,v.status,v.unit,v.transform_chain FROM p07.field_values v JOIN p07.records r ON r.id=v.record_id AND r.owner_id=v.owner_id WHERE r.result_id=$1 ORDER BY r.ordinal,v.field_id FOR SHARE OF v',[result.id])).rows:[];
 const fieldIds=binding.content.fields.map(f=>f.field_id),byRecord=new Map(rows.map(r=>[r.id,new Map(values.filter(v=>v.record_id===r.id).map(v=>[v.field_id,v]))]));
 invariant(values.length===rows.length*fieldIds.length&&rows.every(r=>fieldIds.every(id=>byRecord.get(r.id)!.has(id))),'RESULT_PROJECTION_INCOMPLETE','原结果字段不完整，不能核定复核范围。',503);
 let selected:RecordRow[],fields:string[],description:string|null=null;
 if(kind==='RECORD_RULE'){
  const index=Number(/_(0|[1-9][0-9]*)$/.exec(issue.code)?.[1]),rule=binding.content.rules[index];invariant(rule&&Number.isSafeInteger(index),'ISSUE_REVIEW_UNAVAILABLE','原问题没有可核验的已确认规则。',409);
  const collected=new Set<string>();const visit=(r:Schema['SchemaDefinition']['rules'][number])=>{if(r.field_id)collected.add(r.field_id);for(const child of r.args??[])visit(child);};visit(rule);
  fields=fieldIds.filter(id=>collected.has(id));selected=rows.filter(r=>r.id===issue.record_id);invariant(selected.length===1,'ISSUE_REVIEW_UNAVAILABLE','原问题记录不可定位。',409);
  const evaluator=compileRule(rule,binding.content.fields),original=new Map([...byRecord.get(selected[0]!.id)!].map(([id,v])=>[id,v.typed_value]));let failed=false,evaluationFailed=false;try{failed=!evaluator(original);}catch{evaluationFailed=true;}
  invariant(issue.code.startsWith('RULE_FAILED_')?failed:evaluationFailed,'ISSUE_REVIEW_UNAVAILABLE','原规则当前已不支持此问题结论，请重新核对。',409);
  description=canonicalJson(rule);invariant(description.length<=200000,'ISSUE_REVIEW_UNAVAILABLE','原规则超出本次完整预览限额。',409);
 }else if(kind==='IDENTITY_GROUP'){
  fields=binding.content.identity_keys;invariant(fields.length>0,'ISSUE_REVIEW_UNAVAILABLE','原规范没有批准的识别键，不能推断同组记录。',409);
  const key=(id:string)=>fields.map(field=>byRecord.get(id)!.get(field)!.typed_value),original=rows.find(r=>r.id===issue.record_id);invariant(original&&original.disposition!=='EXCLUDED'&&key(original.id).every(v=>v!==null),'ISSUE_REVIEW_UNAVAILABLE','原重复键记录不可核定。',409);
  const hash=contentHash(key(original.id));selected=rows.filter(r=>r.disposition!=='EXCLUDED'&&key(r.id).every(v=>v!==null)&&contentHash(key(r.id))===hash);invariant(selected.length>=2,'ISSUE_REVIEW_UNAVAILABLE','原结果已没有完整同键组，请重新核对问题。',409);
 }else {selected=rows;fields=fieldIds;}
 const ids=selected.map(r=>r.id),allFacts=kind==='RECORD_RULE'?selected:rows,relevant=new Set(allFacts.map(r=>r.id));
 const plan=await one<{estimated_records:number|null}>(tx,'SELECT p.estimated_records FROM p07.runs r JOIN p07.processing_contracts c ON c.id=r.contract_id AND c.owner_id=r.owner_id JOIN p07.execution_plans p ON p.id=c.confirmed_plan_id AND p.owner_id=c.owner_id WHERE r.id=$1',[runId]);
 const expected=kind==='BATCH_COUNT'?plan?.estimated_records??null:null;invariant(kind!=='BATCH_COUNT'||expected!==null&&expected!==rows.length,'ISSUE_REVIEW_UNAVAILABLE','原条数问题与已确认计划不符，不能猜测目标条数。',409);
 const scope:IssueReviewScope={protocol:'P07-ISSUE-REVIEW-SCOPE-1',run_id:runId,result_id:result.id,result_version:result.version,binding_sha256:binding.content_sha256,issue_id:issue.id,issue_code:issue.code,kind,record_ids:ids,field_ids:fields,facts_sha256:contentHash({issue,records:allFacts,values:values.filter(v=>relevant.has(v.record_id)),rule:description,expected}),expected_record_count:expected,actual_record_count:rows.length};
 const samples:Schema['Record'][]=[];for(const row of selected.slice(0,5)){const response=await results.queryRecords(tx,actor,runId,{result_version:version,record_id:row.id,limit:1});invariant(response.records.length===1,'RESULT_PROJECTION_INCOMPLETE','定位样本不可读取。',503);samples.push(response.records[0]!);}
 return {scope,context:{protocol:'P07-ISSUE-REVIEW-CONTEXT-1',run_id:runId,result_id:result.id,result_version:version,issue_id:issue.id,issue_code:issue.code,kind,context_sha256:contentHash(scope),binding_sha256:binding.content_sha256,issue_message:issue.details.message??'原结果需要重新核对。',affected_records:ids.length,expected_record_count:expected,actual_record_count:rows.length,field_labels:[...binding.content.fields].sort((a,b)=>a.order-b.order).filter(f=>fields.includes(f.field_id)).map(f=>({field_id:f.field_id,label:f.label,type:f.type,unit:f.unit})),rule_description:description,sample_only:true,sample_records:samples,original_issue_status:'OPEN',can_recheck:true,original_result_unchanged:true}};
}
