import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {rm} from 'node:fs/promises';
import ExcelJS from 'exceljs';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {TEXT_FORMAT_VERSION,type TextFormat} from '../../src/shared/schema-contract.js';
import {compileTextFormat,formatWork,TEXT_FORMAT_LIMITS} from '../../src/validation/text-format.js';
import {validateSchema,validateValue} from '../../src/validation/schema.js';
import {validateResult,type SourceUnit} from '../../src/validation/result.js';
import {validationSections} from '../../src/validation/lineage.js';
import {repairFeedback} from '../../src/validation/repair.js';
import {contentHash,newId,sha256} from '../../src/shared/crypto.js';
import {applySchemaPatch} from '../../src/validation/schema-patch.js';
import {LibraryService} from '../../src/domain/library-service.js';
import {LocalStore,RESULT_FILES} from '../../src/storage/local-store.js';
import {buildArtifacts} from '../../src/storage/artifacts.js';
import {validatePackage} from '../../src/validation/package.js';
import {PROJECT_ROOT} from '../../src/shared/config.js';
const contracts=new Contracts(),root=join(PROJECT_ROOT,'runtime/tests/text-format-'+newId());
beforeAll(()=>contracts.initialize());afterAll(()=>rm(root,{recursive:true,force:true}));
const fmt=(pattern:string,max_codepoints=64):TextFormat=>({version:TEXT_FORMAT_VERSION,pattern,max_codepoints});
function fixture(text='AB0012'){
 const field:Schema['SchemaField']={field_id:'code',label:'编号',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:'保留前导零',text_format:fmt('^[A-Z]{2}[0-9]{4}$',6)};
 const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'MANUAL',purpose:'合成格式验收',row_kind:'一条编号一行',fields:[field],identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const unit:SourceUnit={unit_id:newId(),source_id:newId(),ordinal:0,kind:'TEXT_SPAN',text,sha256:sha256(text),locator:{version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:0,span:[0,Array.from(text).length],bbox:null,path:null},readability:'READABLE',confidence:null,limitations:[]};
 const evidence=newId(),record:Schema['Record']={record_id:newId(),ordinal:0,disposition:'ACCEPTED',fields:[{field_id:'code',raw_text:text,typed_value:text,status:'EXTRACTED',unit:null,evidence_ids:[evidence],transform_chain:[]}],issue_ids:[],exclusion_reason:null};
 const candidate={protocol:'P07-CANDIDATE-1',schema_sha256:contentHash(schema),records:[record],issues:[] as Schema['Issue'][],evidence:[{evidence_id:evidence,unit_id:unit.unit_id,excerpt:text,locator:unit.locator}],coverage:[{unit_id:unit.unit_id,disposition:'READ',reason:null}],limitations:[]};
 return {schema,field,unit,record,candidate};
}
describe('P07-TEXT-FORMAT-1 bounded non-backtracking language',()=>{
 it.each([
  ['^[A-Z]{2}[0-9]{4}$','AB0012',true],['^[A-Z]{2}[0-9]{4}$','AB12',false],['^[A-Z]{2}[0-9]{4}$','AB0012\n',false],
  ['^a?$','',true],['^a?$','a',true],['^a?$','aa',false],['^$','',true],['^$','\n',false],
  ['^😀{1,2}$','😀😀',true],['^😀{1,2}$','😀😀😀',false],['^.{1,2}$','😀中',true],['^.{1,2}$','\n',false],['^.{1,2}$','\u2028',false],
  ['^[^ab]{1,3}$','😀中',true],['^[^ab]{1,3}$','a',false],['^\\d{2}$','01',true],['^\\d{2}$','０１',false],
  ['^\\w{1,3}$','A_9',true],['^\\w{1,3}$','中文',false],['^\\s{1,2}$','\t ',true],['^\\s{1,2}$','\u00a0',false],
  ['^AB\\.\\[x\\]$','AB.[x]',true],['^[a-c-]{2}$','c-',true],['^a{0}b$','b',true],['^a{0,2}a{1,2}$','aaa',true],
 ] as const)('%s on explicit value returns %s', (pattern,value,expected)=>{expect(compileTextFormat(fmt(pattern)).test(value)).toBe(expected);});
 it.each(['a','a$','^a','^(a+)+$','^(a){2}$','^a|b$','^(?=a)a$','^a+$','^a*$','^a{1,}$','^a??$','^a{1,2}?$',
  '^\\1$','^\\p{L}$','^\\u0041$','^\\x41$','^\\D$','^[z-a]$','^[]$','^[^]$','^[a-\\d]$','^[a$','^a{2,1}$','^a{01}$','^a{1025}$','^a{999999}$','^'+ 'a'.repeat(65)+'$','^'+ 'a'.repeat(255)+'$','^\ud800$'])('rejects unsupported or excessive syntax %s before evaluation',pattern=>{expect(()=>compileTextFormat(fmt(pattern,1024))).toThrow();});
 it('does not trim, normalize Unicode, coerce numbers or accept lone surrogate text',()=>{
  const check=compileTextFormat(fmt('^é$',2));expect(check.test('é')).toBe(true);expect(check.test('e\u0301')).toBe(false);expect(check.test(' é')).toBe(false);
  expect(compileTextFormat(fmt('^.{1}$',1)).test('😀')).toBe(true);expect(compileTextFormat(fmt('^.{1}$',1)).test('\ud800')).toBe(false);expect(compileTextFormat(fmt('^.{1}$',1)).test(1 as never)).toBe(false);
 });
 it('matches an independent generated-language oracle for bounded ambiguous atom sequences and all short values',()=>{
  // Finite grammar/language enumeration is independent of the implementation DP and contains no user patterns.
  const atoms=[{source:'a',values:['a']},{source:'[ab]',values:['a','b']},{source:'😀',values:['😀']}],quantifiers=[{source:'?',min:0,max:1},{source:'{1}',min:1,max:1},{source:'{0,2}',min:0,max:2}];
  const repeat=(letters:string[],min:number,max:number)=>{let layer=[''];const result:string[]=[];for(let n=0;n<=max;n++){if(n>=min)result.push(...layer);layer=layer.flatMap(x=>letters.map(v=>x+v));}return result;};
  const alphabet=['a','b','😀','x'];let layer=[''];const inputs=[''];for(let n=1;n<=4;n++){layer=layer.flatMap(x=>alphabet.map(v=>x+v));inputs.push(...layer);}
  let comparisons=0;for(const left of atoms)for(const right of atoms)for(const lq of quantifiers)for(const rq of quantifiers){
   const language=new Set(repeat(left.values,lq.min,lq.max).flatMap(a=>repeat(right.values,rq.min,rq.max).map(b=>a+b)));
   const match=compileTextFormat(fmt('^'+left.source+lq.source+right.source+rq.source+'$',4));for(const input of inputs){expect(match.test(input)).toBe(language.has(input));comparisons++;}
  }
  expect(comparisons).toBe(27621);
 });
 it('rejects invalid versions/shape and enforces deterministic per-match and cumulative budgets',()=>{
  for(const bad of [{...fmt('^a$'),version:'other'},{...fmt('^a$'),max_codepoints:0},{...fmt('^a$'),max_codepoints:1025},{...fmt('^a$'),flags:'g'},null])expect(()=>compileTextFormat(bad as never)).toThrow();
  const match=compileTextFormat(fmt('^a{0,1024}$',1024)),budget=formatWork(10);expect(()=>match.test('a'.repeat(1024),budget)).toThrow();expect(budget.remaining).toBe(9);
  const complex='^'+('['+'a'.repeat(64)+']{0,1024}').repeat(3)+'$';expect(()=>compileTextFormat(fmt(complex,1024)).test('a'.repeat(1024))).toThrow();
  const shared=formatWork();let count=0;expect(()=>{for(;count<1000;count++)match.test('a'.repeat(1024),shared);}).toThrow();expect(count).toBeGreaterThan(0);expect(shared.remaining).toBeGreaterThanOrEqual(0);expect(TEXT_FORMAT_LIMITS.atoms).toBe(64);
 });
 it('charges early length and malformed-scalar failures against the same shared result budget',()=>{
  const match=compileTextFormat(fmt('^a{1024}$',1024)),short=formatWork(8);expect(match.test('',short)).toBe(false);expect(short.remaining).toBe(6);
  expect(match.test('\ud800',short)).toBe(false);expect(short.remaining).toBe(3);expect(()=>match.test('ab',short)).toThrow(expect.objectContaining({code:'TEXT_FORMAT_WORK_EXCEEDED'}));
  const tooLong=formatWork(1);expect(match.test('a'.repeat(3000),tooLong)).toBe(false);expect(tooLong.remaining).toBe(0);expect(()=>match.test('',tooLong)).toThrow();
 });
 it('snapshots the compiled definition instead of observing later mutations',()=>{
  const definition=fmt('^a$',1),compiled=compileTextFormat(definition);definition.pattern='^b$';definition.max_codepoints=1024;expect(compiled.test('a')).toBe(true);expect(compiled.test('b')).toBe(false);expect(Object.isFrozen(compiled.format)).toBe(true);
 });
});

