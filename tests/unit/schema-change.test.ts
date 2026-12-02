import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {rm} from 'node:fs/promises';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {canonicalJson,contentHash,newId,sha256} from '../../src/shared/crypto.js';
import {PROJECT_ROOT} from '../../src/shared/config.js';
import {schemaChange,assertSchemaChange,type ChangeScope} from '../../src/validation/schema-change.js';
import {applySchemaPatch} from '../../src/validation/schema-patch.js';
import {loadSchemaRevision,type SchemaRevision} from '../../src/validation/schema-revision.js';
import {LocalStore} from '../../src/storage/local-store.js';
import type {Job} from '../../src/db/queue.js';
const contracts=new Contracts(),root=join(PROJECT_ROOT,'runtime/tests/schema-change-'+newId());beforeAll(()=>contracts.initialize());afterAll(()=>rm(root,{recursive:true,force:true}));
function fixture(){
 const field:Schema['SchemaField']={field_id:'code',label:'原编码',order:0,type:'TEXT',required:false,nullable:true,unit:null,description:'合成规范'};
 const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'MANUAL',purpose:'合成用途',row_kind:'一项一行',fields:[field],identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const record:Schema['Record']={record_id:newId(),ordinal:0,disposition:'ACCEPTED',issue_ids:[],exclusion_reason:null,fields:[{field_id:'code',typed_value:'ID-01',raw_text:'ID-01',status:'EXTRACTED',unit:null,evidence_ids:[],transform_chain:[]}]};
 const before:Schema['Proposal']={proposal_id:newId(),version:1,status:'FULL_DRAFT',schema,suggestions:[],preview_is_sample:true,preview_records:[record],unmapped_important:[],change_preview:null,source_set_version:1,goal_version:1,coverage:{confirmed_units:1,read_units:1,unreadable_units:0,excluded_units:0,scope_sha256:'a'.repeat(64),limitations:[]}};
 const scope:ChangeScope={before_goal:'原用途',after_goal:'原用途',before_goal_version:1,after_goal_version:1,before_source_set_sha256:'a'.repeat(64),after_source_set_sha256:'a'.repeat(64),before_estimated_records:100,after_estimated_records:100};return {before,record,scope,field,schema,after:structuredClone(schema)};
}
describe('complete Host schema definition and honest sample impact',()=>{
 it('retains explicit sample scope and unknown all-record impact even with identical schemas and counts',()=>{
  const f=fixture(),p=schemaChange(f.before,f.after,[f.record],f.scope);contracts.validate('ChangePreview',p);expect(p.schema_change).toMatchObject({field_changes:[],global_changes:[],before_preview_count:1,after_preview_count:1,before_estimated_records:100,after_estimated_records:100,impact_scope:'BEFORE_PREVIEW_SAMPLE_ONLY'});expect(p.affected_record_ids).toEqual([]);expect(p.schema_change!.unknowns).toContain('ALL_RECORD_IMPACT_NOT_ESTABLISHED');expect(p.schema_change!.unknowns).toContain('SAMPLE_IDENTITIES_NOT_ALIGNED');expect(assertSchemaChange(p,f.after)).toBe(p.schema_change!.sha256);
 });
 it.each(['label','description','order','required','nullable','type','unit','scale','enum_values','closed_enum','text_format','value_rule'] as const)('captures complete before/after field definition for %s',property=>{
  const f=fixture(),a=f.after.fields[0]!;if(property==='label')a.label='新标签';if(property==='description')a.description='明确新含义';if(property==='order')a.order=2;
  if(property==='required'){a.required=true;a.nullable=false;}if(property==='nullable')a.nullable=false;if(property==='type'){a.type='INTEGER';}if(property==='unit')a.unit='项';
  if(property==='scale'){a.type='DECIMAL';a.scale=2;}if(property==='enum_values'||property==='closed_enum'){a.type='ENUM';a.enum_values=['A','B'];a.closed_enum=true;}
  if(property==='text_format')a.text_format={version:'P07-TEXT-FORMAT-1',pattern:'^ID[0-9]{2}$',max_codepoints:4};
  if(property==='value_rule'){f.after.fields.push({...f.field,field_id:'original',label:'原输入',order:1});a.value_rule={version:'P07-VALUE-RULE-1',rule_id:newId(),mode:'DERIVE',reason:'批准复制',expression:{op:'FIELD',field_id:'original'}};}
  const old=structuredClone(f.before),after=structuredClone(f.after),p=schemaChange(f.before,f.after,[],f.scope);contracts.validate('ChangePreview',p);const diff=p.schema_change!.field_changes.find(c=>c.field_id==='code')!;expect(diff.properties).toContain(property);expect(diff.before).toEqual(f.field);expect(diff.after).toEqual(a);expect(f.before).toEqual(old);expect(f.after).toEqual(after);
 });
 it('detects optional-property removal separately from null/empty and snapshots both added and removed fields',()=>{
  const f=fixture();f.field.text_format={version:'P07-TEXT-FORMAT-1',pattern:'^.{0,64}$',max_codepoints:64};f.field.scale=null;delete f.after.fields[0]!.scale;
  const p=schemaChange(f.before,f.after,[],f.scope);expect(p.schema_change!.field_changes[0]!.properties).toEqual(['scale','text_format']);
  f.after.fields=[{...f.field,field_id:'new',label:'新字段'}];const changed=schemaChange(f.before,f.after,[],f.scope);expect(changed.schema_change!.field_changes.map(c=>c.kind)).toEqual(['REMOVED','ADDED']);expect(changed.schema_change!.sample_impacts[0]!.removed_non_null_field_ids).toEqual(['code']);expect(changed.unmapped_important).toEqual(['REMOVED_FIELD:code']);
 });
 it.each(['purpose','row_kind','identity_keys','locale','timezone','rounding','rules','export_policy','schema_id','version','origin','field_sequence'] as const)('captures global change %s without dropping its exact JSON',property=>{
  const f=fixture();if(property==='purpose')f.after.purpose='新用途';if(property==='row_kind')f.after.row_kind='逐次事件一行';if(property==='identity_keys')f.after.identity_keys=['code'];if(property==='locale')f.after.locale='en-US';if(property==='timezone')f.after.timezone='UTC';if(property==='rounding')f.after.rounding='HALF_EVEN';if(property==='rules')f.after.rules=[{op:'COMPARE',comparator:'EQ',args:[{op:'FIELD',field_id:'code'},{op:'CONST',value:'ID-01'}]}];if(property==='export_policy')f.after.export_policy.csv_separator=';';if(property==='schema_id')f.after.schema_id=newId();if(property==='version')f.after.version=2;if(property==='origin')f.after.origin='DISCOVERED';
  if(property==='field_sequence'){f.schema.fields.push({...f.field,field_id:'other',label:'其他',order:1});f.after.fields.push({...f.schema.fields[1]!});f.after.fields.reverse();}
  const p=schemaChange(f.before,f.after,[],f.scope),d=p.schema_change!.global_changes.find(c=>c.property===property)!;expect(d).toBeTruthy();expect(()=>JSON.parse(d.before_json)).not.toThrow();expect(()=>JSON.parse(d.after_json)).not.toThrow();expect(d.before_json).not.toBe(d.after_json);
 });
 it('does not identify new sample IDs as the same records and does not infer split/merge membership or loss from estimates',()=>{
  const f=fixture(),old=structuredClone(f.record);f.after.row_kind='每一报价事件一行';f.scope.after_goal='逐事件而非逐对象';f.scope.after_goal_version=2;f.scope.after_estimated_records=200;const p=schemaChange(f.before,f.after,[{...f.record,record_id:newId()}],f.scope);expect(p.schema_change!.sample_impacts[0]!.record_id).toBe(old.record_id);expect(p.schema_change!.unknowns).toContain('SEMANTIC_MEMBERSHIP_NOT_ASSESSED');expect(p.affected_record_ids).toEqual([old.record_id]);expect(p.schema_change!.before_estimated_records).toBe(100);expect(p.schema_change!.after_estimated_records).toBe(200);expect(f.record).toEqual(old);
 });
 it('marks only demonstrated new field validation failures, never fills, coerces or mutates preview values',()=>{
  const f=fixture();f.after.fields[0]!.text_format={version:'P07-TEXT-FORMAT-1',pattern:'^NEW[0-9]{2}$',max_codepoints:5};const original=structuredClone(f.record);expect(schemaChange(f.before,f.after,[],f.scope).schema_change!.sample_impacts[0]!.invalid_under_new_schema).toEqual(['code']);expect(f.record).toEqual(original);
 });
 it('bounds preview scope and rejects missing/altered difference acknowledgements',()=>{
  const f=fixture();expect(()=>schemaChange({...f.before,preview_records:Array.from({length:6},()=>f.record)},f.after,[],f.scope)).toThrow();f.after.purpose='changed';const p=schemaChange(f.before,f.after,[],f.scope),tamper=structuredClone(p);tamper.schema_change!.global_changes=[];expect(()=>assertSchemaChange(tamper,f.after)).toThrow();expect(()=>assertSchemaChange(p,f.schema)).toThrow();expect(()=>assertSchemaChange({...p,schema_change:undefined},f.after)).toThrow();
 });
 it('charges shared sample format work and aborts rather than labeling budget exhaustion as an ordinary invalid value',()=>{
  const f=fixture();f.schema.fields=[];f.after.fields=[];f.record.fields=[];
  for(let i=0;i<50;i++){const field={...f.field,field_id:'f'+i,label:'字段'+i,order:i};f.schema.fields.push(field);f.after.fields.push({...field,text_format:{version:'P07-TEXT-FORMAT-1',pattern:'^.{256}.{256}.{256}.{256}$',max_codepoints:1024}});f.record.fields.push({field_id:field.field_id,typed_value:'x'.repeat(1024),raw_text:'x'.repeat(1024),status:'EXTRACTED',unit:null,evidence_ids:[],transform_chain:[]});}
  f.before.preview_records=Array.from({length:5},(_,i)=>({...f.record,record_id:newId(),ordinal:i}));expect(()=>schemaChange(f.before,f.after,[],f.scope)).toThrow(expect.objectContaining({code:'TEXT_FORMAT_WORK_EXCEEDED'}));
 });
 it('preserves differences and hashes over a bounded scalar Unicode/zero/false/nullable field domain and reversed object key orders',()=>{
  let count=0;for(const label of ['甲','😀','e\u0301','𐀀','\ue000'])for(const required of [false,true])for(const nullable of [false,true]){
   if(required&&nullable)continue;const f=fixture();Object.assign(f.after.fields[0]!,{label,required,nullable});const a=schemaChange(f.before,f.after,[],f.scope);const reversed=Object.fromEntries(Object.entries(f.after.fields[0]!).reverse());f.after.fields[0]=reversed as Schema['SchemaField'];const b=schemaChange(f.before,f.after,[],f.scope);expect(canonicalJson(a)).toBe(canonicalJson(b));expect(assertSchemaChange(a,f.after)).toBe(a.schema_change!.sha256);count++;
  }expect(count).toBe(15);
 });
 it('allows explicit complete global patches and refuses unsupported operations without mutating the original',()=>{
  const f=fixture(),original=structuredClone(f.schema);const patch=[{op:'SET_PURPOSE',purpose:'新规范用途'},{op:'SET_IDENTITY_KEYS',identity_keys:['code']},{op:'SET_LOCALE',locale:'en-US'},{op:'SET_TIMEZONE',timezone:'UTC'},{op:'SET_EXPORT_POLICY',export_policy:{...f.schema.export_policy,csv_separator:';'}},{op:'SET_ROUNDING',rounding:'HALF_EVEN'}];contracts.validate('Request19',{expected_proposal_version:1,patch});const next=applySchemaPatch(f.schema,patch as never);expect(next).toMatchObject({purpose:'新规范用途',identity_keys:['code'],locale:'en-US',timezone:'UTC',rounding:'HALF_EVEN'});expect(f.schema).toEqual(original);expect(()=>applySchemaPatch(f.schema,[{op:'UNKNOWN'}] as never)).toThrow();
 });
});
describe('private original revision receipt integrity',()=>{
 it('requires original job/session and exact bytes and rejects a changed base or requested schema without running model code',async()=>{
  const f=fixture(),store=new LocalStore(root,PROJECT_ROOT);await store.initialize();const session=newId(),operation=newId();await store.prepareSession(session);const input:SchemaRevision={protocol:'P07-SCHEMA-REVISION-1',base_proposal:f.before,base_content_sha256:contentHash(f.before),before_goal:'原用途',after_goal:'新用途',before_goal_version:1,after_goal_version:2,source_set_id:newId(),source_set_sha256:'a'.repeat(64),requested_schema:null,request:{expected_proposal_version:1,instruction:'新用途',new_goal:'新用途',expected_task_version:1,expected_source_set_version:1,expected_goal_version:1}};
  const bytes=Buffer.from(JSON.stringify(input)),key='sessions/'+session+'/control/adjust-'+operation+'.json',job={id:newId(),kind:'ADJUST',operation_id:operation,payload:{session_id:session,adjustment_sha256:sha256(bytes)}} as Job;await store.write(key,bytes);
  expect((await loadSchemaRevision(store,contracts,job,session)).base_proposal).toEqual(f.before);await expect(loadSchemaRevision(store,contracts,job,newId())).rejects.toThrow();await expect(loadSchemaRevision(store,contracts,{...job,payload:{session_id:session}} as Job,session)).rejects.toThrow();
  await store.removeObject(key);await store.write(key,Buffer.from(JSON.stringify({...input,before_goal:'forged'})));await expect(loadSchemaRevision(store,contracts,job,session)).rejects.toThrow();
 });
});
