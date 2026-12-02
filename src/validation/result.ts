import { z } from 'zod';
import { newId,contentHash } from '../shared/crypto.js';
import type { Contracts,Schema } from '../shared/contracts.js';
import {compileValueRules,verifyValueRules,valueWork,type ValueRuleCheck} from './value-rules.js';
import {compileTextFormat,formatWork} from './text-format.js';
import { AppError,invariant } from '../shared/errors.js';
import { allowsConditionalMissing,compileRule,validateSchema,validateValue,type Scalar } from './schema.js';
import { validateEvidenceLocator } from './provenance.js';
import { verifiedExtraction,verifiedNormalization } from './normalization.js';

export interface SourceUnit {unit_id:string;source_id:string;ordinal:number;kind:Schema['Locator']['kind'];locator:Schema['Locator'];
  sha256:string;text:string;readability:'READABLE'|'PARTIAL'|'UNREADABLE';confidence:number|null;limitations:string[];}
export const evidenceSchema=z.object({evidence_id:z.uuid(),unit_id:z.uuid(),excerpt:z.string().min(1).max(2000),locator:z.record(z.string(),z.unknown())}).strict();
export const candidateSchema=z.object({protocol:z.literal('P07-CANDIDATE-1'),schema_sha256:z.string().regex(/^[0-9a-f]{64}$/),
 records:z.array(z.unknown()).max(1000),issues:z.array(z.unknown()).max(10_000),evidence:z.array(evidenceSchema).max(50_000),
 coverage:z.array(z.object({unit_id:z.uuid(),disposition:z.enum(['READ','UNREADABLE','USER_EXCLUDED']),reason:z.string().max(1000).nullable()}).strict()).max(50),
 limitations:z.array(z.string().max(1000)).max(100)}).strict();
export interface Evidence {evidence_id:string;unit_id:string;excerpt:string;locator:Schema['Locator'];}
export interface ValidatedResult {schema:Schema['SchemaDefinition'];records:Schema['Record'][];issues:Schema['Issue'][];evidence:Evidence[];
  units:SourceUnit[];counts:Schema['Counts'];coverage:Schema['Coverage'];coverageEntries:{unit_id:string;disposition:'READ'|'UNREADABLE'|'USER_EXCLUDED';reason:string|null}[];
  quality:'PASSED'|'NEEDS_REVIEW';limitations:string[];contentHash:string;valueRuleChecks?:ValueRuleCheck[];}

