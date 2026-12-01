import {beforeAll,describe,expect,it} from 'vitest';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {contentHash,newId,sha256} from '../../src/shared/crypto.js';
import {validateResult,type SourceUnit} from '../../src/validation/result.js';
import {validateEvidenceLocator} from '../../src/validation/provenance.js';
import {verifiedNormalization,NORMALIZATION_VERSION} from '../../src/validation/normalization.js';
import {allowsConditionalMissing,validateSchema,validateValue} from '../../src/validation/schema.js';
const contracts=new Contracts();beforeAll(()=>contracts.initialize());
function fixture(){
 const field:Schema['SchemaField']={field_id:'name',label:'姓名',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:''};
 const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'DISCOVERED',purpose:'合成边界',row_kind:'一人一行',fields:[field],identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const unit:SourceUnit={unit_id:newId(),source_id:newId(),ordinal:0,kind:'TEXT_SPAN',text:'姓名：张三',sha256:sha256('姓名：张三'),locator:{version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:0,span:[0,5],bbox:null,path:null},readability:'READABLE',confidence:null,limitations:[]};
 const evidenceId=newId();const record:Schema['Record']={record_id:newId(),ordinal:0,disposition:'ACCEPTED',fields:[{field_id:'name',raw_text:'张三',typed_value:'张三',status:'EXTRACTED',unit:null,transform_chain:[],evidence_ids:[evidenceId]}],issue_ids:[],exclusion_reason:null};
 const candidate={protocol:'P07-CANDIDATE-1',schema_sha256:contentHash(schema),records:[record],issues:[] as Schema['Issue'][],evidence:[{evidence_id:evidenceId,unit_id:unit.unit_id,excerpt:'张三',locator:structuredClone(unit.locator)}],coverage:[{unit_id:unit.unit_id,disposition:'READ',reason:null}],limitations:[]};
 return {field,schema,unit,record,candidate};
}
function evaluate(f:ReturnType<typeof fixture>){f.candidate.schema_sha256=contentHash(f.schema);return validateResult(contracts,f.schema,[f.unit],f.candidate);}
describe('T01 trusted evidence and value boundaries',()=>{
 it('rejects out-of-unit, reversed and wrong-excerpt spans, including nonzero source offsets',()=>{
  const f=fixture();for(const span of [[99,100],[4,3],[0,2],[0,0]]){f.candidate.evidence[0]!.locator.span=span as [number,number];expect(()=>evaluate(f)).toThrow();}
  f.unit.locator.span=[4000,4005];f.candidate.evidence[0]!.locator.span=[4003,4005];expect(evaluate(f).quality).toBe('PASSED');
  f.candidate.evidence[0]!.locator.span=[3,5];expect(()=>evaluate(f)).toThrow(/范围/);
 });
 it('preserves valid Unicode-codepoint coordinates over an exhaustive bounded domain',()=>{
  // No new PBT dependency: all substrings across generated multilingual strings.
  const alphabet=['中','😀','e','\u0301'];
  for(let n=1;n<=24;n++){const points=Array.from({length:n},(_,i)=>alphabet[i%alphabet.length]!);const text=points.join('');const base=4000+n;
   const locator:Schema['Locator']={version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:1,path:null,span:[base,base+n]};
   for(let a=0;a<n;a++)for(let b=a+1;b<=n;b++){const excerpt=points.slice(a,b).join('');expect(()=>validateEvidenceLocator({text,locator},{...locator,span:[base+a,base+b]},excerpt)).not.toThrow();}
   for(const span of [[base-1,base+1],[base,base+n+1],[base+n,base+n]])expect(()=>validateEvidenceLocator({text,locator},{...locator,span:span as [number,number]},'x')).toThrow();
  }
 });
 it('rejects invented or reversed boxes and accepts only a trusted region',()=>{
  const locator:Schema['Locator']={version:'1',kind:'IMAGE_BBOX',page_or_ordinal:0,path:'image',bbox:[0,0,1,1]};const unit={text:'合成OCR',locator};
  expect(()=>validateEvidenceLocator(unit,{...locator,bbox:[0.5,0.5,0.1,0.1]},'OCR')).toThrow();
  expect(()=>validateEvidenceLocator(unit,{...locator,bbox:[0.1,0.1,0.8,0.8]},'OCR')).toThrow();
  expect(()=>validateEvidenceLocator(unit,locator,'OCR')).not.toThrow();
  expect(()=>validateEvidenceLocator({text:'OCR',locator:{...locator,bbox:null}},locator,'OCR')).toThrow();
 });
 it('does not accept arbitrary or non-recomputable normalization declarations',()=>{
  const f=fixture();Object.assign(f.record.fields[0]!,{typed_value:'另一姓名',status:'NORMALIZED',transform_chain:[{rule_id:'invented',version:'1',input_field_ids:['name'],description:'说它正确并不构成规则'}]});
  expect(evaluate(f).issues.some(i=>i.code==='UNVERIFIED_TRANSFORM')).toBe(true);expect(evaluate(f).counts.accepted).toBe(0);
 });
 it('accepts finite lexical normalization and refuses altered output, version or dependencies',()=>{
  const f=fixture(),v=f.record.fields[0]!;v.raw_text=' 张三 ';v.typed_value='张三';v.status='NORMALIZED';v.transform_chain=[{rule_id:'TRIM',version:NORMALIZATION_VERSION,input_field_ids:['name'],description:''}];
  f.unit.text='姓名： 张三 ';f.unit.sha256=sha256(f.unit.text);f.unit.locator.span=[0,7];f.candidate.evidence[0]!.excerpt=' 张三 ';f.candidate.evidence[0]!.locator.span=[3,7];
  expect(evaluate(f).quality).toBe('PASSED');
  v.transform_chain[0]!.version='unregistered';expect(verifiedNormalization(f.field,v)).toBe(false);
  v.transform_chain[0]!.version=NORMALIZATION_VERSION;v.transform_chain[0]!.input_field_ids=['another'];expect(verifiedNormalization(f.field,v)).toBe(false);
 });
 it('retains unapproved excluded rows rather than certifying an empty successful result',()=>{
  const f=fixture();f.record.disposition='EXCLUDED';f.record.exclusion_reason='模型自行排除';const r=evaluate(f);
  expect(r.counts).toMatchObject({total_candidates:1,accepted:0,needs_review:1,excluded:0});expect(r.issues.some(i=>i.code==='EXCLUSION_UNCONFIRMED')).toBe(true);expect(r.quality).toBe('NEEDS_REVIEW');
 });
 it.each(['TEXT','INTEGER','DECIMAL','BOOLEAN','DATE','DATETIME','ENUM'] as const)('accepts legitimate optional missing %s but not conflicts or hidden nonnull values',type=>{
  const f=fixture();Object.assign(f.field,{type,required:false,nullable:true});Object.assign(f.record.fields[0]!,{raw_text:null,typed_value:null,status:'MISSING',evidence_ids:[]});
  expect(evaluate(f).quality).toBe('PASSED');f.record.fields[0]!.status='CONFLICT';expect(evaluate(f).quality).toBe('NEEDS_REVIEW');
 });
 it('rejects required/nullable ambiguity and keeps 0 and false valid',()=>{
  const f=fixture();f.field.nullable=true;expect(()=>validateSchema(f.schema)).toThrow(/条件/);expect(()=>validateValue(f.field,null)).toThrow();
  expect(()=>validateValue({...f.field,type:'INTEGER',nullable:false},0)).not.toThrow();expect(()=>validateValue({...f.field,type:'BOOLEAN',nullable:false},false)).not.toThrow();
 });
 it('permits conditional absence only with known-false approved conditions',()=>{
  const f=fixture();f.field.nullable=true;f.schema.fields.push({field_id:'required_for',label:'适用',order:1,type:'BOOLEAN',required:false,nullable:true,unit:null,description:''});
  f.schema.rules=[{op:'REQUIRED_IF',field_id:'name',args:[{op:'COMPARE',comparator:'EQ',args:[{op:'FIELD',field_id:'required_for'},{op:'CONST',value:true}]}]}];
  validateSchema(f.schema);expect(allowsConditionalMissing(f.schema,f.field,new Map([['required_for',false]]))).toBe(true);
  expect(allowsConditionalMissing(f.schema,f.field,new Map([['required_for',true]]))).toBe(false);
  expect(allowsConditionalMissing(f.schema,f.field,new Map([['required_for',null]]))).toBe(false);
 });
 it('recomputes integer/decimal/boolean literals over bounded generated values and rejects altered results',()=>{
  const f=fixture(),value=f.record.fields[0]!;value.status='NORMALIZED';
  for(let n=-100;n<=100;n++){f.field.type='INTEGER';value.raw_text=String(n);value.typed_value=n;value.transform_chain=[{rule_id:'INTEGER_LITERAL',version:NORMALIZATION_VERSION,input_field_ids:['name'],description:''}];
   expect(verifiedNormalization(f.field,value)).toBe(true);value.typed_value=n+1;expect(verifiedNormalization(f.field,value)).toBe(false);}
  f.field.type='DECIMAL';value.raw_text='12.300';value.typed_value='12.3';value.transform_chain=[{rule_id:'DECIMAL_LITERAL',version:NORMALIZATION_VERSION,input_field_ids:['name'],description:''}];expect(verifiedNormalization(f.field,value)).toBe(true);
  f.field.type='BOOLEAN';for(const b of [true,false]){value.raw_text=String(b);value.typed_value=b;value.transform_chain=[{rule_id:'BOOLEAN_LITERAL',version:NORMALIZATION_VERSION,input_field_ids:['name'],description:''}];expect(verifiedNormalization(f.field,value)).toBe(true);}
 });
 it('cannot extract a changed numeric fact from an unrelated raw literal',()=>{
  const f=fixture();f.field.type='INTEGER';Object.assign(f.record.fields[0]!,{raw_text:'28',typed_value:99});f.unit.text='报价28';f.unit.sha256=sha256(f.unit.text);f.unit.locator.span=[0,4];f.candidate.evidence[0]!.excerpt='28';f.candidate.evidence[0]!.locator.span=[2,4];
  expect(evaluate(f).quality).toBe('NEEDS_REVIEW');f.record.fields[0]!.typed_value=28;expect(evaluate(f).quality).toBe('PASSED');
 });
});
