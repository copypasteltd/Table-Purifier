import {z} from 'zod';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Application} from '../application.js';
import {uploadIdentitySchema,uploadListSchema} from '../shared/upload-recovery.js';
import {one} from '../db/database.js';
import {get} from '../domain/models.js';
import {invariant} from '../shared/errors.js';
import {idempotent} from '../db/idempotency.js';
import {intentDigest} from '../shared/request-recovery.js';
export function registerUploadRecoveryRoutes(app:FastifyInstance,a:Application,bearer:(req:FastifyRequest)=>string){
 app.get('/transport/v1/uploads/:upload_id/receipt',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {upload_id:string}).upload_id);
  z.object({}).strict().parse(req.query);return {request_id:req.id,data:await a.db.withOwner(actor.owner,tx=>a.uploads.receipt(tx,actor,id))};
 });
 app.get('/transport/v1/tasks/:task_id/uploads',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {task_id:string}).task_id);
  z.object({}).strict().parse(req.query);return {request_id:req.id,data:uploadListSchema.parse(await a.db.withOwner(actor.owner,tx=>a.uploads.list(tx,actor,id)))};
 });
 for(const action of ['resume','abandon'] as const)app.post('/transport/v1/uploads/:upload_id/'+action,async req=>{
  const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {upload_id:string}).upload_id),body=uploadIdentitySchema.parse(req.body),key=String(req.headers['idempotency-key']??'');
  const data=await a.db.withOwner(actor.owner,async tx=>{invariant((await get<{status:string}>(tx,'accounts',actor.owner)).status==='ACTIVE','ACCOUNT_UNAVAILABLE','账号当前不能恢复上传许可。',403);const session=(await one<{agent_session_id:string}>(tx,'SELECT t.agent_session_id FROM p07.upload_sessions u JOIN p07.tasks t ON t.id=u.task_id AND t.owner_id=u.owner_id WHERE u.id=$1',[id]))?.agent_session_id;return idempotent<Awaited<ReturnType<typeof a.uploads.resume>>|Awaited<ReturnType<typeof a.uploads.abandon>>>(tx,actor.owner,'transport:upload-'+action+':'+id,key,body,
   ()=>action==='resume'?a.uploads.resume(tx,actor,id,body):a.uploads.abandon(tx,actor,id,body),session,
   {method:'POST',path:req.url,sha256:intentDigest('POST',req.url,body,key),payload:body});});
  return {request_id:req.id,data};
 });
}
