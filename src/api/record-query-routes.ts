import {z} from 'zod';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Application} from '../application.js';
import {invariant} from '../shared/errors.js';
import {recordQueryRequest} from '../shared/record-query.js';
import {one} from '../db/database.js';
export function registerRecordQueryRoutes(app:FastifyInstance,a:Application,bearer:(r:FastifyRequest)=>string){
 app.post('/transport/v1/runs/:run_id/records/query',async req=>{
  const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {run_id:string}).run_id),body=recordQueryRequest.parse(req.body);z.object({}).strict().parse(req.query);
  const data=await a.db.withOwner(actor.owner,async tx=>{
   const account=await one<{status:string}>(tx,'SELECT status FROM p07.accounts WHERE id=$1',[actor.owner]);invariant(account?.status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能查询结果记录。',403);
   await tx.query("SELECT set_config('statement_timeout','5000',true)");return a.contracts.validate('RecordQueryResponse',await a.results.queryRecords(tx,actor,id,body),true);
  });return {request_id:req.id,data};
 });
}
