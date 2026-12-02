import {z} from 'zod';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Application} from '../application.js';
import {issueReviewRequest,issueReviewConfirm} from '../shared/issue-review.js';
import {issueReviewContext} from '../domain/issue-review-context.js';
import {previewIssueReview,confirmIssueReview,verifyIssueReviewConfirm,verifyIssueReviewReply} from '../domain/issue-review-service.js';
import {idempotent} from '../db/idempotency.js';
import {intentDigest} from '../shared/request-recovery.js';
export function registerIssueReviewRoutes(app:FastifyInstance,a:Application,bearer:(req:FastifyRequest)=>string){
 app.get('/transport/v1/runs/:run_id/issues/:issue_id/review-context',async req=>{const actor=await a.auth.authenticate(bearer(req)),params=z.object({run_id:z.uuid(),issue_id:z.uuid()}).strict().parse(req.params),q=z.object({result_version:z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER)}).strict().parse(req.query);
  const data=await a.db.withOwner(actor.owner,async tx=>{await tx.query("SELECT set_config('statement_timeout','10000',true)");return (await issueReviewContext(a.results,tx,actor,params.run_id,params.issue_id,q.result_version)).context;});return {request_id:req.id,data:a.contracts.validate('IssueReviewContext',data,true)};
 });
 app.post('/transport/v1/runs/:run_id/issue-review-previews',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {run_id:string}).run_id),body=issueReviewRequest.parse(req.body),key=String(req.headers['idempotency-key']??'');z.object({}).strict().parse(req.query);
  const data=await a.db.withOwner(actor.owner,async tx=>{await tx.query("SELECT set_config('statement_timeout','10000',true)");const value=await idempotent(tx,actor.owner,'transport:issue-review-preview:'+id,key,body,()=>previewIssueReview(a.decisions,tx,actor,id,body),body.new_session_id,{method:'POST',path:req.url,sha256:intentDigest('POST',req.url,body,key),payload:body});await verifyIssueReviewReply(a.decisions,tx,actor,id,body,value);return a.contracts.validate('IssueReviewPreview',value,true);});return {request_id:req.id,data};
 });
 app.post('/transport/v1/runs/:run_id/issue-reviews',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {run_id:string}).run_id),body=issueReviewConfirm.parse(req.body),key=String(req.headers['idempotency-key']??'');z.object({}).strict().parse(req.query);
  const data=await a.db.withOwner(actor.owner,async tx=>{await tx.query("SELECT set_config('statement_timeout','10000',true)");await verifyIssueReviewConfirm(a.decisions,tx,actor,id,body);return idempotent(tx,actor.owner,'transport:issue-review:'+id,key,body,()=>confirmIssueReview(a.decisions,tx,actor,id,body),body.new_session_id,{method:'POST',path:req.url,sha256:intentDigest('POST',req.url,body,key),payload:body});});return {request_id:req.id,data:a.contracts.validate('Data25',data,true)};
 });
}
