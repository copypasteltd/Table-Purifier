import {z} from 'zod';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Application} from '../application.js';
import {orderReconfirmSchema} from '../shared/order-recovery.js';
import {recoveryView,reconfirmOrder} from '../domain/order-expiry.js';
import {idempotent} from '../db/idempotency.js';
import {intentDigest} from '../shared/request-recovery.js';
import {one} from '../db/database.js';
import {get,type OrderRow} from '../domain/models.js';
import {invariant} from '../shared/errors.js';
export function registerOrderRecoveryRoutes(app:FastifyInstance,a:Application,bearer:(r:FastifyRequest)=>string){
 app.get('/transport/v1/orders/:order_id/recovery',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {order_id:string}).order_id);z.object({}).strict().parse(req.query);
  return {request_id:req.id,data:await a.db.withOwner(actor.owner,async tx=>{const account=await one<{status:string}>(tx,'SELECT status FROM p07.accounts WHERE id=$1',[actor.owner]);invariant(account&&['ACTIVE','DELETION_PENDING'].includes(account.status),'ACCOUNT_UNAVAILABLE','当前账号不能读取原单恢复凭据。',403);return recoveryView(a.commerce,tx,actor,id);})};
 });
 app.post('/transport/v1/orders/:order_id/reconfirm',async req=>{const actor=await a.auth.authenticate(bearer(req)),id=z.uuid().parse((req.params as {order_id:string}).order_id),body=orderReconfirmSchema.parse(req.body),key=String(req.headers['idempotency-key']??'');z.object({}).strict().parse(req.query);
  const data=await a.db.withOwner(actor.owner,async tx=>{const account=await get<{status:string}>(tx,'accounts',actor.owner);invariant(account.status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能重新确认交易。',403);const order=await get<OrderRow>(tx,'orders',id);invariant(order.provider===actor.provider&&order.app_alias===actor.appAlias,'ORIGIN_MISMATCH','请在原平台核对订单。',403);const linked=await one<{agent_session_id:string}>(tx,'SELECT t.agent_session_id FROM p07.orders o JOIN p07.processing_contracts c ON c.id=o.contract_id AND c.owner_id=o.owner_id JOIN p07.tasks t ON t.id=c.task_id AND t.owner_id=c.owner_id WHERE o.id=$1',[id]);
   return idempotent(tx,actor.owner,'transport:order-reconfirm:'+id,key,body,()=>reconfirmOrder(a.commerce,tx,actor,id,body),linked?.agent_session_id,{method:'POST',path:req.url,sha256:intentDigest('POST',req.url,body,key),payload:body});
  });return {request_id:req.id,data};
 });
}
