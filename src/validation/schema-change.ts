import type {Schema} from '../shared/contracts.js';
import {canonicalJson,contentHash} from '../shared/crypto.js';
import {AppError,invariant} from '../shared/errors.js';
import {compileTextFormat,formatWork} from './text-format.js';
import {SCHEMA_CHANGE_VERSION} from '../shared/schema-change-contract.js';
import {allowsConditionalMissing,validateSchema,validateValue} from './schema.js';
export const SCHEMA_CHANGE_LIMITS={preview_records:5,global_value_bytes:250000,total_bytes:4000000} as const;
export interface ChangeScope {before_goal:string|null;after_goal:string|null;before_goal_version:number;after_goal_version:number;before_source_set_sha256:string;after_source_set_sha256:string;before_estimated_records:number|null;after_estimated_records:number|null;}
const byScalar=(a:string,b:string)=>{const x=Array.from(a,c=>c.codePointAt(0)!),y=Array.from(b,c=>c.codePointAt(0)!);for(let i=0;i<Math.min(x.length,y.length);i++)if(x[i]!==y[i])return x[i]!-y[i]!;return x.length-y.length;};
const keys=(object:object)=>Object.keys(object).sort(byScalar);
function property(object:object,key:string):unknown{return Object.hasOwn(object,key)?{present:true,value:(object as Record<string,unknown>)[key]}:{present:false};}
/** Complete definition diff; preview incidence is explicitly a sample, never an all-record or semantic assertion. */
export function schemaChange(before:Schema['Proposal'],after:Schema['SchemaDefinition'],afterPreview:Schema['Record'][],scope:ChangeScope):Schema['ChangePreview']{
 validateSchema(before.schema);validateSchema(after);
 invariant(before.preview_records.length<=5&&afterPreview.length<=5,'SCHEMA_CHANGE_BUDGET_EXCEEDED','差异只接受明确的至多五条分析样本，不截断后冒充全量。',422);
 const old=new Map(before.schema.fields.map(f=>[f.field_id,f])),next=new Map(after.fields.map(f=>[f.field_id,f]));
 const allIds=[...new Set([...old.keys(),...next.keys()])].sort(byScalar);
 const field_changes:Schema['SchemaChange']['field_changes']=[];
 for(const id of allIds){const a=old.get(id)??null,b=next.get(id)??null;
  if(a&&b){const properties=[...new Set([...keys(a),...keys(b)])].sort(byScalar).filter(k=>canonicalJson(property(a,k))!==canonicalJson(property(b,k)));if(properties.length)field_changes.push({field_id:id,kind:'UPDATED',properties,before:structuredClone(a),after:structuredClone(b)});}
  else field_changes.push({field_id:id,kind:a?'REMOVED':'ADDED',properties:['$presence'],before:a?structuredClone(a):null,after:b?structuredClone(b):null});
 }
 const global_changes:Schema['SchemaChange']['global_changes']=[];
 for(const key of [...new Set([...keys(before.schema),...keys(after)])].filter(k=>k!=='fields').sort(byScalar)){
  const a=canonicalJson(property(before.schema,key)),b=canonicalJson(property(after,key));if(a===b)continue;
  invariant(Buffer.byteLength(a)<=SCHEMA_CHANGE_LIMITS.global_value_bytes&&Buffer.byteLength(b)<=SCHEMA_CHANGE_LIMITS.global_value_bytes,'SCHEMA_CHANGE_BUDGET_EXCEEDED','全局规范差异超过完整可展示预算，不能截断。',422);global_changes.push({property:key,before_json:a,after_json:b});
 }
 if(canonicalJson(before.schema.fields.map(f=>f.field_id))!==canonicalJson(after.fields.map(f=>f.field_id)))global_changes.push({property:'field_sequence',before_json:canonicalJson(before.schema.fields.map(f=>f.field_id)),after_json:canonicalJson(after.fields.map(f=>f.field_id))});
 const changed=field_changes.map(f=>f.field_id),allAffected=scope.before_goal!==scope.after_goal||scope.before_source_set_sha256!==scope.after_source_set_sha256||global_changes.some(g=>!['schema_id','version','origin'].includes(g.property));
 const formats=new Map(after.fields.filter(f=>f.text_format).map(f=>[f.field_id,compileTextFormat(f.text_format!)])),work=formatWork();
 const sample_impacts=before.preview_records.map(record=>{const values=new Map(record.fields.map(f=>[f.field_id,f.typed_value]));const changed_field_ids=allAffected?allIds:changed;
  const removed_non_null_field_ids=field_changes.filter(f=>f.kind==='REMOVED'&&values.has(f.field_id)&&values.get(f.field_id)!==null).map(f=>f.field_id);
  const invalid_under_new_schema:string[]=[];for(const field of after.fields){try{validateValue(field,values.get(field.field_id)??null,allowsConditionalMissing(after,field,values),formats.get(field.field_id),work);}catch(error){if(error instanceof AppError&&error.code==='TEXT_FORMAT_WORK_EXCEEDED')throw error;invalid_under_new_schema.push(field.field_id);}}
  return {record_id:record.record_id,changed_field_ids:[...changed_field_ids],removed_non_null_field_ids,invalid_under_new_schema:invalid_under_new_schema.sort(byScalar)};
 });
 const unknowns:Schema['SchemaChange']['unknowns']=['ALL_RECORD_IMPACT_NOT_ESTABLISHED','SAMPLE_IDENTITIES_NOT_ALIGNED','SEMANTIC_MEMBERSHIP_NOT_ASSESSED','AGENT_UNMAPPED_IMPORTANCE_NOT_INDEPENDENTLY_ASSESSED'];
 if(scope.before_source_set_sha256!==scope.after_source_set_sha256)unknowns.push('SOURCE_SCOPE_CHANGED');
 const details={protocol:SCHEMA_CHANGE_VERSION,base_proposal_id:before.proposal_id,base_proposal_version:before.version,
  before_schema_sha256:contentHash(before.schema),after_schema_sha256:contentHash(after),...scope,field_changes,global_changes,
  impact_scope:'BEFORE_PREVIEW_SAMPLE_ONLY' as const,before_preview_count:before.preview_records.length,after_preview_count:afterPreview.length,sample_impacts,unknowns,requires_recompute:true as const};
 const sha256=contentHash(details);invariant(Buffer.byteLength(canonicalJson(details))<=SCHEMA_CHANGE_LIMITS.total_bytes,'SCHEMA_CHANGE_BUDGET_EXCEEDED','完整差异超过当前可核验预算。',422);
 return {changed_field_ids:allAffected?allIds:changed,affected_record_ids:sample_impacts.filter(i=>i.changed_field_ids.length||i.invalid_under_new_schema.length).map(i=>i.record_id),
  unmapped_important:field_changes.filter(f=>f.kind==='REMOVED').map(f=>'REMOVED_FIELD:'+f.field_id),new_issues:['SAMPLE_ONLY_NOT_ALL_RECORD_IMPACT','REQUIRES_NEW_ADOPTION_CONFIRMATION_AND_QUOTE'],requires_recompute:true,schema_change:{...details,sha256}};
}
/** Digest binds all fields including full definition snapshots and honest impact scope. */
export function assertSchemaChange(preview:Schema['ChangePreview'],schema:Schema['SchemaDefinition']):string{
 const details=preview.schema_change;invariant(details?.protocol===SCHEMA_CHANGE_VERSION,'SCHEMA_CHANGE_REQUIRED','本次修改缺少完整差异，请重新分析。',409);
 const {sha256,...body}=details;invariant(contentHash(body)===sha256&&contentHash(schema)===details.after_schema_sha256&&preview.requires_recompute===true,'SCHEMA_CHANGE_MISMATCH','差异摘要或当前规范不符，请重新审阅。',409);return sha256;
}