/** Runs in the trusted Host. Never trust agent-supplied validation.json, dispositions, counts or hashes. */
export function validateResult(contracts:Contracts,schema:Schema['SchemaDefinition'],units:SourceUnit[],input:unknown,
  userValues:ReadonlyMap<string,Scalar>=new Map(),estimatedRecords:number|null=null):ValidatedResult {
  contracts.validate('SchemaDefinition',schema);validateSchema(schema);
  const candidate=candidateSchema.parse(input);
  invariant(candidate.schema_sha256===contentHash(schema),'BINDING_HASH_MISMATCH','候选结果使用了未确认的规范。',422);
  const unitMap=new Map(units.map(unit=>[unit.unit_id,unit]));
  invariant(units.length>0&&units.length<=50&&unitMap.size===units.length,'SOURCE_MEASUREMENT_INVALID','可信资料范围计量无效。',422);
  invariant(candidate.coverage.length===units.length&&new Set(candidate.coverage.map(c=>c.unit_id)).size===units.length
    &&candidate.coverage.every(c=>unitMap.has(c.unit_id)),'COVERAGE_INCOMPLETE','候选结果没有覆盖完整已确认资料范围。',422);
  for(const entry of candidate.coverage){const unit=unitMap.get(entry.unit_id)!;
    invariant(entry.disposition!=='USER_EXCLUDED','UNCONFIRMED_EXCLUSION','Agent 不得自行排除已确认资料范围。',422);
    invariant(entry.disposition!=='READ'||unit.readability!=='UNREADABLE','UNREADABLE_COVERAGE','不可读资料不得标记为已读取。',422);
    invariant(entry.disposition==='READ'||!!entry.reason,'UNREADABLE_REASON_REQUIRED','不可读范围必须给出原因。',422);}
  const evidence:Evidence[]=candidate.evidence.map(raw=>{
    const unit=unitMap.get(raw.unit_id);invariant(unit,'EVIDENCE_SOURCE_MISSING','证据未关联本次资料。',422);
    const locator=contracts.validate<Schema['Locator']>('Locator',raw.locator);
    validateEvidenceLocator(unit,locator,raw.excerpt);
    return {...raw,locator};
  });
  const evidenceMap=new Map(evidence.map(e=>[e.evidence_id,e]));
  invariant(evidenceMap.size===evidence.length,'DUPLICATE_EVIDENCE','证据标识重复。',422);
  const records=candidate.records.map(r=>structuredClone(contracts.validate<Schema['Record']>('Record',r)));
  const issues=candidate.issues.map(i=>structuredClone(contracts.validate<Schema['Issue']>('Issue',i)));
  const recordMap=new Map(records.map(r=>[r.record_id,r]));
  invariant(recordMap.size===records.length&&new Set(records.map(r=>r.ordinal)).size===records.length,'DUPLICATE_RECORD','记录标识或顺序重复。',422);
  const issueIds=new Set<string>();
  for(const issue of issues){
    invariant(!issueIds.has(issue.issue_id)&&(!issue.record_id||recordMap.has(issue.record_id)),'ISSUE_REFERENCE_INVALID','问题引用无效或重复。',422);issueIds.add(issue.issue_id);
    invariant(issue.status==='OPEN','UNAUTHORIZED_ISSUE_RESOLUTION','只有用户确认的决定才能解决问题。',422);
    invariant(issue.evidence_ids.every(id=>evidenceMap.has(id)),'EVIDENCE_SOURCE_MISSING','问题引用了不存在的证据。',422);
  }
  const addIssue=(record:Schema['Record'],fieldId:string|null,code:string,message:string)=>{
    const existing=issues.find(i=>i.record_id===record.record_id&&i.field_id===fieldId&&i.code===code);
    if(existing){
      // A candidate cannot downgrade a mechanically established Host failure by pre-seeding a warning with this code.
      existing.severity='BLOCKER';existing.status='OPEN';existing.message=message;existing.allowed_decisions=fieldId===null?[]:['USER_VALUE','KEEP_UNRESOLVED'];return;
    }
    const issue:Schema['Issue']={issue_id:newId(),record_id:record.record_id,field_id:fieldId,code,severity:'BLOCKER',message,
      allowed_decisions:fieldId===null?[]:['USER_VALUE','KEEP_UNRESOLVED'],evidence_ids:[],status:'OPEN'};
    issues.push(issue);issueIds.add(issue.issue_id);
  };
  const fieldMap=new Map(schema.fields.map(f=>[f.field_id,f]));const rules=schema.rules.map(r=>compileRule(r,schema.fields));
  const formats=new Map(schema.fields.filter(f=>f.text_format).map(f=>[f.field_id,compileTextFormat(f.text_format!)])),work=formatWork();
  const computations=compileValueRules(schema),calculationWork=valueWork(),valueRuleChecks:ValueRuleCheck[]=[];
  for(const record of records){
    invariant(record.fields.length===schema.fields.length&&new Set(record.fields.map(f=>f.field_id)).size===record.fields.length
      &&record.fields.every(f=>fieldMap.has(f.field_id)),'RECORD_SCHEMA_MISMATCH','记录字段与已确认规范不一致。',422);
    // Candidate declarations are not user authorization. Until an explicit
    // versioned exclusion decision is wired, retain the row for review.
    if(record.disposition==='EXCLUDED'){
      invariant(!!record.exclusion_reason,'EXCLUSION_REASON_REQUIRED','排除记录必须注明理由。',422);
      record.disposition='NEEDS_REVIEW';
      addIssue(record,null,'EXCLUSION_UNCONFIRMED','候选排除尚未绑定用户明确批准的范围，记录已保留待核。');
    }
    const recordValues=new Map(record.fields.map(f=>[f.field_id,f.typed_value]));
    for(const value of record.fields){
      const field=fieldMap.get(value.field_id)!;
      invariant(value.unit===field.unit,'VALUE_UNIT_MISMATCH','字段值单位与已确认规范不同。',422);
      invariant(value.evidence_ids.every(id=>evidenceMap.has(id)),'EVIDENCE_SOURCE_MISSING','字段引用了不存在的证据。',422);
      const missingAllowed=allowsConditionalMissing(schema,field,recordValues);
      try{validateValue(field,value.typed_value,missingAllowed,formats.get(field.field_id),work);}catch(error){
        if(error instanceof AppError&&error.code==='TEXT_FORMAT_WORK_EXCEEDED')throw error;
        addIssue(record,field.field_id,error instanceof AppError&&error.code==='TEXT_FORMAT_MISMATCH'?'TEXT_FORMAT_MISMATCH':'INVALID_FIELD_VALUE','值缺失、类型、格式或精度不符合规范；原值保留待确认。');
      }
      if(['CONFLICT','UNREADABLE'].includes(value.status)||value.status==='MISSING'&&!missingAllowed)
        addIssue(record,field.field_id,value.status,'该字段需要确认后才能通过验收。');
      if(value.status==='MISSING'&&value.typed_value!==null)
        addIssue(record,field.field_id,'FIELD_STATUS_MISMATCH','缺失状态不能携带未确认的非空值。');
      if(value.status==='EXTRACTED'&&value.transform_chain.length)addIssue(record,field.field_id,'TRANSFORM_NOT_DECLARED','原文提取不能携带未经核验的转换链。');
      if(['DERIVED','DEFAULTED'].includes(value.status)&&!field.value_rule)addIssue(record,field.field_id,'UNVERIFIED_DERIVATION','推导或默认没有绑定已确认规则。');
      if(value.evidence_ids.some(id=>{const u=unitMap.get(evidenceMap.get(id)!.unit_id)!;return u.readability!=='READABLE'||(u.confidence??1)<0.8;}))addIssue(record,field.field_id,'LOW_CONFIDENCE_SOURCE','当前值或缺失声明的来源不完整或识别置信度不足。');
      if(value.typed_value!==null){
        if(value.status==='USER_PROVIDED'){
          invariant(userValues.has(record.record_id+':'+field.field_id)&&userValues.get(record.record_id+':'+field.field_id)===value.typed_value,
            'USER_VALUE_UNVERIFIED','字段未关联服务端确认的用户输入。',422);
        }else if(value.status==='DERIVED'||value.status==='DEFAULTED'){
          // Approved calculation declarations are checked after all base fields and record predicates.
        }else if(!value.evidence_ids.length)addIssue(record,field.field_id,'EVIDENCE_REQUIRED','此值缺少可追溯的来源证据。');
        else{
          if(value.raw_text!==null&&!value.evidence_ids.some(id=>evidenceMap.get(id)!.excerpt.includes(value.raw_text!)))
            addIssue(record,field.field_id,'RAW_VALUE_NOT_IN_EVIDENCE','原始值没有出现在引用证据中。');
          if(value.status==='EXTRACTED'&&!verifiedExtraction(field,value))
            addIssue(record,field.field_id,'TRANSFORM_NOT_DECLARED','字段值不能从原始摘录直接且无损地取得。');
          if(value.status==='NORMALIZED'&&!verifiedNormalization(field,value))
            addIssue(record,field.field_id,'UNVERIFIED_TRANSFORM','规范化规则版本、输入依赖或独立重算结果不符。');
          if(value.evidence_ids.some(id=>(unitMap.get(evidenceMap.get(id)!.unit_id)!.confidence??1)<0.8))
            addIssue(record,field.field_id,'LOW_CONFIDENCE_SOURCE','该值来自识别置信度不足的资料，需要人工核对。');
        }
      }
    }
    const values=new Map(record.fields.map(f=>[f.field_id,f.typed_value]));
    for(const [index,rule] of rules.entries()){try{if(!rule(values))addIssue(record,null,'RULE_FAILED_'+index,'记录不符合已确认的跨字段规则。');}
      catch{addIssue(record,null,'RULE_EVALUATION_'+index,'规则无法确定计算，需要人工确认。');}}
    valueRuleChecks.push(...verifyValueRules(record,computations,issues,userValues,
      units.every(u=>u.readability==='READABLE'&&(u.confidence??1)>=0.8)&&candidate.coverage.every(c=>c.disposition==='READ'),
      (ids,exactExcerpt)=>ids.every(id=>{const e=evidenceMap.get(id),u=e?unitMap.get(e.unit_id):null;return !!u&&u.readability==='READABLE'&&(u.confidence??1)>=0.8;})
        &&(exactExcerpt===undefined||ids.some(id=>evidenceMap.get(id)!.excerpt===exactExcerpt)),
      calculationWork,(field,code,message)=>{addIssue(record,field,code,message);const issue=issues.find(i=>i.record_id===record.record_id&&i.field_id===field&&i.code===code);if(issue)issue.allowed_decisions=['KEEP_UNRESOLVED'];}));
  }
  if(schema.identity_keys.length){
    const seen=new Map<string,Schema['Record']>();
    for(const record of records.filter(r=>r.disposition!=='EXCLUDED')){
      const values=new Map(record.fields.map(f=>[f.field_id,f.typed_value]));if(schema.identity_keys.some(k=>values.get(k)===null))continue;
      const key=contentHash(schema.identity_keys.map(k=>values.get(k)));const prior=seen.get(key);
      if(prior){addIssue(prior,null,'DUPLICATE_IDENTITY','存在相同主键的候选记录。');addIssue(record,null,'DUPLICATE_IDENTITY','存在相同主键的候选记录。');}else seen.set(key,record);
    }
  }
  if(estimatedRecords!==null&&records.length!==estimatedRecords)issues.push({issue_id:newId(),record_id:null,field_id:null,code:'RECORD_COUNT_CHANGED',severity:'BLOCKER',
   message:`当前候选记录 ${records.length} 条，与确认方案预计的 ${estimatedRecords} 条不一致，请核对是否存在遗漏、拆分或合并。`,allowed_decisions:[],evidence_ids:[],status:'OPEN'});
  for(const record of records){record.issue_ids=issues.filter(i=>i.record_id===record.record_id).map(i=>i.issue_id);
    if(record.disposition!=='EXCLUDED')record.disposition=issues.some(i=>(i.record_id===record.record_id||i.record_id===null)&&i.severity==='BLOCKER')?'NEEDS_REVIEW':'ACCEPTED';}
  const counts:Schema['Counts']={total_candidates:records.length,accepted:records.filter(r=>r.disposition==='ACCEPTED').length,
    needs_review:records.filter(r=>r.disposition==='NEEDS_REVIEW').length,excluded:records.filter(r=>r.disposition==='EXCLUDED').length,issue_count:issues.length};
  const coverage:Schema['Coverage']={confirmed_units:units.length,read_units:candidate.coverage.filter(c=>c.disposition==='READ').length,
    unreadable_units:candidate.coverage.filter(c=>c.disposition==='UNREADABLE').length,excluded_units:0,
    scope_sha256:contentHash(units.map(u=>({id:u.unit_id,sha256:u.sha256}))),limitations:candidate.coverage.filter(c=>c.disposition!=='READ').map(c=>c.reason!)};
  const quality=counts.needs_review>0||coverage.unreadable_units>0||issues.some(i=>i.severity==='BLOCKER')?'NEEDS_REVIEW':'PASSED';
  return {schema,records,issues,evidence,units,counts,coverage,coverageEntries:candidate.coverage,quality,limitations:candidate.limitations,...(computations.length?{valueRuleChecks}:{}),
    // P07-CJ1 numbers are exact integers. Coordinates are a geometric decimal
    // projection for hashing only; the public locator keeps its numeric format.
    contentHash:contentHash({schema,records,issues,...(computations.length?{valueRuleChecks}:{}),evidence:evidence.map(e=>({...e,locator:{...e.locator,
      ...(e.locator.bbox?{bbox:e.locator.bbox.map(n=>String(n))}:{})}})),coverage})};
}
