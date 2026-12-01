import {isDeepStrictEqual} from 'node:util';
import {z} from 'zod';
import type {Contracts,Schema} from '../shared/contracts.js';
import {contentHash,sha256} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import {candidateSchema,validateResult,type SourceUnit,type ValidatedResult} from './result.js';
import type {Scalar} from './schema.js';

export const REPAIR_CODES=['EVIDENCE_REQUIRED','RAW_VALUE_NOT_IN_EVIDENCE','TRANSFORM_NOT_DECLARED','UNVERIFIED_TRANSFORM'] as const;
const repairCode=z.enum(REPAIR_CODES),hash=z.string().regex(/^[a-f0-9]{64}$/);
export const repairFeedbackSchema=z.object({protocol:z.literal('P07-REPAIR-FEEDBACK-1'),attempt:z.literal(1),max_attempts:z.literal(1),
 session_id:z.uuid(),run_id:z.uuid(),source_turn_id:z.uuid(),source_checkpoint_id:z.uuid(),
 binding_sha256:hash,contract_sha256:hash,runtime_sha256:hash,original_sha256:hash,
 targets:z.array(z.object({record_id:z.uuid(),field_id:z.string().min(1).max(200),codes:z.array(repairCode).min(1).max(4)}).strict()).min(1).max(100),
 policy:z.literal('PRESERVE_RECORDS_FACTS_SCOPE_AND_DECISIONS_FIX_METADATA_ONLY')}).strict();
export type RepairFeedback=z.infer<typeof repairFeedbackSchema>;
export type RepairIdentity=Pick<RepairFeedback,'session_id'|'run_id'|'source_turn_id'|'source_checkpoint_id'|'binding_sha256'|'contract_sha256'|'runtime_sha256'>;
export const candidateDigest=(input:unknown)=>sha256(JSON.stringify(input));

/** Full independent local validation uses original candidate IDs, never ephemeral publication IDs. */
export function inspectCandidate(contracts:Contracts,schema:Schema['SchemaDefinition'],units:SourceUnit[],input:unknown,approved:ReadonlyMap<string,Scalar>,estimated:number|null){
 return validateResult(contracts,schema,units,input,approved,estimated);
}
/** A narrow, explicit policy. Human/semantic blockers and invalid candidate contracts never enter auto repair. */
export function repairFeedback(contracts:Contracts,input:unknown,report:ValidatedResult,identity:RepairIdentity):RepairFeedback|null{
 if(report.quality==='PASSED'||report.issues.length===0||report.issues.length>400||report.coverage.unreadable_units>0||report.records.length===0)return null;
 const parsed=candidateSchema.parse(input);if(parsed.issues.length)return null;const records=parsed.records.map(r=>contracts.validate<Schema['Record']>('Record',r));
 if(report.issues.some(i=>!repairCode.safeParse(i.code).success||!i.record_id||!i.field_id))return null;
 const targets=new Map<string,RepairFeedback['targets'][number]>();
 for(const issue of report.issues){
  const record=records.find(r=>r.record_id===issue.record_id),field=record?.fields.find(f=>f.field_id===issue.field_id);
  if(!record||record.disposition==='EXCLUDED'||!field||!['EXTRACTED','NORMALIZED'].includes(field.status)||field.typed_value===null||!field.raw_text
   ||!report.units.some(u=>u.readability!=='UNREADABLE'&&u.text.includes(field.raw_text!)))return null;
  const key=record.record_id+':'+field.field_id,target=targets.get(key)??{record_id:record.record_id,field_id:field.field_id,codes:[]};
  const code=repairCode.parse(issue.code);if(!target.codes.includes(code))target.codes.push(code);targets.set(key,target);
 }
 if(targets.size===0||targets.size>100)return null;
 const feedback=repairFeedbackSchema.parse({...identity,protocol:'P07-REPAIR-FEEDBACK-1',attempt:1,max_attempts:1,original_sha256:candidateDigest(input),
  targets:[...targets.values()].sort((a,b)=>(a.record_id+':'+a.field_id).localeCompare(b.record_id+':'+b.field_id)),policy:'PRESERVE_RECORDS_FACTS_SCOPE_AND_DECISIONS_FIX_METADATA_ONLY'});
 if(Buffer.byteLength(JSON.stringify(feedback))>32_000)return null;return feedback;
}
function unchanged(condition:boolean){invariant(condition,'REPAIR_SCOPE_CHANGED','修复改变了原候选、来源、已确认值或未授权字段，禁止发布。',422);}
/** Repair has no authority to invent/delete facts, records, user decisions or prior unresolved issues. */
export function assertRepairConservation(contracts:Contracts,original:unknown,repaired:unknown,feedback:RepairFeedback){
 const fixed=repairFeedbackSchema.parse(feedback),before=candidateSchema.parse(original),after=candidateSchema.parse(repaired);
 unchanged(candidateDigest(original)===fixed.original_sha256&&before.schema_sha256===fixed.binding_sha256&&after.schema_sha256===before.schema_sha256);
 unchanged(isDeepStrictEqual(before.coverage,after.coverage)&&isDeepStrictEqual(before.limitations,after.limitations));
 const records=before.records.map(r=>contracts.validate<Schema['Record']>('Record',r)),next=after.records.map(r=>contracts.validate<Schema['Record']>('Record',r));
 unchanged(records.length===next.length&&new Set(next.map(r=>r.record_id)).size===next.length);
 const allowed=new Set(fixed.targets.map(t=>t.record_id+':'+t.field_id)),nextRecords=new Map(next.map(r=>[r.record_id,r]));
 for(const record of records){const other=nextRecords.get(record.record_id);unchanged(!!other);if(!other)continue;
  unchanged(isDeepStrictEqual({...record,fields:[]},{...other,fields:[]})&&record.fields.length===other.fields.length&&new Set(other.fields.map(f=>f.field_id)).size===other.fields.length);
  for(const field of record.fields){const target=other.fields.find(f=>f.field_id===field.field_id);unchanged(!!target);if(!target)continue;
   if(!allowed.has(record.record_id+':'+field.field_id)){unchanged(isDeepStrictEqual(field,target));continue;}
   unchanged(['EXTRACTED','NORMALIZED'].includes(field.status)&&['EXTRACTED','NORMALIZED'].includes(target.status));
   unchanged(isDeepStrictEqual({...field,status:null,evidence_ids:[],transform_chain:[]},{...target,status:null,evidence_ids:[],transform_chain:[]}));
  }
 }
 const nextIssues=new Map(after.issues.map(i=>[(i as Schema['Issue']).issue_id,i])),nextEvidence=new Map(after.evidence.map(e=>[e.evidence_id,e]));
 unchanged(nextIssues.size===after.issues.length&&nextEvidence.size===after.evidence.length);
 unchanged(before.issues.every(i=>isDeepStrictEqual(i,nextIssues.get((i as Schema['Issue']).issue_id))));
 unchanged(before.evidence.every(e=>isDeepStrictEqual(e,nextEvidence.get(e.evidence_id))));
 // Independent validator checks every added evidence, conversion, rule and confirmed decision again afterwards.
 unchanged(contentHash(before.coverage)===contentHash(after.coverage));
}
