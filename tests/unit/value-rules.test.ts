import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {rm} from 'node:fs/promises';
import {Decimal} from 'decimal.js';
import ExcelJS from 'exceljs';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {VALUE_RULE_VERSION} from '../../src/shared/schema-contract.js';
import {compileValueRules,valueRuleStep,valueRuleChain,valueWork,verifyValueRules} from '../../src/validation/value-rules.js';
import {validateSchema} from '../../src/validation/schema.js';
import {validateResult,type SourceUnit} from '../../src/validation/result.js';
import {applySchemaPatch} from '../../src/validation/schema-patch.js';
import {buildArtifacts} from '../../src/storage/artifacts.js';
import {validatePackage} from '../../src/validation/package.js';
import {LocalStore} from '../../src/storage/local-store.js';
import {LibraryService} from '../../src/domain/library-service.js';
import {contentHash,newId,sha256} from '../../src/shared/crypto.js';
import {PROJECT_ROOT} from '../../src/shared/config.js';
const contracts=new Contracts(),root=join(PROJECT_ROOT,'runtime/tests/value-rules-'+newId());
beforeAll(()=>contracts.initialize());afterAll(()=>rm(root,{recursive:true,force:true}));
type Field=Schema['SchemaField'];type Expr=Schema['ValueExpression'];type Scalar=string|number|boolean|null;
const ref=(field_id:string):Expr=>({op:'FIELD',field_id});
const constant=(value:Exclude<Scalar,null>,value_type:'TEXT'|'ENUM'|'INTEGER'|'DECIMAL'|'BOOLEAN'='DECIMAL',unit:string|null=null):Expr=>({op:'CONST',value,value_type,unit});
const op=(operation:'DECIMAL_ADD'|'DECIMAL_SUBTRACT'|'DECIMAL_MULTIPLY'|'DECIMAL_DIVIDE',a:Expr,b:Expr):Expr=>({op:operation,args:[a,b]});
function field(id:string,type:Field['type']='DECIMAL',unit:string|null='元'):Field{return {field_id:id,label:id,order:0,type,unit,required:false,nullable:true,description:'',...(type==='DECIMAL'?{scale:2}:{})};}
function derive(target:Field,expression:Expr){target.value_rule={version:VALUE_RULE_VERSION,rule_id:newId(),mode:'DERIVE',reason:'用户批准合成计算，不补造输入',expression};return target;}
function setup(fields:Field[],values:Scalar[]){
 fields.forEach((f,i)=>{f.order=i;});const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'MANUAL',purpose:'合成批准计算',row_kind:'一项一行',fields,identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const text=fields.map((f,i)=>f.field_id+':'+(values[i]===null?'明确空白':String(values[i]))).join('\n'),unit:SourceUnit={unit_id:newId(),source_id:newId(),ordinal:0,kind:'TEXT_SPAN',text,sha256:sha256(text),locator:{version:'1',kind:'TEXT_SPAN',path:null,page_or_ordinal:0,span:[0,Array.from(text).length],bbox:null},readability:'READABLE',confidence:null,limitations:[]};
 const evidence=fields.map((f,i)=>({evidence_id:newId(),unit_id:unit.unit_id,excerpt:f.field_id+':'+(values[i]===null?'明确空白':String(values[i])),locator:unit.locator}));
 const record:Schema['Record']={record_id:newId(),ordinal:0,disposition:'ACCEPTED',fields:fields.map((f,i)=>({field_id:f.field_id,raw_text:values[i]===null?null:String(values[i]),typed_value:values[i]!,status:values[i]===null?'MISSING':'EXTRACTED',unit:f.unit,evidence_ids:[evidence[i]!.evidence_id],transform_chain:[]})),issue_ids:[],exclusion_reason:null};
 const candidate={protocol:'P07-CANDIDATE-1',schema_sha256:contentHash(schema),records:[record],issues:[] as Schema['Issue'][],evidence,coverage:[{unit_id:unit.unit_id,disposition:'READ',reason:null}],limitations:[]};
 const update=()=>{candidate.schema_sha256=contentHash(schema);};
 const report=(approved:ReadonlyMap<string,Scalar>=new Map())=>{update();return validateResult(contracts,schema,[unit],candidate,approved);};
 function trace(){const map=new Map(record.fields.map(f=>[f.field_id,f]));for(const item of compileValueRules(schema)){
  const target=map.get(item.field.field_id)!;let inputs=item.dependencies,status:'DERIVED'|'DEFAULTED'='DERIVED';
  if(item.rule.mode==='DEFAULT'){
   const source=map.get(item.rule.source_field_id)!;if(source.typed_value!==null)inputs=[source.field_id];else{inputs=[source.field_id,item.rule.when.field_id];status='DEFAULTED';}
  }
  target.raw_text=null;target.status=status;target.evidence_ids=[...new Set(inputs.flatMap(id=>map.get(id)!.evidence_ids))].sort();target.transform_chain=valueRuleChain(item,inputs,map);
 }update();}
 return {schema,unit,record,candidate,evidence,update,report,trace};
}
function sumFixture(){return setup([field('a'),field('b'),derive(field('sum'),op('DECIMAL_ADD',ref('a'),ref('b')))],['0.10','0.20','0.30']);}
function defaultFixture(source:Scalar=null,guard:Scalar=true,result:Scalar='0.00'){
 const target=field('effective');target.value_rule={version:VALUE_RULE_VERSION,rule_id:newId(),mode:'DEFAULT',missing_text:'original:明确空白',reason:'用户批准：原值明确缺失且条件成立才默认',expression:constant('0.00','DECIMAL','元'),source_field_id:'original',when:{field_id:'eligible',equals:true}};
 return setup([field('original'),field('eligible','BOOLEAN',null),target],[source,guard,result]);
}
describe('approved exact calculation compiler',()=>{
 it('accepts the additive field in nested request/response contracts and rejects hidden source/code/flag properties',()=>{
  const f=sumFixture();contracts.validate('SchemaDefinition',f.schema);contracts.validate('Request07',{expected_task_version:1,fields_schema:f.schema});
  contracts.validate('Request19',{expected_proposal_version:1,patch:[{op:'UPDATE_FIELD',field_id:'sum',field:f.schema.fields[2]}]});
  expect(()=>contracts.validate('SchemaDefinition',{...f.schema,fields:[{...f.schema.fields[2],value_rule:{...f.schema.fields[2]!.value_rule,code:'eval'}}]})).toThrow();expect(contracts.operations).toHaveLength(56);
 });
 it.each([
  ['DECIMAL_ADD','0.10','0.20','0.30'],['DECIMAL_SUBTRACT','0.10','0.20','-0.10'],['DECIMAL_ADD','9007199254740993.01','0.09','9007199254740993.10']
 ] as const)('independently computes %s without floating money', (operation,a,b,result)=>{
  const f=setup([field('a'),field('b'),derive(field('out'),op(operation,ref('a'),ref('b')))],[a,b,result]);f.trace();expect(f.report().quality).toBe('PASSED');expect(f.record.fields[2]!.typed_value).toBe(result);
 });
 it.each([['HALF_UP','1.005','1.01'],['HALF_EVEN','1.005','1.00'],['HALF_EVEN','1.015','1.02'],['HALF_UP','-1.005','-1.01'],['HALF_EVEN','-1.005','-1.00']] as const)('rounds %s %s once at the explicit target scale', (rounding,input,output)=>{
  const f=setup([field('a'),derive(field('out'),ref('a'))],[input,output]);f.schema.fields[0]!.scale=3;f.schema.rounding=rounding;f.trace();expect(f.report().quality).toBe('PASSED');
 });
 it('keeps rational intermediate results exact instead of rounding each division',()=>{
  const f=setup([field('a'),derive(field('out'),op('DECIMAL_MULTIPLY',op('DECIMAL_DIVIDE',ref('a'),constant('3.0')),constant('3.0'))) ],['1.00','1.00']);f.trace();expect(f.report().quality).toBe('PASSED');
 });
 it.each(['units','compound','scale','cycle','self','constant-derive','date','arity','depth','nodes','unknown','duplicate-rule'] as const)('rejects %s before schema adoption or patch',kind=>{
  const f=sumFixture(),original=structuredClone(f.schema),out=f.schema.fields[2]!;
  if(kind==='units')f.schema.fields[1]!.unit='USD';if(kind==='compound')out.value_rule!.expression=op('DECIMAL_MULTIPLY',ref('a'),ref('b'));if(kind==='scale')delete out.scale;
  if(kind==='cycle')f.schema.fields[0]!.value_rule={...out.value_rule!,rule_id:newId(),expression:ref('sum')};if(kind==='self')out.value_rule!.expression=ref('sum');if(kind==='constant-derive')out.value_rule!.expression=constant('0','DECIMAL','元');
  if(kind==='date')out.type='DATE';if(kind==='arity')out.value_rule!.expression={op:'DECIMAL_ADD',args:[ref('a')]} as never;
  if(kind==='depth'){let x=ref('a');for(let i=0;i<10;i++)x=op('DECIMAL_MULTIPLY',x,constant('1'));out.value_rule!.expression=x;}
  if(kind==='nodes'){const tree=(n:number):Expr=>n?op('DECIMAL_ADD',tree(n-1),tree(n-1)):ref('a');out.value_rule!.expression=tree(6);}
  if(kind==='unknown')out.value_rule!.expression={op:'HTTP',url:'https://synthetic.invalid'} as never;if(kind==='duplicate-rule')f.schema.fields[0]!.value_rule={...out.value_rule!,expression:ref('b')};
  expect(()=>validateSchema(f.schema)).toThrow();expect(()=>applySchemaPatch(original,f.schema.fields.map(field=>({op:'UPDATE_FIELD' as const,field_id:field.field_id,field})))).toThrow();
 });
 it('matches an independent Decimal oracle over a bounded signed integer-cent and rational division domain',()=>{
  const f=sumFixture();f.schema.rounding='HALF_EVEN';const item=compileValueRules(f.schema)[0]!;let checked=0;
  for(let a=-24;a<=24;a++)for(let b=-24;b<=24;b++){
   const left=new Decimal(a).div(100).toFixed(2),right=new Decimal(b).div(100).toFixed(2),values=new Map([['a',left],['b',right]]);
   expect(item.evaluate(values,valueWork())).toBe(new Decimal(left).plus(right).toFixed(2));checked++;
  }
  const division=setup([field('a'),field('b','INTEGER',null),derive(field('out'),op('DECIMAL_DIVIDE',ref('a'),ref('b'))) ],['0.00',1,'0.00']);division.schema.rounding='HALF_EVEN';const d=compileValueRules(division.schema)[0]!;
  for(let n=-50;n<=50;n++)for(let denom=1;denom<=13;denom++){expect(d.evaluate(new Map<string,Scalar>([['a',new Decimal(n).div(100).toFixed(2)],['b',denom]]),valueWork())).toBe(new Decimal(n).div(100).div(denom).toDecimalPlaces(2,Decimal.ROUND_HALF_EVEN).plus(0).toFixed(2));checked++;}
  expect(checked).toBe(3714);
 });
 it('commits rule, target type/unit/format and rounding, without observing post-compile schema mutation',()=>{
  const f=sumFixture(),item=compileValueRules(f.schema)[0]!,hash=item.hash;f.schema.rounding='HALF_UP';f.schema.fields[2]!.value_rule!.reason='changed';
  expect(item.evaluate(new Map([['a','0.10'],['b','0.20']]),valueWork())).toBe('0.30');expect(compileValueRules(f.schema)[0]!.hash).not.toBe(hash);expect(Object.isFrozen(item.rule)).toBe(true);
 });
 it('exposes deterministic work exhaustion instead of completing a partial verification',()=>{
  const f=sumFixture(),item=compileValueRules(f.schema)[0]!;expect(()=>item.evaluate(new Map([['a','0.10'],['b','0.20']]),{remaining:1})).toThrow(expect.objectContaining({code:'VALUE_RULE_WORK_EXCEEDED'}));
  const record=f.record;f.trace();expect(()=>verifyValueRules(record,[item],[],new Map(),true,()=>true,{remaining:0},()=>{})).toThrow(expect.objectContaining({code:'VALUE_RULE_WORK_EXCEEDED'}));
 });
});

 it('bounds malicious recursive input before Ajv, supports only explicit rounding patches, and does not mutate confirmed schemas',()=>{
  const f=sumFixture(),original=structuredClone(f.schema);let expression=ref('a');for(let i=0;i<200;i++)expression=op('DECIMAL_ADD',expression,ref('b'));f.schema.fields[2]!.value_rule!.expression=expression;
  expect(()=>contracts.validate('SchemaDefinition',f.schema)).toThrow(expect.objectContaining({code:'VALUE_RULE_COMPLEXITY_EXCEEDED'}));expect(()=>compileValueRules(f.schema)).toThrow();
  const cyclic:any={op:'DECIMAL_ADD',args:[]};cyclic.args=[cyclic,ref('a')];f.schema.fields[2]!.value_rule!.expression=cyclic;expect(()=>contracts.validate('SchemaDefinition',f.schema)).toThrow();
  const request={expected_proposal_version:1,patch:[{op:'SET_ROUNDING',rounding:'HALF_EVEN'}]};contracts.validate('Request19',request);
  const changed=applySchemaPatch(original,request.patch as never);expect(changed.rounding).toBe('HALF_EVEN');expect(original.rounding).toBe('NONE');expect(compileValueRules(changed)[0]!.hash).not.toBe(compileValueRules(original)[0]!.hash);
  expect(()=>applySchemaPatch(original,[{op:'SET_ROUNDING',rounding:'DOWN'}] as never)).toThrow();
 });

