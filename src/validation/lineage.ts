import type {ValidatedResult} from './result.js';
import {invariant} from '../shared/errors.js';
export const MAX_FIELD_EVIDENCE_LINKS=50_000;

export interface SourceRecordLink {record_id:string;source_unit_id:string;source_id:string;relation_kind:'SOURCE_TO_RECORD';field_ids:string[];evidence_ids:string[];}
/** Mechanical incidence only. Never infer semantic merges/splits from a shared source. */
export function sourceRecordLinks(result:ValidatedResult):SourceRecordLink[]{
 const evidence=new Map(result.evidence.map(e=>[e.evidence_id,e])),units=new Map(result.units.map(u=>[u.unit_id,u]));
 const links=new Map<string,SourceRecordLink>();let count=0;
 for(const record of result.records)for(const field of record.fields)for(const id of field.evidence_ids){
  invariant(++count<=MAX_FIELD_EVIDENCE_LINKS,'PROVENANCE_LINK_BUDGET_EXCEEDED','字段来源关系超过当前可验收预算，不能截断后交付。',422);
  const e=evidence.get(id),unit=e?units.get(e.unit_id):null;if(!e||!unit)throw new Error('Validated evidence linkage is incomplete.');
  const key=record.record_id+':'+unit.unit_id;let link=links.get(key);
  if(!link){link={record_id:record.record_id,source_unit_id:unit.unit_id,source_id:unit.source_id,relation_kind:'SOURCE_TO_RECORD',field_ids:[],evidence_ids:[]};links.set(key,link);}
  if(!link.field_ids.includes(field.field_id))link.field_ids.push(field.field_id);
  if(!link.evidence_ids.includes(id))link.evidence_ids.push(id);
 }
 return [...links.values()];
}

export function coverageUsage(result:ValidatedResult){
 const links=sourceRecordLinks(result);
 return result.coverageEntries.map(c=>({...c,usage:c.disposition==='UNREADABLE'?'UNREADABLE':links.some(l=>l.source_unit_id===c.unit_id)?'USED':'NO_FIELD_EVIDENCE',
  record_ids:links.filter(l=>l.source_unit_id===c.unit_id).map(l=>l.record_id)}));
}

export function validationSections(result:ValidatedResult){
 const unresolved=result.issues.filter(i=>i.status==='OPEN'&&i.severity==='BLOCKER');
 const ruleIssues=unresolved.filter(i=>/RULE_|INVALID_FIELD|MISSING|FIELD_STATUS|DUPLICATE_IDENTITY|TEXT_FORMAT_|VALUE_RULE_/.test(i.code));
 return {
  schema_fitness:{status:'NOT_INDEPENDENTLY_ASSESSED',basis:'USER_CONFIRMED_SCHEMA',limitations:['Schema validity does not establish semantic fitness or rare-field recall.']},
  information_coverage:{status:'MECHANICAL_LINKAGE_ONLY',source_record_links:sourceRecordLinks(result),limitations:['A read unit or linked excerpt does not prove every important fact was recalled or attached to the correct entity.']},
  rule_validation:{status:ruleIssues.length?'NEEDS_REVIEW':'PASSED_MECHANICAL',rules:result.schema.rules.length,blocking_issue_ids:ruleIssues.map(i=>i.issue_id)},
  evidence_validation:{status:result.issues.some(i=>i.status==='OPEN'&&/EVIDENCE|TRANSFORM|DERIVATION|SOURCE/.test(i.code))?'NEEDS_REVIEW':'PASSED_MECHANICAL',evidence_count:result.evidence.length,semantic_truth:'NOT_CERTIFIED',...(result.valueRuleChecks?{value_rule_checks:result.valueRuleChecks}: {})},
  source_coverage:{status:result.coverageEntries.every(c=>c.disposition==='READ')?'READ_SCOPE_COMPLETE':'NEEDS_REVIEW',units:coverageUsage(result)},
  candidate_dispositions:{...result.counts,complete:result.counts.total_candidates===result.records.length},
 };
}
