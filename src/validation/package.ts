import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { contentHash,sha256 } from '../shared/crypto.js';
import { invariant } from '../shared/errors.js';
import { csvCell,safeSpreadsheetText } from './schema.js';
import type { ValidatedResult } from './result.js';
import { RESULT_FILES,type LocalStore } from '../storage/local-store.js';
import { sourceRecordLinks,validationSections } from './lineage.js';

// P07-CJ1 deliberately rejects fractional money. Coordinates are a typed
// geometric projection only, never a relaxation of the monetary serializer.
function provenanceHash(row:Record<string,unknown>):string {
 const locator=row.locator as Record<string,unknown>|null;
 invariant(locator&&typeof locator==='object'&&!Array.isArray(locator),'ARTIFACT_PROVENANCE_MISMATCH','来源定位不是对象。',422);
 const bbox=locator.bbox;
 if(bbox!=null)invariant(Array.isArray(bbox)&&bbox.length===4&&bbox.every(n=>typeof n==='number'&&Number.isFinite(n)),'ARTIFACT_PROVENANCE_MISMATCH','来源坐标类型错误。',422);
 return contentHash({...row,locator:{...locator,...(Array.isArray(bbox)?{bbox:bbox.map(String)}:{})}});
}

/** Independent content checks after writing; never accept mere file existence or a model-authored validation.json. */
export async function validatePackage(store:LocalStore,sessionId:string,result:ValidatedResult,expectedFormat:'P07-ARTIFACT-1'|'P07-ARTIFACT-2'='P07-ARTIFACT-2'):Promise<void>{
 const files=new Map<string,Buffer>();for(const name of RESULT_FILES)files.set(name,await store.read(`sessions/${sessionId}/candidate/${name}`));
 const manifest=JSON.parse(files.get('manifest.json')!.toString('utf8'));
 invariant(manifest.format_version===expectedFormat,'ARTIFACT_FORMAT_UNSUPPORTED','结果包版本与本次可信发布合同不符，不能降级验收。',422);
 const v2=manifest.format_version==='P07-ARTIFACT-2';
 invariant(manifest.files.length===8&&new Set(manifest.files.map((f:{name:string})=>f.name)).size===8,'ARTIFACT_SET_INCOMPLETE','结果清单有重复或缺少文件。',422);
 for(const entry of manifest.files){const data=files.get(entry.name);invariant(data&&entry.name!=='manifest.json'&&data.length===entry.bytes&&sha256(data)===entry.sha256,
  'ARTIFACT_HASH_MISMATCH','实际结果文件与清单摘要不一致。',422);}
 invariant(contentHash(JSON.parse(files.get('standard.json')!.toString('utf8')))===contentHash(result.schema),'ARTIFACT_CONTENT_MISMATCH','规范导出与绑定内容不同。',422);
 const standard=new ExcelJS.Workbook();await standard.xlsx.load(files.get('standard.xlsx')! as never);
 const protocol=standard.getWorksheet('__P07_SCHEMA__');invariant(protocol&&protocol.rowCount>=2,'SCHEMA_ROUNDTRIP_FAILED','Excel 规范缺少完整协议。',422);
 const chunks:string[]=[];let schemaHash='';for(let row=2;row<=protocol.rowCount;row++){
  const r=protocol.getRow(row);invariant(r.getCell(1).value==='P07-SCHEMA-XLSX-1'&&r.getCell(3).value===row-2,'SCHEMA_ROUNDTRIP_FAILED','Excel 规范协议分块顺序错误。',422);
  const digest=String(r.getCell(2).value);if(schemaHash)invariant(schemaHash===digest,'SCHEMA_ROUNDTRIP_FAILED','Excel 规范分块摘要不同。',422);schemaHash=digest;chunks.push(String(r.getCell(4).value));
 }
 const decoded=Buffer.from(chunks.join(''),'base64');invariant(sha256(decoded)===schemaHash&&contentHash(JSON.parse(decoded.toString('utf8')))===contentHash(result.schema),'SCHEMA_ROUNDTRIP_FAILED','Excel 规范没有完整保留字段和规则。',422);
 const json=JSON.parse(files.get('result.json')!.toString('utf8'));
 invariant(contentHash(json.schema)===contentHash(result.schema)&&contentHash(json.records)===contentHash(result.records)&&contentHash(json.issues)===contentHash(result.issues)
  &&contentHash(json.counts)===contentHash(result.counts),'ARTIFACT_CONTENT_MISMATCH','结构化导出内容不符。',422);
 if(result.valueRuleChecks)invariant(contentHash(json.value_rule_checks)===contentHash(result.valueRuleChecks),'ARTIFACT_VALUE_RULE_MISMATCH','计算规则验收账本与Host记录不符。',422);
 const fields=[...result.schema.fields].sort((a,b)=>a.order-b.order);
 if(v2){const blank=standard.getWorksheet('空白表');
  invariant(blank&&blank.rowCount===1&&blank.columnCount===fields.length,'SCHEMA_EMPTY_TEMPLATE_INVALID','规范表必须包含可直接填入的空白主表。',422);
  for(const [index,field]of fields.entries())invariant(blank.getRow(1).getCell(index+1).value===safeSpreadsheetText(field.label),'ARTIFACT_COLUMN_MISMATCH','空白规范表列序不符。',422);
 }
 const expectedRows=(disposition:string)=>result.records.filter(r=>r.disposition===disposition).map(r=>fields.map(f=>r.fields.find(v=>v.field_id===f.field_id)!.typed_value));
 const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(files.get('result.xlsx')! as never);
 for(const [name,disposition] of [['通过验收','ACCEPTED'],['待确认','NEEDS_REVIEW'],['已排除','EXCLUDED']]){
  const page=workbook.getWorksheet(name!);const rows=expectedRows(disposition!);
  invariant(page&&page.rowCount===rows.length+1,'ARTIFACT_ROW_COUNT_MISMATCH','Excel 记录数量与验收结果不同。',422);
  for(const [index,field] of fields.entries())invariant(page.getRow(1).getCell(index+1).value===safeSpreadsheetText(field.label),'ARTIFACT_COLUMN_MISMATCH','Excel 列序与规范不同。',422);
  for(const [index,row] of rows.entries())for(const [column,value] of row.entries()){
   const expected=typeof value==='string'?safeSpreadsheetText(value):value;
   invariant(page.getRow(index+2).getCell(column+1).value===expected,'ARTIFACT_VALUE_MISMATCH','Excel 单元格类型或值发生变化。',422);
  }
 }
 const csv=files.get('accepted.csv')!.toString('utf8');invariant(csv.startsWith('\uFEFF'),'ARTIFACT_ENCODING_MISMATCH','CSV 缺少约定编码标记。',422);
 // ExcelJS uses its CSV reader, separate from our quoting writer. Force text values to preserve identifiers.
 const csvBook=new ExcelJS.Workbook();const csvPage=await csvBook.csv.read(Readable.from([Buffer.from(csv.slice(1))]),
  {parserOptions:{delimiter:result.schema.export_policy.csv_separator},map:(value:string)=>value} as never);
 const accepted=expectedRows('ACCEPTED');
 invariant(csvPage.rowCount===accepted.length+1,'ARTIFACT_ROW_COUNT_MISMATCH','CSV 记录数量与验收结果不同。',422);
 for(const [index,row] of accepted.entries())for(const [column,value] of row.entries()){
  const expected=value===null?'':typeof value==='string'?safeSpreadsheetText(value):String(value);
  invariant((csvPage.getRow(index+2).getCell(column+1).value??'')===expected,'ARTIFACT_VALUE_MISMATCH','CSV 单元格与验收结果不同。',422);
 }
 const issues=new ExcelJS.Workbook();await issues.xlsx.load(files.get('issues.xlsx')! as never);
 invariant(issues.getWorksheet('问题清单')?.rowCount===result.issues.length+1,'ARTIFACT_ROW_COUNT_MISMATCH','问题表行数不符。',422);
 const provenance=files.get('provenance.jsonl')!.toString('utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line));
 invariant(provenance.length===result.evidence.length&&provenance.every(p=>p.original_available===false&&result.evidence.some(e=>e.evidence_id===p.evidence_id&&e.excerpt===p.excerpt)),
  'ARTIFACT_PROVENANCE_MISMATCH','来源摘录导出内容不符。',422);
 if(v2){
  const assertSheet=(name:string,headers:string[],rows:(string|number|boolean|null)[][])=>{
   const page=workbook.getWorksheet(name);invariant(page&&page.rowCount===rows.length+1&&page.columnCount===headers.length,'ARTIFACT_AUDIT_SHEET_MISMATCH','结果审计附表缺失或行列数不符。',422);
   const expected=[headers,...rows];for(const [i,row]of expected.entries())for(const [j,value]of row.entries()){
    const safe=typeof value==='string'?safeSpreadsheetText(value):value;
    invariant((page.getRow(i+1).getCell(j+1).value??null)===(safe??null),'ARTIFACT_AUDIT_VALUE_MISMATCH','结果审计附表与可信记录不一致。',422);
   }
  };
  const positions=new Map<string,number>();for(const disposition of ['ACCEPTED','NEEDS_REVIEW','EXCLUDED'])result.records.filter(r=>r.disposition===disposition).forEach((r,i)=>positions.set(r.record_id,i+2));
  assertSheet('_states',['记录ID','原顺序','去向','工作表','Excel行号','字段ID','字段状态'],result.records.flatMap(r=>r.fields.map(f=>[r.record_id,r.ordinal,r.disposition,
   r.disposition==='ACCEPTED'?'通过验收':r.disposition==='NEEDS_REVIEW'?'待确认':'已排除',positions.get(r.record_id)!,f.field_id,f.status])));
  assertSheet('_issues',['问题ID','记录ID','字段ID','严重级','问题码','说明','状态'],result.issues.map(i=>[i.issue_id,i.record_id,i.field_id,i.severity,i.code,i.message,i.status]));
  const evidenceMap=new Map(result.evidence.map(e=>[e.evidence_id,e])),unitMap=new Map(result.units.map(u=>[u.unit_id,u]));
  assertSheet('_sources',['记录ID','字段ID','证据ID','来源ID','单元ID','定位JSON','摘录','转换JSON'],result.records.flatMap(r=>r.fields.flatMap(f=>f.evidence_ids.map(id=>{
   const e=evidenceMap.get(id)!,u=unitMap.get(e.unit_id)!;return [r.record_id,f.field_id,id,u.source_id,u.unit_id,JSON.stringify(e.locator),e.excerpt,JSON.stringify(f.transform_chain)];}))));
  assertSheet('_excluded',['记录ID','原顺序','排除原因'],result.records.filter(r=>r.disposition==='EXCLUDED').map(r=>[r.record_id,r.ordinal,r.exclusion_reason]));
  const pmap=new Map(provenance.map(p=>[p.evidence_id,p]));invariant(pmap.size===result.evidence.length,'ARTIFACT_PROVENANCE_MISMATCH','来源条目缺失或重复。',422);
  const allLinks=sourceRecordLinks(result),linksByEvidence=new Map<string,typeof allLinks>();
  for(const link of allLinks)for(const id of link.evidence_ids){const list=linksByEvidence.get(id)??[];list.push(link);linksByEvidence.set(id,list);}
  const fieldLinks=new Map<string,unknown[]>();for(const r of result.records)for(const f of r.fields)for(const id of f.evidence_ids){const list=fieldLinks.get(id)??[];list.push({record_id:r.record_id,field_id:f.field_id,status:f.status,transform_chain:f.transform_chain});fieldLinks.set(id,list);}
  for(const e of result.evidence){const p=pmap.get(e.evidence_id),u=unitMap.get(e.unit_id)!;
   invariant(p&&provenanceHash(p)===provenanceHash({...e,source_id:u.source_id,source_unit_sha256:u.sha256,original_available:false,
    field_links:fieldLinks.get(e.evidence_id)??[],source_record_links:(linksByEvidence.get(e.evidence_id)??[]).map(l=>({record_id:l.record_id,source_unit_id:l.source_unit_id,source_id:l.source_id,relation_kind:l.relation_kind}))}),
   'ARTIFACT_PROVENANCE_MISMATCH','来源定位、字段关系或转换账本不符。',422);
  }
 }
 const validation=JSON.parse(files.get('validation.json')!.toString('utf8'));
 if(v2)invariant(contentHash(validation.sections)===contentHash(validationSections(result)),'ARTIFACT_VALIDATION_MISMATCH','分维度验收报告与Host记录不符。',422);
 invariant(validation.result_sha256===result.contentHash&&validation.quality===result.quality&&contentHash(validation.counts)===contentHash(result.counts),
  'ARTIFACT_VALIDATION_MISMATCH','验收摘要与本次 Host 校验不符。',422);
}
