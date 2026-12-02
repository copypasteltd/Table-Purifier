import {z} from 'zod';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Application} from '../application.js';
import {bulkDecisionRequest,bulkDecisionConfirm} from '../shared/bulk-decision.js';
import {previewBulkDecision,confirmBulkDecision,verifyBulkPreviewReply,verifyBulkConfirmInput} from '../domain/bulk-decision-service.js';
import {idempotent} from '../db/idempotency.js';
import {intentDigest} from '../shared/request-recovery.js';
import {get} from '../domain/models.js';
import {invariant} from '../shared/errors.js';
import {lockDecisionParent} from '../domain/decision-scope.js';
export function registerBulkDecisionRoutes(app:FastifyInstance,a:Application,bearer:(req:FastifyRequest)=>string){
 app.get('/transport/v1/runs/:run_id/bulk-decision-options',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {run_id:string}).run_id),q=z.object({result_version:z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER)}).strict().parse(req.query);
  return a.db.withOwner(actor.owner,async tx=>{const {result,binding}=await lockDecisionParent(a.results,tx,actor,id,q.result_version);const rows=(await tx.query<{field_id:string;code:string;open_issues:number}>("SELECT field_id,code,count(*)::integer open_issues FROM p07.issues WHERE result_id=$1 AND field_id IS NOT NULL AND record_id IS NOT NULL AND status='OPEN' AND allowed_decisions ?| ARRAY['USER_VALUE','KEEP_UNRESOLVED'] GROUP BY field_id,code ORDER BY field_id,code LIMIT 201",[result.id])).rows;invariant(rows.length<=200,'BULK_OPTIONS_LIMIT','问题类型过多，请先按单条问题核对。',409);return {request_id:req.id,data:{protocol:'P07-BULK-OPTIONS-1',run_id:id,result_version:result.version,options:rows.filter(r=>binding.content.fields.some(f=>f.field_id===r.field_id)).map((r,index)=>({...r,option_id:String(index),field_label:binding.content.fields.find(f=>f.field_id===r.field_id)!.label}))}};});
 });
 app.post('/transport/v1/runs/:run_id/bulk-decision-previews',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {run_id:string}).run_id),body=bulkDecisionRequest.parse(req.body),key=String(req.headers['idempotency-key']??'');z.object({}).strict().parse(req.query);
  const data=await a.db.withOwner(actor.owner,async tx=>{invariant((await get<{status:string}>(tx,'accounts',actor.owner)).status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能预览批量决定。',403);await tx.query("SELECT set_config('statement_timeout','10000',true)");await a.results.result(tx,id,body.query.result_version);
   const value=await idempotent(tx,actor.owner,'transport:bulk-decision-preview:'+id,key,body,()=>previewBulkDecision(a.decisions,tx,actor,id,body),body.new_session_id,{method:'POST',path:req.url,sha256:intentDigest('POST',req.url,body,key),payload:body});await verifyBulkPreviewReply(a.decisions,tx,actor,id,body,value);return a.contracts.validate('BulkDecisionPreview',value,true);
  });return {request_id:req.id,data};
 });
 app.post('/transport/v1/runs/:run_id/bulk-decisions',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {run_id:string}).run_id),body=bulkDecisionConfirm.parse(req.body),key=String(req.headers['idempotency-key']??'');z.object({}).strict().parse(req.query);
  const data=await a.db.withOwner(actor.owner,async tx=>{invariant((await get<{status:string}>(tx,'accounts',actor.owner)).status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能提交批量决定。',403);await tx.query("SELECT set_config('statement_timeout','10000',true)");await verifyBulkConfirmInput(a.decisions,tx,actor,id,body);
   return idempotent(tx,actor.owner,'transport:bulk-decisions:'+id,key,body,()=>confirmBulkDecision(a.decisions,tx,actor,id,body),body.new_session_id,{method:'POST',path:req.url,sha256:intentDigest('POST',req.url,body,key),payload:body});
  });return {request_id:req.id,data:a.contracts.validate('Data25',data,true)};
 });
}
