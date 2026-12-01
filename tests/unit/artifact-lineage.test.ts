import {afterEach,beforeAll,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {rm} from 'node:fs/promises';
import ExcelJS from 'exceljs';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {newId,sha256,contentHash} from '../../src/shared/crypto.js';
import {PROJECT_ROOT} from '../../src/shared/config.js';
import {LocalStore,RESULT_FILES} from '../../src/storage/local-store.js';
import {buildArtifacts} from '../../src/storage/artifacts.js';
import {validatePackage} from '../../src/validation/package.js';
import {validateResult,type SourceUnit} from '../../src/validation/result.js';
import {sourceRecordLinks,coverageUsage,validationSections,MAX_FIELD_EVIDENCE_LINKS} from '../../src/validation/lineage.js';
const contracts=new Contracts(),roots:string[]=[];
beforeAll(()=>contracts.initialize());
afterEach(async()=>{for(const root of roots.splice(0))await rm(root,{recursive:true,force:true});});
function fixture(geometry=false){
 const fields:Schema['SchemaField'][]=[{field_id:'name',label:'=名称',order:1,type:'TEXT',required:true,nullable:false,unit:null,description:''},
  {field_id:'code',label:'编号',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:''}];
 const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'PROVIDED',purpose:'合成追溯表',row_kind:'一人一行',fields,identity_keys:['code'],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const texts=['001234 名称：=SUM(1,1)','987','附件仅供说明'];
 const units:SourceUnit[]=texts.map((text,ordinal)=>({unit_id:newId(),source_id:newId(),ordinal,kind:'TEXT_SPAN',text,sha256:sha256(text),locator:{version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:ordinal,span:[0,Array.from(text).length],bbox:null,path:null},readability:'READABLE',confidence:null,limitations:[]}));
 const e=[{evidence_id:newId(),unit_id:units[0]!.unit_id,excerpt:'001234',locator:units[0]!.locator},{evidence_id:newId(),unit_id:units[0]!.unit_id,excerpt:'=SUM(1,1)',locator:units[0]!.locator},{evidence_id:newId(),unit_id:units[1]!.unit_id,excerpt:'987',locator:units[1]!.locator}];
 const records:Schema['Record'][]=[{record_id:newId(),ordinal:0,disposition:'ACCEPTED',exclusion_reason:null,issue_ids:[],fields:[
  {field_id:'code',raw_text:'001234',typed_value:'001234',status:'EXTRACTED',unit:null,transform_chain:[],evidence_ids:[e[0]!.evidence_id]},
  {field_id:'name',raw_text:'=SUM(1,1)',typed_value:'=SUM(1,1)',status:'EXTRACTED',unit:null,transform_chain:[],evidence_ids:[e[1]!.evidence_id]}]},
  {record_id:newId(),ordinal:1,disposition:'ACCEPTED',exclusion_reason:null,issue_ids:[],fields:[
  {field_id:'code',raw_text:'987',typed_value:'987',status:'EXTRACTED',unit:null,transform_chain:[],evidence_ids:[e[2]!.evidence_id]},
  {field_id:'name',raw_text:null,typed_value:null,status:'MISSING',unit:null,transform_chain:[],evidence_ids:[]}]}];
 if(geometry){for(const u of units){u.kind='IMAGE_BBOX';u.locator={version:'P07-LOCATOR-1',kind:'IMAGE_BBOX',page_or_ordinal:u.ordinal,path:'image',bbox:[0.1,0.2,0.8,0.9],span:null};}for(const item of e)item.locator=units.find(u=>u.unit_id===item.unit_id)!.locator;}
 return validateResult(contracts,schema,units,{protocol:'P07-CANDIDATE-1',schema_sha256:contentHash(schema),records,issues:[],evidence:e,coverage:units.map(u=>({unit_id:u.unit_id,disposition:'READ',reason:null})),limitations:[]});
}
async function setup(geometry=false){const root=join(PROJECT_ROOT,'runtime/tests','artifact-v2-'+newId());roots.push(root);const store=new LocalStore(root,PROJECT_ROOT);await store.initialize();const session=newId();await store.prepareSession(session);const result=fixture(geometry);
 const expected=await buildArtifacts(store,session,newId(),result,'a'.repeat(64),'b'.repeat(64),{artifactSetId:newId(),taskId:newId(),runId:newId(),resultVersion:1,sourceSetHash:'c'.repeat(64),createdAt:new Date().toISOString(),model:null});
 return {root,store,session,result,expected};}
async function rewrite(store:LocalStore,session:string,name:string,data:Buffer){const key='sessions/'+session+'/candidate/'+name;await store.removeObject(key);await store.write(key,data);
 const manifestKey='sessions/'+session+'/candidate/manifest.json';const manifest=JSON.parse((await store.read(manifestKey)).toString('utf8'));const entry=manifest.files.find((x:{name:string})=>x.name===name);entry.sha256=sha256(data);entry.bytes=data.length;await store.removeObject(manifestKey);await store.write(manifestKey,Buffer.from(JSON.stringify(manifest)));}

describe('artifact v2 independent lineage and audit roundtrip',()=>{
 it('derives exact field incidence, separates unused reads and does not invent semantic merges',()=>{
  const result=fixture(),links=sourceRecordLinks(result);expect(links).toHaveLength(2);expect(links[0]!.field_ids).toEqual(['code','name']);expect(new Set(links.map(l=>l.relation_kind))).toEqual(new Set(['SOURCE_TO_RECORD']));
  expect(coverageUsage(result).map(c=>c.usage)).toEqual(['USED','USED','NO_FIELD_EVIDENCE']);const sections=validationSections(result);
  expect(sections.schema_fitness.status).toBe('NOT_INDEPENDENTLY_ASSESSED');expect(sections.information_coverage.status).toBe('MECHANICAL_LINKAGE_ONLY');expect(sections.evidence_validation.semantic_truth).toBe('NOT_CERTIFIED');
 });
 it('fails closed on excessive link fanout instead of truncating provenance',()=>{
  const result=fixture();result.records[0]!.fields[0]!.evidence_ids=Array.from({length:MAX_FIELD_EVIDENCE_LINKS+1},()=>result.evidence[0]!.evidence_id);
  expect(()=>sourceRecordLinks(result)).toThrow(/预算/);
 });
 it('produces exactly nine files, an empty target template, stable state/source rows and six scoped sections',async()=>{
  const {store,session,result,expected}=await setup();expect(expected.map(x=>x.name)).toEqual([...RESULT_FILES]);await validatePackage(store,session,result);
  const standard=new ExcelJS.Workbook();await standard.xlsx.load(await store.read('sessions/'+session+'/candidate/standard.xlsx') as never);
  expect(standard.worksheets[0]!.name).toBe('空白表');expect(standard.worksheets[0]!.rowCount).toBe(1);expect(standard.worksheets[0]!.getRow(1).getCell(2).value).toBe("'=名称");
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await store.read('sessions/'+session+'/candidate/result.xlsx') as never);
  expect(workbook.getWorksheet('通过验收')!.getRow(2).values).toEqual([undefined,'001234',"'=SUM(1,1)"]);
  expect(workbook.getWorksheet('_states')!.rowCount).toBe(5);expect(workbook.getWorksheet('_sources')!.rowCount).toBe(4);expect(workbook.getWorksheet('_excluded')!.rowCount).toBe(1);
  expect(workbook.getWorksheet('_states')!.getRow(2).getCell(1).value).toBe(result.records[0]!.record_id);
  const report=JSON.parse((await store.read('sessions/'+session+'/candidate/validation.json')).toString('utf8'));expect(Object.keys(report.sections)).toHaveLength(6);
  const provenance=(await store.read('sessions/'+session+'/candidate/provenance.jsonl')).toString('utf8').trim().split('\n').map(line=>JSON.parse(line));
  expect(provenance).toHaveLength(3);expect(provenance[0].field_links[0]).toMatchObject({record_id:result.records[0]!.record_id,field_id:'code'});
 });
 it('round-trips measured fractional geometry without relaxing monetary canonicalization',async()=>{
  const {store,session,result}=await setup(true);await expect(validatePackage(store,session,result)).resolves.toBeUndefined();
  const key='sessions/'+session+'/candidate/provenance.jsonl';const entries=(await store.read(key)).toString('utf8').trim().split('\n').map(line=>JSON.parse(line));entries[0].locator.bbox[0]=0.15;
  await rewrite(store,session,'provenance.jsonl',Buffer.from(entries.map(x=>JSON.stringify(x)).join('\n')+'\n'));await expect(validatePackage(store,session,result)).rejects.toMatchObject({code:'ARTIFACT_PROVENANCE_MISMATCH'});
 });
 it('rejects forged audit identity even after the attacker recomputes the outer file hash',async()=>{
  const {store,session,result}=await setup(),workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await store.read('sessions/'+session+'/candidate/result.xlsx') as never);workbook.getWorksheet('_states')!.getRow(2).getCell(1).value=newId();
  await rewrite(store,session,'result.xlsx',Buffer.from(await workbook.xlsx.writeBuffer()));await expect(validatePackage(store,session,result)).rejects.toMatchObject({code:'ARTIFACT_AUDIT_VALUE_MISMATCH'});
 });
 it('rejects forged field provenance and falsely certified semantic fitness despite recomputed hashes',async()=>{
  const {store,session,result}=await setup();const key='sessions/'+session+'/candidate/provenance.jsonl';const entries=(await store.read(key)).toString('utf8').trim().split('\n').map(line=>JSON.parse(line));entries[0].field_links[0].field_id='another';
  await rewrite(store,session,'provenance.jsonl',Buffer.from(entries.map(x=>JSON.stringify(x)).join('\n')+'\n'));await expect(validatePackage(store,session,result)).rejects.toMatchObject({code:'ARTIFACT_PROVENANCE_MISMATCH'});
 });
 it('rejects false independent semantic certification after a valid package is written',async()=>{
  const {store,session,result}=await setup(),report=JSON.parse((await store.read('sessions/'+session+'/candidate/validation.json')).toString('utf8'));report.sections.schema_fitness.status='PASSED';
  await rewrite(store,session,'validation.json',Buffer.from(JSON.stringify(report)));await expect(validatePackage(store,session,result)).rejects.toMatchObject({code:'ARTIFACT_VALIDATION_MISMATCH'});
 });
 it('rejects a nonempty target template even if its schema protocol and outer hashes are intact',async()=>{
  const {store,session,result}=await setup(),workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await store.read('sessions/'+session+'/candidate/standard.xlsx') as never);workbook.getWorksheet('空白表')!.addRow(['真实值不应带入模板']);
  await rewrite(store,session,'standard.xlsx',Buffer.from(await workbook.xlsx.writeBuffer()));await expect(validatePackage(store,session,result)).rejects.toMatchObject({code:'SCHEMA_EMPTY_TEMPLATE_INVALID'});
 });
 it('keeps reading earlier v1 package layout without requiring new audit sheets',async()=>{
  const {store,session,result}=await setup(),key='sessions/'+session+'/candidate/manifest.json';const manifest=JSON.parse((await store.read(key)).toString('utf8'));manifest.format_version='P07-ARTIFACT-1';await store.removeObject(key);await store.write(key,Buffer.from(JSON.stringify(manifest)));
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await store.read('sessions/'+session+'/candidate/result.xlsx') as never);for(const name of ['_states','_issues','_sources','_excluded'])workbook.removeWorksheet(name);
  await rewrite(store,session,'result.xlsx',Buffer.from(await workbook.xlsx.writeBuffer()));await expect(validatePackage(store,session,result)).rejects.toMatchObject({code:'ARTIFACT_FORMAT_UNSUPPORTED'});
  await expect(validatePackage(store,session,result,'P07-ARTIFACT-1')).resolves.toBeUndefined();
 });
});
