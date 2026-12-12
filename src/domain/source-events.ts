import {insertRow,one,type Transaction} from '../db/database.js';
import {contentHash,newId,sha256} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import type {Body} from '../shared/contracts.js';
import {SOURCE_EVENT_PROTOCOL} from '../shared/source-event.js';
import type {LocalStore} from '../storage/local-store.js';
import {get,sourceRelation,type Actor,type SourceRow,type SourceSetRow,type SessionRow,type TaskRow} from './models.js';
import {assertInputBudget} from './input-budget.js';

// Keep the original digest for scopes without independent events.
export function sourceSnapshot(sources:SourceRow[]){
 return sources.map((s,ordinal)=>({source_id:s.id,role:s.role,sha256:s.content_sha256,bytes:s.byte_count,ordinal,...sourceRelation(s)}));
}

export function checkSourceSnapshot(set:SourceSetRow,sources:SourceRow[],taskId:string,sessionId:string){
 const expected=sourceSnapshot(sources);
 invariant(set.task_id===taskId&&sources.every(s=>s.session_id===sessionId&&!s.deleted_at)&&
   contentHash(expected)===set.content_sha256&&contentHash(set.scope_summary.sources??null)===set.content_sha256,
   'SOURCE_SNAPSHOT_MISMATCH','当前资料与已记录的来源范围不符，请重新核对。',409);
}

export async function verifyOriginal(store:LocalStore,s:SourceRow){
 const prefix='sessions/'+s.session_id+'/inputs/source/'+s.id;
 invariant(s.role==='SOURCE'&&s.status==='RECEIVED'&&!s.deleted_at&&[prefix+'.txt',prefix+'.bin'].includes(s.object_key),
  'SOURCE_SCOPE_MISMATCH','原资料不可用，请刷新资料清单。',409);
 const data=await store.read(s.object_key,20_000_000).catch((e:NodeJS.ErrnoException)=>{if(e.code==='ENOENT')return null;throw e;});
 invariant(data&&data.length===s.byte_count&&sha256(data)===s.content_sha256,'SOURCE_HASH_MISMATCH','原件缺失或已变化，请核对本次资料。',422);
 return data;
}

/** Called under the task and session locks, before any storage write. */
export async function additionalSource(tx:Transaction,store:LocalStore,actor:Actor,task:TaskRow,session:SessionRow,
 existing:SourceRow[],request:Body<'06'>):Promise<SourceRow>{
 const declaration=request.duplicate_relation;
 const original=existing.find(s=>s.id===request.source_id);
 invariant(declaration?.protocol===SOURCE_EVENT_PROTOCOL&&declaration.kind==='INDEPENDENT_EVENT'&&declaration.confirm===true&&
  request.text===undefined&&request.role==='SOURCE'&&original&&original.id===declaration.original_source_id&&
  original.owner_id===actor.owner&&original.session_id===session.id&&original.role==='SOURCE'&&original.content_sha256===declaration.expected_sha256,
  'SOURCE_EVENT_SCOPE_MISMATCH','请选择本次清单中的同一份资料并明确确认另一次业务。',409);
 invariant(!await one(tx,"SELECT id FROM p07.revision_intents WHERE session_id=$1 AND billing_class='PLATFORM_CORRECTION'",[session.id]),
  'CORRECTION_REQUIRES_ORIGINALS','原单纠错不能增加新的业务事件，请另建整理任务。',409);
 const set=await get<SourceSetRow>(tx,'source_sets',task.current_source_set_id!);
 checkSourceSnapshot(set,existing,task.id,session.id);
 await assertInputBudget(tx,session.id,task.id,'SOURCE',original.byte_count);
 const bytes=await verifyOriginal(store,original);
 const points=original.kind==='TEXT'?Array.from(bytes.toString('utf8')).length:0;
 if(points)await assertTextQuota(tx,session.id,points);
 const id=newId(),key='sessions/'+session.id+'/inputs/source/'+id+(original.kind==='TEXT'?'.txt':'.bin');
 await store.write(key,bytes,20_000_000);
 await insertRow(tx,'source_files',{id,owner_id:actor.owner,session_id:session.id,role:'SOURCE',kind:original.kind,
  display_name:original.display_name,media_type:original.media_type,byte_count:bytes.length,content_sha256:original.content_sha256,
  object_key:key,status:'RECEIVED',expires_at:session.idle_expires_at,duplicate_of:original.id,
  measurement:original.kind==='TEXT'?{text_codepoints:points}:{detected_extension:original.measurement.detected_extension??null}});
 return get<SourceRow>(tx,'source_files',id);
}

export async function assertTextQuota(tx:Transaction,sessionId:string,points:number){
 const used=await one<{points:number}>(tx,"SELECT coalesce(sum((measurement->>'text_codepoints')::bigint),0)::bigint points FROM p07.source_files WHERE session_id=$1 AND deleted_at IS NULL",[sessionId]);
 invariant(used&&points>0&&used.points+points<=50_000,'LIMIT_EXCEEDED','本次会话的文字合计不得超过五万字。',413);
}

// The caller already holds the task lock. A completed-but-unlinked upload must stay recoverable.
export async function pendingSource(tx:Transaction,taskId:string,digest:string,bytes:number){
 return one(tx,`SELECT u.id FROM p07.upload_sessions u WHERE u.task_id=$1 AND u.role='SOURCE' AND u.expected_sha256=$2 AND u.expected_bytes=$3
  AND u.abandoned_at IS NULL AND (u.status IN('ISSUED','RECEIVING','RECEIVED') OR (u.status='COMPLETED' AND NOT EXISTS(
   SELECT 1 FROM p07.task_source_links l WHERE l.task_id=u.task_id AND l.source_id=u.source_id AND l.role=u.role))) LIMIT 1`,[taskId,digest,bytes]);
}