describe('schema acceptance, fact conservation and exported format contracts',()=>{
 it('accepts the additive property in nested request/response schemas while keeping unknown fields closed',()=>{
  const f=fixture();expect(contracts.validate('SchemaDefinition',f.schema)).toBe(f.schema);expect(contracts.validate('Request07',{expected_task_version:1,fields_schema:f.schema})).toBeTruthy();
  expect(contracts.validate('Request19',{expected_proposal_version:1,patch:[{op:'UPDATE_FIELD',field_id:f.field.field_id,field:f.field}]})).toBeTruthy();
  expect(()=>contracts.validate('SchemaDefinition',{...f.schema,fields:[{...f.field,text_format:{...f.field.text_format,flags:'i'}}]})).toThrow();
  expect(()=>contracts.validate('SchemaDefinition',{...f.schema,fields:[{...f.field,pattern:'^ignored$'}]})).toThrow();
  expect(contracts.operations).toHaveLength(56);
 });
 it('rejects unexecutable or non-text constraints before binding/patch acceptance and preserves the previous schema',()=>{
  const f=fixture(),before=structuredClone(f.schema);for(const type of ['INTEGER','DECIMAL','BOOLEAN','DATE','DATETIME'] as const)expect(()=>validateSchema({...f.schema,fields:[{...f.field,type}]})).toThrow();
  expect(()=>applySchemaPatch(f.schema,[{op:'UPDATE_FIELD',field_id:'code',field:{...f.field,text_format:fmt('^(a+)+$')}}])).toThrow();expect(f.schema).toEqual(before);
  const accepted=applySchemaPatch(f.schema,[{op:'UPDATE_FIELD',field_id:'code',field:{...f.field,text_format:fmt('^ID[0-9]{3}$',5)}}]);expect(accepted.fields[0]!.text_format?.pattern).toBe('^ID[0-9]{3}$');expect(f.field.text_format?.pattern).toBe('^[A-Z]{2}[0-9]{4}$');
 });
 it('preserves absent optional and conditional-required semantics while checking all non-null text/enum values',()=>{
  const f=fixture();expect(()=>validateValue({...f.field,required:false},null)).not.toThrow();expect(()=>validateValue(f.field,null)).toThrow();
  expect(()=>validateValue({...f.field,nullable:true},null,true)).not.toThrow();expect(()=>validateValue({...f.field,type:'ENUM',closed_enum:true,enum_values:['AB0012']},'AB0012')).not.toThrow();
  expect(()=>validateValue(f.field,'AB0012')).not.toThrow();for(const bad of ['AB12','AB0012\n',' AB0012',0,false])expect(()=>validateValue(f.field,bad)).toThrow();
 });
 it('marks format mismatch as a field blocker without changing facts, record IDs or entering mechanical auto repair',()=>{
  const f=fixture('AB12'),original=structuredClone(f.candidate);const result=validateResult(contracts,f.schema,[f.unit],f.candidate);
  expect(result.quality).toBe('NEEDS_REVIEW');expect(result.records[0]!.fields[0]!.typed_value).toBe('AB12');expect(result.records[0]!.record_id).toBe(f.record.record_id);expect(f.candidate).toEqual(original);
  expect(result.issues).toContainEqual(expect.objectContaining({code:'TEXT_FORMAT_MISMATCH',field_id:'code',severity:'BLOCKER'}));expect(validationSections(result).rule_validation.status).toBe('NEEDS_REVIEW');
  expect(repairFeedback(contracts,f.candidate,result,{} as never)).toBeNull();
 });
 it('cannot be downgraded by a model-preseeded same-code warning or weakened decision list',()=>{
  const f=fixture('AB12'),id=newId();f.candidate.issues.push({issue_id:id,record_id:f.record.record_id,field_id:'code',code:'TEXT_FORMAT_MISMATCH',severity:'WARNING',message:'Synthetic model says harmless.',allowed_decisions:[],evidence_ids:[],status:'OPEN'});
  const original=structuredClone(f.candidate),result=validateResult(contracts,f.schema,[f.unit],f.candidate);
  expect(result.quality).toBe('NEEDS_REVIEW');expect(result.records[0]!.disposition).toBe('NEEDS_REVIEW');expect(result.issues.filter(i=>i.code==='TEXT_FORMAT_MISMATCH')).toHaveLength(1);
  expect(result.issues.find(i=>i.issue_id===id)).toMatchObject({severity:'BLOCKER',status:'OPEN',allowed_decisions:['USER_VALUE','KEEP_UNRESOLVED']});expect(f.candidate).toEqual(original);
 });
 it('stops a whole result on shared format-work exhaustion, never silently skipping later rows',()=>{
  const f=fixture('a'.repeat(1000));f.field.text_format=fmt('^'+'a{0,999}'.repeat(28)+'$',1024);f.candidate.schema_sha256=contentHash(f.schema);
  f.candidate.records=Array.from({length:60},(_,ordinal)=>({...structuredClone(f.record),record_id:newId(),ordinal}));expect(()=>validateResult(contracts,f.schema,[f.unit],f.candidate)).toThrow(expect.objectContaining({code:'TEXT_FORMAT_WORK_EXCEEDED'}));
 });
 it('retains exact format definitions when saving a pure private schema',async()=>{
  const f=fixture(),library=new LibraryService(contracts,{} as never,{} as never,{} as never,{} as never);
  const pure=await library.pureSchema({} as never,f.schema,'合成编号规范');expect(pure.fields[0]!.text_format).toEqual(f.field.text_format);expect(pure.fields[0]!.text_format).not.toBe(f.field.text_format);
 });
 it('roundtrips all nine files and refuses a stripped result schema even after manifest hashes are recalculated',async()=>{
  const f=fixture(),result=validateResult(contracts,f.schema,[f.unit],f.candidate),store=new LocalStore(root,PROJECT_ROOT);await store.initialize();const session=newId();await store.prepareSession(session);
  const files=await buildArtifacts(store,session,newId(),result,'a'.repeat(64),'b'.repeat(64),{artifactSetId:newId(),taskId:newId(),runId:newId(),resultVersion:1,sourceSetHash:'c'.repeat(64),createdAt:new Date().toISOString(),model:null});expect(files.map(x=>x.name)).toEqual([...RESULT_FILES]);await validatePackage(store,session,result);
  const json=JSON.parse((await store.read('sessions/'+session+'/candidate/standard.json')).toString());expect(json.fields[0].text_format).toEqual(f.field.text_format);
  const book=new ExcelJS.Workbook();await book.xlsx.load(await store.read('sessions/'+session+'/candidate/standard.xlsx') as never);const sheet=book.getWorksheet('__P07_SCHEMA__')!;const encoded=[];for(let i=2;i<=sheet.rowCount;i++)encoded.push(sheet.getRow(i).getCell(4).value);expect(JSON.parse(Buffer.from(encoded.join(''),'base64').toString()).fields[0].text_format).toEqual(f.field.text_format);
  const name='result.json',key='sessions/'+session+'/candidate/'+name,value=JSON.parse((await store.read(key)).toString());delete value.schema.fields[0].text_format;const bytes=Buffer.from(JSON.stringify(value));await store.removeObject(key);await store.write(key,bytes);
  const manifestKey='sessions/'+session+'/candidate/manifest.json',manifest=JSON.parse((await store.read(manifestKey)).toString()),entry=manifest.files.find((x:{name:string})=>x.name===name);entry.bytes=bytes.length;entry.sha256=sha256(bytes);await store.removeObject(manifestKey);await store.write(manifestKey,Buffer.from(JSON.stringify(manifest)));
  await expect(validatePackage(store,session,result)).rejects.toMatchObject({code:'ARTIFACT_CONTENT_MISMATCH'});
 });
});
