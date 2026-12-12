import {type Readable} from 'node:stream';
import {fileTypeFromBuffer} from 'file-type';
import {insertRow,one,type Database,type Transaction} from '../db/database.js';
import type {Config} from '../shared/config.js';
import type {Body} from '../shared/contracts.js';
import {constantTimeEqual,newId,opaquePayload,readOpaquePayload,sha256} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import {get,sourceView,type Actor,type SourceRow,type UploadRow,type TaskRow,type SessionRow} from './models.js';
import {TaskService} from './task-service.js';
import {assertInputBudget} from './input-budget.js';
import {pendingSource} from './source-events.js';
import {uploadReceiptSchema,uploadIdentitySchema} from '../shared/upload-recovery.js';
interface UploadGrant {purpose:'UPLOAD';owner:string;upload:string;expires:number;}
export class UploadService {
 constructor(readonly config:Config,readonly db:Database,readonly tasks:TaskService){}
 private async active(tx:Transaction,owner:string){invariant((await get<{status:string}>(tx,'accounts',owner)).status==='ACTIVE','ACCOUNT_UNAVAILABLE','账号当前不能处理文件。',403);}
 private async transferLock(tx:Transaction,id:string){return (await one<{ok:boolean}>(tx,'SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) ok',['p07-upload:'+id]))!.ok;}
 private live(session:SessionRow){invariant(session.cleanup_status==='NOT_REQUESTED'&&(session.idle_expires_at?.getTime()??Infinity)>Date.now(),'SESSION_EXPIRED','原会话已到期或正在清理，不能恢复上传。',409);}
 private identity(row:UploadRow,input:unknown){const value=uploadIdentitySchema.parse(input);invariant(row.expected_bytes===value.expected_bytes&&row.expected_sha256===value.expected_sha256,'UPLOAD_IDENTITY_MISMATCH','所选文件与原上传字节数或摘要不符。',409);}
 private grant(owner:string,row:UploadRow){const token=opaquePayload(this.config.P07_TOKEN_SECRET,{purpose:'UPLOAD',owner,upload:row.id,expires:row.expires_at.getTime(),nonce:newId()});return {token,view:{upload_id:row.id,method:'POST' as const,limited_upload_target:this.config.P07_PUBLIC_URL+'/transport/v1/uploads/'+row.id,upload_token:token,expires_at:row.expires_at.toISOString(),limits:{bytes:row.expected_bytes,mime:row.expected_mime,sha256:row.expected_sha256}}};}
 async issue(tx:Transaction,actor:Actor,taskId:string,body:Body<'04'>){
  await this.active(tx,actor.owner);const {session}=await this.tasks.editable(tx,taskId);this.live(session);
  if(body.role==='SOURCE'){
   const same=(await this.tasks.sources(tx,taskId)).some(s=>s.role==='SOURCE'&&s.content_sha256===body.sha256&&s.byte_count===body.bytes);
   invariant(!same,'DUPLICATE_SOURCE','清单中已有相同资料。若是另一笔业务，请在原资料上选择另计一次。');
   invariant(!await pendingSource(tx,taskId,body.sha256,body.bytes),'UPLOADS_UNRESOLVED','同一文件已有待处理的上传，请先核对原回执。');
  }
  await assertInputBudget(tx,session.id,taskId,body.role,body.bytes);
  const id=newId(),expires=new Date(Math.min(Date.now()+300000,session.idle_expires_at?.getTime()??Infinity));
  invariant(expires.getTime()>Date.now(),'UPLOAD_GRANT_EXPIRED','当前会话已到期。',409);
  const row={id,task_id:taskId,role:body.role,expected_bytes:body.bytes,expected_sha256:body.sha256,expected_mime:body.mime,expires_at:expires} as UploadRow;
  const {token,view}=this.grant(actor.owner,row);
  await insertRow(tx,'upload_sessions',{id,owner_id:actor.owner,task_id:taskId,role:body.role,expected_bytes:body.bytes,expected_sha256:body.sha256,
   expected_mime:body.mime,display_name:body.name,token_hash:sha256(token),expires_at:expires,status:'ISSUED'});return view;
 }
 async stage(uploadId:string,token:string,stream:Readable,assertEnvelope?:()=>Promise<void>){
  const grant=readOpaquePayload<UploadGrant>(this.config.P07_TOKEN_SECRET,token);
  invariant(grant.purpose==='UPLOAD'&&grant.upload===uploadId&&grant.expires>Date.now(),'UPLOAD_GRANT_EXPIRED','上传许可已过期。',403);
  return this.db.withOwner(grant.owner,async tx=>{
   await this.active(tx,grant.owner);invariant(await this.transferLock(tx,uploadId),'UPLOAD_BUSY','原文件仍在传输，请先核对回执。',409);
   const initial=await get<UploadRow>(tx,'upload_sessions',uploadId);const {session}=await this.tasks.editable(tx,initial.task_id);this.live(session);
   const row=await get<UploadRow>(tx,'upload_sessions',uploadId,true);
   invariant(!row.abandoned_at&&constantTimeEqual(row.token_hash,sha256(token))&&row.expires_at.getTime()>Date.now(),'UPLOAD_GRANT_EXPIRED','上传许可无效、已撤销或到期。',403);
   invariant(row.status==='ISSUED','UPLOAD_ALREADY_RECEIVED','原上传已经接收，请查询回执，不要重新选择创建新上传。',409);
   await assertInputBudget(tx,session.id,row.task_id,row.role,row.expected_bytes,row.id);
   await tx.query("SET LOCAL idle_in_transaction_session_timeout='60s'");await tx.query("UPDATE p07.upload_sessions SET status='RECEIVING' WHERE id=$1",[uploadId]);
   const key='intake/'+session.id+'/'+uploadId+'.bin';await this.tasks.store.removeObject(key);
   const timeout=setTimeout(()=>stream.destroy(new Error('Upload deadline exceeded.')),30000);timeout.unref();
   try{await this.tasks.store.writeStream(key,stream,row.expected_bytes,{bytes:row.expected_bytes,sha256:row.expected_sha256});await assertEnvelope?.();}
   catch(error){await this.tasks.store.removeObject(key);throw error;}finally{clearTimeout(timeout);}
   await tx.query("UPDATE p07.upload_sessions SET status='RECEIVED',received_object_key=$2 WHERE id=$1",[uploadId,key]);
   return {upload_id:uploadId,observed_bytes:row.expected_bytes,observed_sha256:row.expected_sha256};
  });
 }
 async complete(tx:Transaction,actor:Actor,id:string,body:Body<'05'>){
  await this.active(tx,actor.owner);invariant(await this.transferLock(tx,id),'UPLOAD_BUSY','原文件仍在传输，请先查询回执。',409);
  const initial=await get<UploadRow>(tx,'upload_sessions',id);const {session}=await this.tasks.editable(tx,initial.task_id);this.live(session);
  const upload=await get<UploadRow>(tx,'upload_sessions',id,true);
  invariant(!upload.abandoned_at&&body.observed_hash===upload.expected_sha256,'UPLOAD_HASH_MISMATCH','原上传已放弃或文件摘要不符。',422);
  if(upload.status==='COMPLETED'&&upload.source_id){
   const source=await get<SourceRow>(tx,'source_files',upload.source_id);
   invariant(!source.deleted_at&&source.session_id===session.id&&source.role===upload.role&&source.byte_count===upload.expected_bytes&&source.content_sha256===upload.expected_sha256,'SOURCE_SCOPE_MISMATCH','原上传文件已清理或关联不符。',409);
   const observed=await this.tasks.store.inspect(source.object_key,upload.expected_bytes);
   invariant(observed.bytes===upload.expected_bytes&&observed.sha256===upload.expected_sha256,'UPLOAD_HASH_MISMATCH','原完成文件完整性不符，不能假报完成。',422);
   return sourceView(source);
  }
  // Received bytes remain recoverable during the original editable session even after the transfer token expires.
  invariant(upload.status==='RECEIVED'&&upload.received_object_key,'UPLOAD_NOT_RECEIVED','原文件尚未完整接收，请先核对上传回执。',409);
  await assertInputBudget(tx,session.id,upload.task_id,upload.role,upload.expected_bytes,id);
  const content=await this.tasks.store.read(upload.received_object_key,upload.expected_bytes);
  invariant(content.length===upload.expected_bytes&&sha256(content)===upload.expected_sha256,'UPLOAD_HASH_MISMATCH','接收文件与原许可不符。',422);
  const sourceId=newId(),key='sessions/'+session.id+'/inputs/'+(upload.role==='SOURCE'?'source':'template')+'/'+sourceId+'.bin';await this.tasks.store.write(key,content);
  const detected=await fileTypeFromBuffer(content).catch(()=>undefined);
  await insertRow(tx,'source_files',{id:sourceId,owner_id:actor.owner,session_id:session.id,role:upload.role,kind:'FILE',display_name:upload.display_name,
   media_type:detected?.mime??upload.expected_mime,byte_count:content.length,content_sha256:upload.expected_sha256,object_key:key,status:'RECEIVED',expires_at:session.idle_expires_at,measurement:{detected_extension:detected?.ext??null}});
  await tx.query("UPDATE p07.upload_sessions SET status='COMPLETED',source_id=$2 WHERE id=$1",[id,sourceId]);return sourceView(await get<SourceRow>(tx,'source_files',sourceId));
 }
 async receipt(tx:Transaction,actor:Actor,id:string){
  await this.active(tx,actor.owner);const initial=await get<UploadRow>(tx,'upload_sessions',id),acquired=await this.transferLock(tx,id);
  const task=await get<TaskRow>(tx,'tasks',initial.task_id,acquired),session=await get<SessionRow>(tx,'agent_sessions',task.agent_session_id,acquired);
  invariant(!task.deleted_at,'RESOURCE_NOT_FOUND','任务资料已删除。',404);
  const row=await get<UploadRow>(tx,'upload_sessions',id,acquired);
  const link=row.source_id?await one<{removed_at:Date|null}>(tx,'SELECT removed_at FROM p07.task_source_links WHERE task_id=$1 AND source_id=$2 AND role=$3',[task.id,row.source_id,row.role]):null;
  const closed=['CLOSED','CANCELED','FAILED','INITIALIZATION_FAILED','RELEASING_RUNTIME'].includes(session.status)||session.cleanup_status!=='NOT_REQUESTED';
  const editable=['INPUT_RECEIVED','WAITING_CONFIRMATION','QUOTABLE'].includes(session.status)&&!closed&&(session.idle_expires_at?.getTime()??Infinity)>Date.now();
  let status:string;
  if(closed)status='CLOSED';else if(row.abandoned_at)status='ABANDONED';else if(!acquired)status='BUSY';
  else if(row.status==='RECEIVED'||row.status==='COMPLETED'){
   const source=row.source_id?await get<SourceRow>(tx,'source_files',row.source_id):null;
   const key=row.status==='COMPLETED'?source?.object_key:row.received_object_key;
   const observed=key?await this.tasks.store.inspect(key,row.expected_bytes).catch(e=>{if(e.code==='ENOENT'||e.code==='LIMIT_EXCEEDED')return null;throw e;}):null;
   status=observed&&observed.bytes===row.expected_bytes&&observed.sha256===row.expected_sha256&&!source?.deleted_at
    &&(!source||source.session_id===session.id&&source.role===row.role&&source.byte_count===row.expected_bytes&&source.content_sha256===row.expected_sha256)?row.status:'CORRUPT';
  }else status=row.status==='ISSUED'?'ISSUED':row.status==='RECEIVING'?'BUSY':row.status==='EXPIRED'?'EXPIRED':'CORRUPT';
  return uploadReceiptSchema.parse({protocol:'P07-UPLOAD-RECEIPT-1',upload_id:id,task_id:task.id,session_id:session.id,role:row.role,status,expected_sha256:row.expected_sha256,expected_bytes:row.expected_bytes,mime:row.expected_mime,
   source_id:closed?null:row.source_id,linked:status==='COMPLETED'&&!!link&&!link.removed_at,removed:status==='COMPLETED'&&!!link?.removed_at,editable,can_resume:editable&&status==='ISSUED'&&row.recovery_renewals<3,can_complete:editable&&status==='RECEIVED',expires_at:row.expires_at.toISOString(),observed_at:new Date().toISOString()});
 }
 async list(tx:Transaction,actor:Actor,taskId:string){
  await this.active(tx,actor.owner);const task=await get<TaskRow>(tx,'tasks',taskId);invariant(!task.deleted_at,'RESOURCE_NOT_FOUND','任务资料已删除。',404);
  const ids=(await tx.query<{id:string}>("SELECT id FROM p07.upload_sessions WHERE task_id=$1 AND status IN('ISSUED','RECEIVING','RECEIVED','COMPLETED') AND abandoned_at IS NULL ORDER BY created_at,id LIMIT 12",[taskId])).rows;
  invariant(ids.length<=11,'UPLOAD_RECOVERY_LIMIT','原上传记录超过完整核对上限，不能截断后恢复。',503);
  const items=[];for(const row of ids)items.push(await this.receipt(tx,actor,row.id));
  return {protocol:'P07-UPLOAD-LIST-1' as const,task_id:taskId,items,complete:true as const};
 }
 async resume(tx:Transaction,actor:Actor,id:string,input:unknown){
  await this.active(tx,actor.owner);invariant(await this.transferLock(tx,id),'UPLOAD_BUSY','原文件仍在传输，请稍后核对。',409);
  const initial=await get<UploadRow>(tx,'upload_sessions',id);const {session}=await this.tasks.editable(tx,initial.task_id);this.live(session);const row=await get<UploadRow>(tx,'upload_sessions',id,true);this.identity(row,input);
  invariant(row.status==='ISSUED'&&!row.abandoned_at&&row.recovery_renewals<3,'UPLOAD_RESUME_UNAVAILABLE','原上传已接收、放弃或续传次数已用完，请核对回执。',409);
  await assertInputBudget(tx,session.id,row.task_id,row.role,row.expected_bytes,id);
  row.expires_at=new Date(Math.min(Date.now()+300000,session.idle_expires_at?.getTime()??Infinity));invariant(row.expires_at.getTime()>Date.now(),'UPLOAD_GRANT_EXPIRED','原会话已到期。',409);
  const {token,view}=this.grant(actor.owner,row);await tx.query('UPDATE p07.upload_sessions SET expires_at=$2,token_hash=$3,recovery_renewals=recovery_renewals+1 WHERE id=$1',[id,row.expires_at,sha256(token)]);return view;
 }
 async abandon(tx:Transaction,actor:Actor,id:string,input:unknown){
  await this.active(tx,actor.owner);invariant(await this.transferLock(tx,id),'UPLOAD_BUSY','原文件仍在传输，尚未放弃。',409);
  const initial=await get<UploadRow>(tx,'upload_sessions',id);await this.tasks.editable(tx,initial.task_id);const row=await get<UploadRow>(tx,'upload_sessions',id,true);this.identity(row,input);
  invariant(row.status!=='COMPLETED','UPLOAD_ALREADY_COMPLETED','原上传已完成，只能明确调整资料范围，不能放弃唯一原件。',409);
  if(!row.abandoned_at){const task=await get<TaskRow>(tx,'tasks',row.task_id);await this.tasks.store.removeObject('intake/'+task.agent_session_id+'/'+id+'.bin');await tx.query("UPDATE p07.upload_sessions SET status='FAILED',abandoned_at=now(),received_object_key=NULL,token_hash='abandoned:'||id::text WHERE id=$1",[id]);}
  return {upload_id:id,status:'ABANDONED' as const};
 }
}
