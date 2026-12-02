import {z} from 'zod';
import type {Database,Transaction} from '../db/database.js';
import {insertRow,one} from '../db/database.js';
import {cleanup} from '../db/queue.js';
import type {AgentRuntime} from '../agent/runner.js';
import {get,type SessionRow,type TaskRow,type UploadRow,type SourceRow} from '../domain/models.js';
import {invariant,safeErrorCode} from '../shared/errors.js';
import {newId} from '../shared/crypto.js';
import type {LocalStore} from '../storage/local-store.js';
const reservationSchema=z.object({resultId:z.uuid(),artifactSetId:z.uuid(),resultVersion:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),createdAt:z.iso.datetime()}).strict();
/** Caller owns the session advisory lock, stopped its writers, and holds task/session row locks. */
export async function reclaimUnpublishedResults(tx:Transaction,store:LocalStore,owner:string,taskId:string):Promise<number>{
 const runs=(await tx.query<{id:string;execution_status:string;publication_reservation:unknown}>('SELECT id,execution_status,publication_reservation FROM p07.runs WHERE task_id=$1 ORDER BY id FOR UPDATE',[taskId])).rows;
 invariant(runs.every(r=>!['QUEUED','RUNNING'].includes(r.execution_status)),'SESSION_RECLAMATION_BUSY','原任务仍有活动生产，结果半包继续保留。',409);
 const pending:string[]=[];
 for(const run of runs){if(run.publication_reservation===null)continue;const parsed=reservationSchema.safeParse(run.publication_reservation);invariant(parsed.success,'STORAGE_RESERVATION_INVALID','发布预留范围不可核对，残留继续保留。',503);const ref=parsed.data;
  if(await one(tx,'SELECT id FROM p07.result_versions WHERE id=$1 OR run_id=$2 LIMIT 1',[ref.resultId,run.id])||await one(tx,'SELECT id FROM p07.artifact_sets WHERE id=$1 OR result_id=$2 OR run_id=$3 LIMIT 1',[ref.artifactSetId,ref.resultId,run.id]))continue;
  invariant(!await one(tx,'SELECT id FROM p07.artifacts WHERE object_key LIKE $1 LIMIT 1',['results/'+owner+'/'+ref.resultId+'/%'])&&!await one(tx,'SELECT id FROM p07.runs WHERE id<>$1 AND publication_reservation->>\'resultId\'=$2 LIMIT 1',[run.id,ref.resultId]),'STORAGE_OBJECT_REFERENCED','半包标识已关联其他对象，继续保留。',503);pending.push(ref.resultId);
 }
 let removed=0;for(const result of pending)if(await store.discardUnpublishedResult(owner,result))removed++;return removed;
}
interface Candidate {kind:'UPLOAD_INTAKE'|'SESSION_RESIDUE';owner_id:string;resource_id:string;}
/** Exact DB-owned objects only. Unknown filesystem names are never inferred to be garbage. */
export class StorageReclaimer {
 constructor(readonly db:Database,readonly store:LocalStore,readonly runtime:Pick<AgentRuntime,'stop'>){}
 private async audit(tx:Transaction,owner:string,kind:string,id:string,details:Record<string,unknown>){await insertRow(tx,'audit_events',{id:newId(),owner_id:owner,actor_kind:'WORKER',actor_ref:'storage-reclaimer',action:'STORAGE_RECLAMATION',resource_kind:kind,resource_id:id,request_id:newId(),details:{protocol:'P07-STORAGE-RECLAMATION-1',...details}});}
 async maintain(report?:(error:unknown)=>void):Promise<void>{
  const rows=(await this.db.pool.query<Candidate>('SELECT * FROM p07.storage_reclamation_candidates(20)')).rows;
  for(const row of rows)try{if(row.kind==='UPLOAD_INTAKE')await this.intake(row.owner_id,row.resource_id);else await this.session(row.owner_id,row.resource_id);}catch(error){
   try{const code=safeErrorCode(error);await this.db.withOwner(row.owner_id,async tx=>{
    if(row.kind==='UPLOAD_INTAKE')await tx.query('UPDATE p07.upload_sessions SET intake_reclaim_checked_at=clock_timestamp(),intake_reclaim_error_code=$2 WHERE id=$1 AND intake_reclaimed_at IS NULL',[row.resource_id,code]);
    else await tx.query('UPDATE p07.agent_sessions SET storage_checked_at=clock_timestamp(),storage_reclaim_error_code=$2 WHERE id=$1',[row.resource_id,code]);
    await this.audit(tx,row.owner_id,row.kind,row.resource_id,{status:'RETAINED',reason_code:code});
   });}catch{/* A failed observation never turns into deletion permission. */}
   try{report?.(error);}catch{/* Diagnostics cannot interrupt other candidates. */}
  }
 }
 async intake(owner:string,id:string):Promise<boolean>{return this.db.withOwner(owner,async tx=>{
  const locked=await one<{ok:boolean}>(tx,'SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) ok',['p07-upload:'+id]);if(!locked?.ok)return false;
  const initial=await get<UploadRow>(tx,'upload_sessions',id),task=await get<TaskRow>(tx,'tasks',initial.task_id,true),session=await get<SessionRow>(tx,'agent_sessions',task.agent_session_id,true);
  const row=await get<UploadRow&{intake_reclaimed_at:Date|null}>(tx,'upload_sessions',id,true);if(row.intake_reclaimed_at)return false;
  if(!['COMPLETED','EXPIRED'].includes(row.status)&&!row.abandoned_at)return false;
  const key='intake/'+session.id+'/'+id+'.bin';invariant(row.received_object_key===null||row.received_object_key===key,'INTAKE_SCOPE_MISMATCH','接收副本不属于原上传。',503);
  if(row.status==='COMPLETED'){
   invariant(row.source_id,'SOURCE_SCOPE_MISMATCH','已完成上传缺少原件引用，接收副本继续保留。',503);
   const source=await get<SourceRow>(tx,'source_files',row.source_id,true),expected='sessions/'+session.id+'/inputs/'+(row.role==='SOURCE'?'source':'template')+'/'+row.source_id+'.bin';
   invariant(!source.deleted_at&&source.status==='RECEIVED'&&source.session_id===session.id&&source.role===row.role&&source.object_key===expected&&source.content_sha256===row.expected_sha256&&source.byte_count===row.expected_bytes,'SOURCE_SCOPE_MISMATCH','原件归属不符，接收副本继续保留。',503);
   const fact=await this.store.inspect(expected,row.expected_bytes);invariant(fact.bytes===row.expected_bytes&&fact.sha256===row.expected_sha256,'UPLOAD_HASH_MISMATCH','原件核验失败，接收副本继续保留。',503);
  }
  invariant(!await one(tx,'SELECT id FROM p07.source_files WHERE object_key=$1 LIMIT 1',[key])&&!await one(tx,'SELECT id FROM p07.upload_sessions WHERE id<>$1 AND received_object_key=$2 LIMIT 1',[id,key]),'STORAGE_OBJECT_REFERENCED','接收副本仍被其他对象引用。',503);
  const removed=await this.store.removeIntakeCopy(session.id,id);
  await tx.query('UPDATE p07.upload_sessions SET received_object_key=NULL,intake_reclaimed_at=clock_timestamp(),intake_reclaim_checked_at=clock_timestamp(),intake_reclaim_error_code=NULL WHERE id=$1',[id]);
  await this.audit(tx,owner,'UPLOAD_INTAKE',id,{status:'RECLAIMED',reason_code:row.status==='COMPLETED'?'VERIFIED_SOURCE_COPY':'REVOKED_UPLOAD',removed_entries:removed,source_preserved:row.status==='COMPLETED'});return true;
 });}
 async session(owner:string,id:string):Promise<boolean>{
  const lock=await this.db.pool.connect(),key='p07-session:'+id;let acquired=false;
  try{acquired=(await lock.query<{ok:boolean}>('SELECT pg_try_advisory_lock(hashtextextended($1,0)) ok',[key])).rows[0]!.ok;if(!acquired)return false;
   const closed=await this.db.withOwner(owner,async tx=>{
    const initial=await get<SessionRow>(tx,'agent_sessions',id);if(initial.task_id)await get<TaskRow>(tx,'tasks',initial.task_id,true);const row=await get<SessionRow>(tx,'agent_sessions',id,true);
    if(['FAILED','CANCELED','INITIALIZATION_FAILED','RELEASING_RUNTIME'].includes(row.status)&&row.cleanup_status==='NOT_REQUESTED'){
     await cleanup(tx,owner,row);await tx.query('UPDATE p07.agent_sessions SET storage_checked_at=clock_timestamp(),storage_reclaim_error_code=NULL WHERE id=$1',[id]);await this.audit(tx,owner,'SESSION_RESIDUE',id,{status:'CLEANUP_QUEUED',reason_code:'TERMINAL_RUNTIME_WITHOUT_CLEANUP'});return false;
    }
    return row.status==='CLOSED'&&row.cleanup_status==='SUCCEEDED';
   });if(!closed)return false;
   // Never trust an earlier cleanup receipt as proof that every task process is still stopped.
   await this.runtime.stop(id,true);
   return this.db.withOwner(owner,async tx=>{
    const initial=await get<SessionRow>(tx,'agent_sessions',id);if(initial.task_id)await get<TaskRow>(tx,'tasks',initial.task_id,true);const row=await get<SessionRow>(tx,'agent_sessions',id,true);
    invariant(row.status==='CLOSED'&&row.cleanup_status==='SUCCEEDED','SESSION_RECLAMATION_REVOKED','会话尚未安全关闭。',409);
    invariant(!await one(tx,"SELECT id FROM p07.jobs WHERE payload->>'session_id'=$1 AND status IN('READY','LEASED') LIMIT 1",[id]),'SESSION_RECLAMATION_BUSY','原会话仍有待执行作业，保留残留对象。',409);
    const discarded=initial.task_id?await reclaimUnpublishedResults(tx,this.store,owner,initial.task_id):0;
    const disk=await this.store.destroySession(id);await tx.query('UPDATE p07.agent_sessions SET storage_checked_at=clock_timestamp(),storage_reclaim_error_code=NULL WHERE id=$1',[id]);
    if(disk.removed_roots||discarded)await this.audit(tx,owner,'SESSION_RESIDUE',id,{status:'RECLAIMED',reason_code:'CLOSED_RUNTIME_RESIDUE',...disk,unpublished_result_roots_removed:discarded,published_results_preserved:true});return true;
   });
  }finally{if(acquired)await lock.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[key]).catch(()=>undefined);lock.release();}
 }
}