describe('approved value rules verify candidates without filling facts',()=>{
 it('verifies an approved sum, preserves exact facts, and binds sorted dependency/evidence steps',()=>{
  const f=sumFixture();f.trace();const before=structuredClone(f.candidate),result=f.report();expect(result.quality).toBe('PASSED');expect(f.candidate).toEqual(before);expect(result.valueRuleChecks).toContainEqual(expect.objectContaining({field_id:'sum',status:'VERIFIED'}));
  const item=compileValueRules(f.schema)[0]!;expect(f.record.fields[2]!.transform_chain).toEqual([{rule_id:item.rule.rule_id,version:VALUE_RULE_VERSION,input_field_ids:['a','b'],description:'rule_sha256:'+item.hash}]);
 });
 it.each(['value','status','raw','rule-id','hash','version','dependency','evidence','duplicate-evidence','normalized-chain'] as const)('blocks %s tampering while retaining candidate value and identity',kind=>{
  const f=sumFixture();f.trace();const target=f.record.fields[2]!;
  if(kind==='value')target.typed_value='0.31';if(kind==='status')target.status='EXTRACTED';if(kind==='raw')target.raw_text='0.30';if(kind==='rule-id')target.transform_chain[0]!.rule_id=newId();if(kind==='hash')target.transform_chain[0]!.description='rule_sha256:'+'0'.repeat(64);if(kind==='version')target.transform_chain[0]!.version='other';if(kind==='dependency')target.transform_chain[0]!.input_field_ids=['a'];if(kind==='evidence')target.evidence_ids=f.record.fields[0]!.evidence_ids;if(kind==='duplicate-evidence')target.evidence_ids.push(target.evidence_ids[0]!);if(kind==='normalized-chain')target.transform_chain.unshift({rule_id:'TRIM',version:'P07-NORMALIZE-1',input_field_ids:['sum'],description:'unapproved'});
  const original=structuredClone(f.candidate),result=f.report();expect(result.quality).toBe('NEEDS_REVIEW');expect(result.valueRuleChecks![0]!.status).toBe('UNVERIFIED');expect(result.records[0]!.fields[2]!.typed_value).toBe(target.typed_value);expect(f.candidate).toEqual(original);
 });
 it.each(['CONFLICT','UNREADABLE','MISSING','BAD_TRANSFORM','LOW_CONFIDENCE','FIELD_WARNING','ROW_BLOCKER'] as const)('cannot derive from %s dependency',mode=>{
  const f=sumFixture();f.trace();const a=f.record.fields[0]!;
  if(['CONFLICT','UNREADABLE','MISSING'].includes(mode)){a.status=mode as never;a.typed_value=null;}if(mode==='BAD_TRANSFORM'){a.status='NORMALIZED';a.transform_chain=[{rule_id:'invented',version:'other',input_field_ids:['a'],description:''}];}if(mode==='LOW_CONFIDENCE')f.unit.confidence=0.2;
  if(mode==='FIELD_WARNING')f.candidate.issues.push({issue_id:newId(),record_id:f.record.record_id,field_id:'a',code:'INVALID_FIELD_VALUE',severity:'BLOCKER',message:'synthetic block',status:'OPEN',evidence_ids:[],allowed_decisions:[]});
  if(mode==='ROW_BLOCKER')f.candidate.issues.push({issue_id:newId(),record_id:f.record.record_id,field_id:null,code:'SEMANTIC_QUESTION',severity:'BLOCKER',message:'synthetic block',status:'OPEN',evidence_ids:[],allowed_decisions:[]});
  expect(f.report().valueRuleChecks![0]).toMatchObject({status:'UNVERIFIED',reason_code:'VALUE_RULE_DEPENDENCY_UNVERIFIED'});
 });
 it('refuses unapproved derived values even if they are null or equal to an apparent calculation',()=>{
  const f=sumFixture();f.trace();delete f.schema.fields[2]!.value_rule;expect(f.report().issues.some(i=>i.code==='UNVERIFIED_DERIVATION')).toBe(true);f.record.fields[2]!.typed_value=null;expect(f.report().issues.some(i=>i.code==='UNVERIFIED_DERIVATION')).toBe(true);
 });
 it('requires approved exact rounding, rejects division by zero and integer/final decimal overflow',()=>{
  for(const [a,b,kind] of [['1.00',3,'rounding'],['1.00',0,'zero'],['999999999999999999999999999999.00',1,'overflow']] as const){
   const f=setup([field('a'),field('b','INTEGER',null),derive(field('out'),op(kind==='overflow'?'DECIMAL_MULTIPLY':'DECIMAL_DIVIDE',ref('a'),kind==='overflow'?constant('10'):ref('b'))) ],[a,b,'0.00']);f.trace();expect(f.report().valueRuleChecks![0]!.status).toBe('UNVERIFIED');
  }
 });
 it('verifies chained derived values in topology order with every upstream step/evidence, and rejects an omitted chain',()=>{
  const f=sumFixture();f.schema.fields.push(derive({...field('double'),order:3},op('DECIMAL_MULTIPLY',ref('sum'),constant('2'))));f.record.fields.push({field_id:'double',typed_value:'0.60',raw_text:null,status:'DERIVED',unit:'元',evidence_ids:[],transform_chain:[]});f.trace();
  expect(f.report().valueRuleChecks!.map(c=>c.status)).toEqual(['VERIFIED','VERIFIED']);expect(f.record.fields[3]!.transform_chain).toHaveLength(2);
  f.record.fields[3]!.transform_chain.shift();expect(f.report().valueRuleChecks![1]).toMatchObject({status:'UNVERIFIED',reason_code:'VALUE_RULE_TRACE_MISMATCH'});
 });
 it('accepts a server-confirmed user value as an exact dependency and never trusts an unconfirmed one',()=>{
  const f=sumFixture();f.trace();const a=f.record.fields[0]!;a.status='USER_PROVIDED';a.evidence_ids=[];a.raw_text=null;f.trace();expect(()=>f.report()).toThrow();expect(f.report(new Map([[f.record.record_id+':a','0.10']])).quality).toBe('PASSED');
 });
 it('checks source copy before any default, preserving legitimate zero and false',()=>{
  const f=defaultFixture('5.00',false,'5.00');f.trace();expect(f.report().quality).toBe('PASSED');expect(f.record.fields[2]!.status).toBe('DERIVED');expect(f.record.fields[2]!.transform_chain.at(-1)!.input_field_ids).toEqual(['original']);
  const z=defaultFixture('0.00',true,'0.00');z.trace();expect(z.report().quality).toBe('PASSED');
  const target={...field('out','BOOLEAN',null),value_rule:{version:VALUE_RULE_VERSION,rule_id:newId(),mode:'DEFAULT',missing_text:'original:明确空白',reason:'synthetic explicit default',source_field_id:'source',when:{field_id:'guard',equals:true},expression:constant(true,'BOOLEAN')}} as Field;
  const bool=setup([field('source','BOOLEAN',null),field('guard','BOOLEAN',null),target],[false,true,false]);bool.trace();expect(bool.report().quality).toBe('PASSED');
 });
 it('defaults only with explicit verified missing-source evidence and exact true condition',()=>{
  const f=defaultFixture();f.trace();const original=structuredClone(f.candidate),result=f.report();expect(result.quality).toBe('PASSED');expect(result.records[0]!.fields[2]).toMatchObject({status:'DEFAULTED',typed_value:'0.00',raw_text:null});expect(f.candidate).toEqual(original);expect(result.valueRuleChecks![0]!.status).toBe('VERIFIED');
 });
 it.each(['NO_ABSENCE_EVIDENCE','CONFLICT','UNREADABLE','GUARD_NULL','GUARD_CONFLICT','INCOMPLETE_SCOPE'] as const)('does not default for %s',kind=>{
  const f=defaultFixture();f.trace();if(kind==='NO_ABSENCE_EVIDENCE')f.record.fields[0]!.evidence_ids=[];if(kind==='CONFLICT')f.record.fields[0]!.status='CONFLICT';if(kind==='UNREADABLE')f.record.fields[0]!.status='UNREADABLE';if(kind==='GUARD_NULL'){f.record.fields[1]!.typed_value=null;f.record.fields[1]!.status='MISSING';}if(kind==='GUARD_CONFLICT')f.record.fields[1]!.status='CONFLICT';if(kind==='INCOMPLETE_SCOPE')f.unit.readability='PARTIAL';
  expect(f.report().valueRuleChecks![0]!.status).toBe('UNVERIFIED');
 });
 it('requires the exact user-approved missing excerpt rather than any source reference or partial marker',()=>{
  const f=defaultFixture();f.trace();expect(f.report().quality).toBe('PASSED');
  const rule=f.schema.fields[2]!.value_rule!;if(rule.mode!=='DEFAULT')throw new Error('Fixture requires DEFAULT.');
  for(const missing_text of ['eligible:true','明确空白']){f.schema.fields[2]!.value_rule={...rule,missing_text};f.trace();expect(f.report().valueRuleChecks![0]).toMatchObject({status:'UNVERIFIED',reason_code:'VALUE_RULE_DEFAULT_UNPROVEN'});}
  f.schema.fields[2]!.value_rule=rule;f.trace();expect(f.report().quality).toBe('PASSED');
 });
 it('keeps optional output missing when the verified default condition is false, and rejects sneaking in a default',()=>{
  const f=defaultFixture(null,false,null),target=f.record.fields[2]!;target.evidence_ids=[];expect(f.report().quality).toBe('PASSED');expect(f.report().valueRuleChecks![0]!.status).toBe('NOT_APPLIED');
  target.typed_value='0.00';f.trace();expect(f.report().valueRuleChecks![0]).toMatchObject({status:'UNVERIFIED',reason_code:'VALUE_RULE_NOT_APPLICABLE'});
 });
 it('does not permit direct output overrides and retains review-only decisions for calculation failures',()=>{
  const f=sumFixture();f.trace();f.record.fields[2]!.status='USER_PROVIDED';const key=f.record.record_id+':sum';const result=f.report(new Map([[key,'0.30']]));expect(result.quality).toBe('NEEDS_REVIEW');
  expect(result.issues.find(i=>i.code==='VALUE_RULE_STATUS_MISMATCH')?.allowed_decisions).toEqual(['KEEP_UNRESOLVED']);
 });
 it('never defaults over a non-null original that failed precision/format or zero/false semantics',()=>{
  const f=defaultFixture('0.00',true,'1.00');f.trace();expect(f.report().valueRuleChecks![0]).toMatchObject({status:'UNVERIFIED',reason_code:'VALUE_RULE_RESULT_MISMATCH'});
 });
 it('charges cumulative work across every row and rejects total exhaustion without returning partial success',()=>{
  const f=sumFixture();f.trace();const items=compileValueRules(f.schema),work={remaining:30};let verified=0;expect(()=>{for(let i=0;i<100;i++){verifyValueRules(f.record,items,[],new Map(),true,()=>true,work,()=>{});verified++;}}).toThrow(expect.objectContaining({code:'VALUE_RULE_WORK_EXCEEDED'}));expect(verified).toBeGreaterThan(0);expect(verified).toBeLessThan(100);
 });
 it('checks private-rule narrative and string constants without mistaking structural booleans for customer facts',async()=>{
  const f=defaultFixture(),library=new LibraryService(contracts,{} as never,{} as never,{} as never,{} as never);
  f.schema.fields[2]!.value_rule!.reason='用户批准条件成立时采用常量';
  const tx={query:async()=>({rows:[{raw_text:'true'}]})};await expect(library.pureSchema(tx as never,f.schema,'合成规范',{id:newId()} as never)).resolves.toBeTruthy();
  f.schema.fields[2]!.value_rule!.reason='说明中不允许夹带 true 这个具体来源字面值';await expect(library.pureSchema(tx as never,f.schema,'合成规范',{id:newId()} as never)).rejects.toMatchObject({code:'TEMPLATE_REVIEW_REQUIRED'});
  const text=setup([field('raw','TEXT',null),field('guard','BOOLEAN',null),{...field('out','TEXT',null),value_rule:{version:VALUE_RULE_VERSION,mode:'DEFAULT',missing_text:'raw:明确空白',rule_id:newId(),reason:'批准文本常量',source_field_id:'raw',when:{field_id:'guard',equals:true},expression:constant('PRIVATE_CUSTOMER','TEXT')}}],[null,true,'PRIVATE_CUSTOMER']);
  await expect(library.pureSchema({query:async()=>({rows:[{raw_text:'PRIVATE_CUSTOMER'}]})} as never,text.schema,'合成规范',{id:newId()} as never)).rejects.toMatchObject({code:'TEMPLATE_REVIEW_REQUIRED'});
 });
 it('preserves approved rules in a pure private schema and in nine-file independent readback',async()=>{
  const f=sumFixture();f.trace();const library=new LibraryService(contracts,{} as never,{} as never,{} as never,{} as never),pure=await library.pureSchema({} as never,f.schema,'合成计算规范');expect(pure.fields[2]!.value_rule).toEqual(f.schema.fields[2]!.value_rule);
  const result=f.report(),store=new LocalStore(root,PROJECT_ROOT);await store.initialize();const session=newId();await store.prepareSession(session);
  await buildArtifacts(store,session,newId(),result,'a'.repeat(64),'b'.repeat(64),{artifactSetId:newId(),taskId:newId(),runId:newId(),resultVersion:1,sourceSetHash:'c'.repeat(64),createdAt:new Date().toISOString(),model:null});await validatePackage(store,session,result);
  const key='sessions/'+session+'/candidate/result.json',json=JSON.parse((await store.read(key)).toString());expect(json.value_rule_checks).toEqual(result.valueRuleChecks);expect(json.records[0].fields[2].transform_chain).toEqual(f.record.fields[2]!.transform_chain);
  const wb=new ExcelJS.Workbook();await wb.xlsx.load(await store.read('sessions/'+session+'/candidate/result.xlsx') as never);expect(wb.getWorksheet('_sources')!.getRow(4).getCell(8).text).toContain('rule_sha256');
  delete json.value_rule_checks;const bytes=Buffer.from(JSON.stringify(json));await store.removeObject(key);await store.write(key,bytes);const mk='sessions/'+session+'/candidate/manifest.json',m=JSON.parse((await store.read(mk)).toString()),entry=m.files.find((x:any)=>x.name==='result.json');entry.bytes=bytes.length;entry.sha256=sha256(bytes);await store.removeObject(mk);await store.write(mk,Buffer.from(JSON.stringify(m)));await expect(validatePackage(store,session,result)).rejects.toThrow();
 });
});
