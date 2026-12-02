import {z} from 'zod';
import type {Transaction} from '../db/database.js';
import {one} from '../db/database.js';
import {get,type Actor} from './models.js';
import type {ResultService} from './result-service.js';
import type {Schema} from '../shared/contracts.js';
import {recordQueryRequest,RECORD_QUERY_PROTOCOL} from '../shared/record-query.js';
import {contentHash,opaquePayload,readOpaquePayload} from '../shared/crypto.js';
import {invariant,notFound} from '../shared/errors.js';
import {validateSchema} from '../validation/schema.js';
const cursorSchema=z.object({protocol:z.literal('P07-RECORD-CURSOR-1'),owner:z.uuid(),result:z.uuid(),scope:z.string().regex(/^[a-f0-9]{64}$/),after:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),matched:z.number().int().min(0).max(1000),expires:z.number().int().positive().max(Number.MAX_SAFE_INTEGER)}).strict();
type RecordRow={id:string;ordinal:number;disposition:Schema['Record']['disposition'];exclusion_reason:string|null};
type ValueRow=Omit<Schema['FieldValue'],'evidence_ids'>&{record_id:string;evidence_ids:string[]};
export const recordMatchPredicate="($2::text IS NULL OR r.disposition=$2) AND ($3::uuid IS NULL OR r.id=$3) AND ($4::text='' OR EXISTS(SELECT 1 FROM p07.field_values v WHERE v.owner_id=r.owner_id AND v.record_id=r.id AND ($5::text IS NULL OR v.field_id=$5) AND (strpos(coalesce(v.raw_text,''),$4)>0 OR strpos(coalesce(v.typed_value#>>'{}',''),$4)>0)))";
/** Read only. Literal query text is not saved in DB, cursor, audit or operation records. */
export async function queryResultRecords(service:ResultService,tx:Transaction,actor:Actor,id:string,input:unknown):Promise<Schema['RecordQueryResponse']>{
 const query=recordQueryRequest.parse(input),result=await service.result(tx,id,query.result_version);
 const task=await one<{deleted_at:Date|null}>(tx,'SELECT t.deleted_at FROM p07.tasks t JOIN p07.runs r ON r.task_id=t.id AND r.owner_id=t.owner_id WHERE r.id=$1 FOR SHARE OF t',[id]);if(!task||task.deleted_at)notFound();
 const account=await one<{status:string}>(tx,'SELECT status FROM p07.accounts WHERE id=$1 FOR SHARE',[actor.owner]);invariant(account?.status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能查询结果记录。',403);
 const publication=await one(tx,"SELECT id FROM p07.artifact_sets WHERE result_id=$1 AND status='READY' AND revoked_at IS NULL",[result.id]);invariant(publication,'RESULT_ACCESS_REVOKED','结果尚未发布或访问已撤销。',410);
 const binding=await get<{content:Schema['SchemaDefinition'];content_sha256:string}>(tx,'schema_bindings',result.binding_id);invariant(contentHash(binding.content)===binding.content_sha256,'RESULT_SCHEMA_HASH_MISMATCH','结果规范摘要不符，不能查询。',503);validateSchema(binding.content);
 const all=[...binding.content.fields].sort((a,b)=>a.order-b.order).map(f=>f.field_id),requested=query.fields??all;
 invariant(new Set(requested).size===requested.length&&requested.every(f=>all.includes(f))&&(!query.search_field_id||all.includes(query.search_field_id)),'FIELD_SELECTION_INVALID','所选或搜索字段不属于当前结果规范，不能重复或留空。',400);
 const selected=all.filter(f=>requested.includes(f)),scope=contentHash({protocol:RECORD_QUERY_PROTOCOL,run_id:id,result_id:result.id,result_version:result.version,binding_sha256:binding.content_sha256,text:query.text,disposition:query.disposition,selected_fields:selected,search_field_id:query.search_field_id,record_id:query.record_id});
 let after=-1,expires=Date.now()+900000,priorMatched:number|null=null;
 if(query.cursor){const c=cursorSchema.parse(readOpaquePayload(service.config.P07_TOKEN_SECRET,query.cursor));invariant(c.owner===actor.owner&&c.result===result.id&&c.scope===scope&&c.expires>Date.now(),'CURSOR_SCOPE_MISMATCH','查询范围或结果版本已变化，请从第一页重新查询。',409);after=c.after;expires=c.expires;priorMatched=c.matched;}
 const parameters=[result.id,query.disposition,query.record_id,query.text,query.search_field_id];
 const stats=(await one<{total:number;accepted:number;needs_review:number;excluded:number;matched:number;issue_count:number}>(tx,"SELECT count(*)::integer total,count(*) FILTER(WHERE r.disposition='ACCEPTED')::integer accepted,count(*) FILTER(WHERE r.disposition='NEEDS_REVIEW')::integer needs_review,count(*) FILTER(WHERE r.disposition='EXCLUDED')::integer excluded,count(*) FILTER(WHERE "+recordMatchPredicate+")::integer matched,(SELECT count(*)::integer FROM p07.issues WHERE result_id=$1) issue_count FROM p07.records r WHERE r.result_id=$1",parameters))!;
 invariant(stats.total===result.candidate_count&&stats.total<=1000&&stats.accepted+stats.needs_review+stats.excluded===stats.total,'RESULT_PROJECTION_INCOMPLETE','结果记录投影与已发布范围不符。',503);invariant(priorMatched===null||priorMatched===stats.matched,'CURSOR_SCOPE_MISMATCH','匹配范围已变化，请重新查询。',409);
 const rows=(await tx.query<RecordRow>('SELECT r.* FROM p07.records r WHERE r.result_id=$1 AND '+recordMatchPredicate+' AND r.ordinal>$6 ORDER BY r.ordinal LIMIT $7',[...parameters,after,query.limit+1])).rows,slice=rows.slice(0,query.limit),ids=slice.map(r=>r.id);
 const fields=ids.length?(await tx.query<ValueRow>("SELECT v.*,coalesce(array_agg(e.evidence_id ORDER BY e.evidence_id) FILTER(WHERE e.evidence_id IS NOT NULL),'{}'::uuid[]) evidence_ids FROM p07.field_values v LEFT JOIN p07.field_evidence e ON e.field_value_id=v.id AND e.owner_id=v.owner_id WHERE v.record_id=ANY($1::uuid[]) AND v.field_id=ANY($2::text[]) GROUP BY v.id",[ids,selected])).rows:[];
 const issues=ids.length?(await tx.query<{id:string;record_id:string}>('SELECT id,record_id FROM p07.issues WHERE result_id=$1 AND record_id=ANY($2::uuid[]) ORDER BY id',[result.id,ids])).rows:[];
 const records=slice.map(row=>{const ordered=selected.map(id=>fields.find(v=>v.record_id===row.id&&v.field_id===id));invariant(ordered.every(Boolean),'RESULT_PROJECTION_INCOMPLETE','所选记录字段投影不完整。',503);return {record_id:row.id,ordinal:row.ordinal,disposition:row.disposition,exclusion_reason:row.exclusion_reason,fields:ordered.map(value=>{const f=value!;return {field_id:f.field_id,raw_text:f.raw_text,typed_value:f.typed_value,status:f.status,unit:f.unit,transform_chain:f.transform_chain,evidence_ids:f.evidence_ids};}),issue_ids:issues.filter(i=>i.record_id===row.id).map(i=>i.id)};});
 return {protocol:RECORD_QUERY_PROTOCOL,run_id:id,result_id:result.id,result_version:result.version,binding_sha256:binding.content_sha256,query_sha256:scope,match_mode:'EXACT_LITERAL_SUBSTRING_V1',search_scope:'RAW_AND_TYPED_SCALARS',matched_records:stats.matched,counts:{total_candidates:stats.total,accepted:stats.accepted,needs_review:stats.needs_review,excluded:stats.excluded,issue_count:stats.issue_count},selected_fields:selected,search_field_id:query.search_field_id,records,next_cursor:rows.length>query.limit?opaquePayload(service.config.P07_TOKEN_SECRET,{protocol:'P07-RECORD-CURSOR-1',owner:actor.owner,result:result.id,scope,after:slice.at(-1)!.ordinal,matched:stats.matched,expires}):null};
}
