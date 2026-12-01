import {afterEach,beforeAll,describe,expect,it} from 'vitest';
import {rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {newId,sha256,contentHash} from '../../src/shared/crypto.js';
import {PROJECT_ROOT} from '../../src/shared/config.js';
import {LocalStore} from '../../src/storage/local-store.js';
import {assertRepairConservation,candidateDigest,inspectCandidate,repairFeedback,repairFeedbackSchema} from '../../src/validation/repair.js';
import {RepairFiles,type RepairIntent} from '../../src/worker/repair-intents.js';
import type {SourceUnit} from '../../src/validation/result.js';
const contracts=new Contracts();beforeAll(()=>contracts.initialize());const roots:string[]=[];afterEach(async()=>{for(const p of roots.splice(0))await rm(p,{recursive:true,force:true});});
function fixture(){
 const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'DISCOVERED',purpose:'合成修复',row_kind:'一人一行',fields:[{field_id:'name',label:'姓名',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:''},{field_id:'stable',label:'稳定值',order:1,type:'TEXT',required:false,nullable:true,unit:null,description:''}],identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const unit:SourceUnit={unit_id:newId(),source_id:newId(),ordinal:0,kind:'TEXT_SPAN',text:' 张三 ',sha256:sha256(' 张三 '),readability:'READABLE',confidence:null,limitations:[],locator:{version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:0,path:null,bbox:null,span:[0,4]}};
 const evidenceId=newId(),record:Schema['Record']={record_id:newId(),ordinal:0,disposition:'ACCEPTED',fields:[{field_id:'name',raw_text:' 张三 ',typed_value:'张三',status:'EXTRACTED',evidence_ids:[evidenceId],unit:null,transform_chain:[]},{field_id:'stable',raw_text:null,typed_value:null,status:'MISSING',evidence_ids:[],unit:null,transform_chain:[]}],issue_ids:[],exclusion_reason:null};
 const original={protocol:'P07-CANDIDATE-1',schema_sha256:contentHash(schema),records:[record],issues:[] as Schema['Issue'][],evidence:[{evidence_id:evidenceId,unit_id:unit.unit_id,excerpt:' 张三 ',locator:unit.locator}],coverage:[{unit_id:unit.unit_id,disposition:'READ',reason:null}],limitations:[] as string[]};
 const identity={session_id:newId(),run_id:newId(),source_turn_id:newId(),source_checkpoint_id:newId(),binding_sha256:contentHash(schema),contract_sha256:'a'.repeat(64),runtime_sha256:'b'.repeat(64)};
 const report=inspectCandidate(contracts,schema,[unit],original,new Map(),1),feedback=repairFeedback(contracts,original,report,identity)!;
 const repaired=structuredClone(original);Object.assign(repaired.records[0]!.fields[0]!,{status:'NORMALIZED',transform_chain:[{rule_id:'TRIM',version:'P07-NORMALIZE-1',input_field_ids:['name'],description:''}]});
 return {schema,unit,original,repaired,identity,feedback};
}
function evaluate(f:ReturnType<typeof fixture>,candidate:unknown=f.original){return inspectCandidate(contracts,f.schema,[f.unit],candidate,new Map(),1);}
describe('one bounded mechanical metadata repair',()=>{
 it('reports fixed codes with original IDs but no source text, then independently recomputes a valid correction',()=>{
  const f=fixture();expect(f.feedback.targets).toEqual([{record_id:f.original.records[0]!.record_id,field_id:'name',codes:['TRANSFORM_NOT_DECLARED']}]);
  expect(JSON.stringify(f.feedback)).not.toContain('张三');expect(f.feedback).toMatchObject({attempt:1,max_attempts:1,original_sha256:candidateDigest(f.original)});
  assertRepairConservation(contracts,f.original,f.repaired,f.feedback);expect(evaluate(f,f.repaired).quality).toBe('PASSED');
 });
 it.each(['remove','add','replace-id','ordinal','exclude','change-fact','change-raw','change-stable','coverage','limitations','schema'] as const)('rejects %s changes even if they could inflate accepted counts',kind=>{
  const f=fixture(),after=structuredClone(f.repaired),row=after.records[0]!;
  if(kind==='remove')after.records=[];if(kind==='add')after.records.push({...structuredClone(row),record_id:newId(),ordinal:1});if(kind==='replace-id')row.record_id=newId();if(kind==='ordinal')row.ordinal=1;
  if(kind==='exclude'){row.disposition='EXCLUDED';row.exclusion_reason='hide hard row';}
  if(kind==='change-fact')row.fields[0]!.typed_value='王五';if(kind==='change-raw')row.fields[0]!.raw_text='张三';if(kind==='change-stable')row.fields[1]!.status='CONFLICT';
  if(kind==='coverage')after.coverage=[];if(kind==='limitations')after.limitations=['drop context'];if(kind==='schema')after.schema_sha256='c'.repeat(64);
  expect(()=>assertRepairConservation(contracts,f.original,after,f.feedback)).toThrow(/修复/);
 });
 it('never schedules human, low-confidence, unknown derivation, excluded, global count or candidate-supplied issues',()=>{
  for(const kind of ['missing','conflict','low-confidence','derived','excluded','count','supplied']){
   const f=fixture(),field=f.original.records[0]!.fields[0]!;let estimated=1;
   if(kind==='missing'||kind==='conflict')Object.assign(field,{raw_text:null,typed_value:null,status:kind==='missing'?'MISSING':'CONFLICT',evidence_ids:[]});
   if(kind==='low-confidence')f.unit.confidence=0.5;if(kind==='derived')field.status='DERIVED';
   if(kind==='excluded'){f.original.records[0]!.disposition='EXCLUDED';f.original.records[0]!.exclusion_reason='hard';}if(kind==='count')estimated=2;
   if(kind==='supplied')f.original.issues.push({issue_id:newId(),record_id: f.original.records[0]!.record_id,field_id:'name',code:'PRIVATE_MODEL_MESSAGE',severity:'WARNING',message:'private',evidence_ids:[],allowed_decisions:[],status:'OPEN'});
   const report=inspectCandidate(contracts,f.schema,[f.unit],f.original,new Map(),estimated);expect(repairFeedback(contracts,f.original,report,f.identity)).toBeNull();
  }
 });
 it('rejects altered prior evidence and cannot treat self-declared transformations as validation',()=>{
  const f=fixture(),changed=structuredClone(f.repaired);changed.evidence[0]!.excerpt='张三';expect(()=>assertRepairConservation(contracts,f.original,changed,f.feedback)).toThrow();
  f.repaired.records[0]!.fields[0]!.transform_chain[0]!.rule_id='invented';assertRepairConservation(contracts,f.original,f.repaired,f.feedback);expect(evaluate(f,f.repaired).quality).toBe('NEEDS_REVIEW');
  expect(repairFeedbackSchema.safeParse({...f.feedback,max_attempts:2}).success).toBe(false);
 });
 it('maintains records and factual values over a bounded Unicode/string repair domain',()=>{
  for(const text of ['甲','A','😀','é','e\u0301'])for(let n=1;n<=8;n++){
   const f=fixture(),raw=' '+text.repeat(n)+' ',typed=text.repeat(n);f.unit.text=raw;f.unit.sha256=sha256(raw);f.unit.locator.span=[0,Array.from(raw).length];
   Object.assign(f.original.records[0]!.fields[0]!,{raw_text:raw,typed_value:typed});f.original.evidence[0]!.excerpt=raw;
   const report=evaluate(f),feedback=repairFeedback(contracts,f.original,report,f.identity)!;expect(feedback).not.toBeNull();
   const after=structuredClone(f.original);Object.assign(after.records[0]!.fields[0]!,{status:'NORMALIZED',transform_chain:[{rule_id:'TRIM',version:'P07-NORMALIZE-1',input_field_ids:['name'],description:''}]});
   assertRepairConservation(contracts,f.original,after,feedback);expect(evaluate(f,after).quality).toBe('PASSED');after.records[0]!.fields[0]!.typed_value=typed+'x';expect(()=>assertRepairConservation(contracts,f.original,after,feedback)).toThrow();
  }
 });
 it('indexes a bounded large evidence set without depending on input order and rejects one altered item',()=>{
  const f=fixture();f.original.evidence=Array.from({length:5000},(_,i)=>({...structuredClone(f.original.evidence[0]!),evidence_id:i===0?f.original.evidence[0]!.evidence_id:newId()}));
  const report=evaluate(f),feedback=repairFeedback(contracts,f.original,report,f.identity)!;const after=structuredClone(f.repaired);after.evidence=structuredClone(f.original.evidence).reverse();
  assertRepairConservation(contracts,f.original,after,feedback);after.evidence[0]!.excerpt='changed';expect(()=>assertRepairConservation(contracts,f.original,after,feedback)).toThrow();
 });
 it('caps feedback without dropping targets and emits no repair when already valid',()=>{
  const f=fixture();expect(repairFeedback(contracts,f.repaired,evaluate(f,f.repaired),f.identity)).toBeNull();
  const bulk=structuredClone(f.original);bulk.records=Array.from({length:101},(_,ordinal)=>({...structuredClone(f.original.records[0]!),record_id:newId(),ordinal}));
  const report=inspectCandidate(contracts,f.schema,[f.unit],bulk,new Map(),101);expect(repairFeedback(contracts,bulk,report,f.identity)).toBeNull();
 });
});

describe('private durable repair input files',()=>{
 it('binds original and feedback bytes, rejects tamper, owner drift and purge without model replay',async()=>{
  const f=fixture(),root=join(PROJECT_ROOT,'runtime/tests','repair-'+newId());roots.push(root);const store=new LocalStore(root,PROJECT_ROOT);await store.initialize();await store.prepareSession(f.identity.session_id);const files=new RepairFiles(store),staged=await files.stage(f.feedback,f.original),owner=newId();
  const intent:RepairIntent={...staged,owner_id:owner,session_id:f.identity.session_id,run_id:f.identity.run_id,source_job_id:newId(),repair_job_id:newId(),source_turn_id:f.identity.source_turn_id,source_checkpoint_id:f.identity.source_checkpoint_id,binding_sha256:f.identity.binding_sha256,contract_sha256:f.identity.contract_sha256,runtime_sha256:f.identity.runtime_sha256,status:'PENDING',purged_at:null};
  const expected={owner_id:owner,session_id:intent.session_id,run_id:intent.run_id,binding_sha256:intent.binding_sha256,contract_sha256:intent.contract_sha256,runtime_sha256:intent.runtime_sha256};
  expect((await files.load(intent,expected)).original).toEqual(f.original);
  await expect(files.load(intent,{...expected,owner_id:newId()})).rejects.toMatchObject({code:'REPAIR_SCOPE_CHANGED'});
  await expect(files.load({...intent,purged_at:new Date()},expected)).rejects.toMatchObject({code:'REPAIR_UNAVAILABLE'});
  await writeFile(join(root,intent.feedback_ref!),Buffer.from('{}'));await expect(files.load(intent,expected)).rejects.toMatchObject({code:'REPAIR_INPUT_CHANGED'});
 });
});
