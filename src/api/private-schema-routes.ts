import {z} from 'zod';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Application} from '../application.js';
import type {Actor} from '../domain/models.js';
import {get} from '../domain/models.js';
import type {Transaction} from '../db/database.js';
import {privateConsent,privateVersion} from '../domain/private-schema.js';
import {idempotent} from '../db/idempotency.js';
import {intentDigest} from '../shared/request-recovery.js';
import {invariant,notFound} from '../shared/errors.js';
import type {Schema} from '../shared/contracts.js';
const query=z.object({limit:z.coerce.number().int().min(1).max(20).optional(),cursor:z.string().min(1).max(3000).optional()}).strict();
async function active(tx:Transaction,actor:Actor){invariant((await get<{status:string}>(tx,'accounts',actor.owner)).status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能读取或复制私有规范。',403);}
export function registerPrivateSchemaRoutes(app:FastifyInstance,a:Application,bearer:(req:FastifyRequest)=>string){
 app.get('/transport/v1/private-templates/:template_id/versions',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {template_id:string}).template_id),page=query.parse(req.query);
  return {request_id:req.id,data:await a.db.withOwner(actor.owner,async tx=>{await active(tx,actor);return a.library.history(tx,actor,id,page);})};
 });
 app.get('/transport/v1/private-templates/:template_id/versions/:version_id',async req=>{const actor=await a.auth.authenticate(bearer(req)),params=z.object({template_id:z.uuid(),version_id:z.uuid()}).strict().parse(req.params);z.object({}).strict().parse(req.query);
  return {request_id:req.id,data:await a.db.withOwner(actor.owner,async tx=>{await active(tx,actor);return a.library.readVersion(tx,params.template_id,params.version_id);})};
 });
 app.post('/transport/v1/private-templates/:template_id/copies',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {template_id:string}).template_id),body=a.contracts.validate<Schema['PrivateTemplateCopyRequest']>('PrivateTemplateCopyRequest',req.body),key=String(req.headers['idempotency-key']??'');z.object({}).strict().parse(req.query);
  const data=await a.db.withOwner(actor.owner,async tx=>{await active(tx,actor);await privateConsent(tx,actor.owner,a.config.P07_POLICY_VERSION,body.policy_consent_id,'SAVE_PRIVATE_TEMPLATE');const {head,version}=await privateVersion(tx,body.source_version_id,true);if(head.id!==id)notFound();invariant(version.content_sha256===body.expected_source_sha256,'PRIVATE_SCHEMA_VERSION_STALE','源版本摘要不符。',409);
   const result=await idempotent(tx,actor.owner,'transport:private-schema-copy:'+id,key,body,()=>a.library.copyVersion(tx,actor,id,body),undefined,{method:'POST',path:req.url,sha256:intentDigest('POST',req.url,body,key),payload:body});
   // A cached copy response may not return a disabled or privacy-purged target.
   await a.library.read(tx,result.template_id);return result;
  });return {request_id:req.id,data};
 });
}
