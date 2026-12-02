import {latestPaymentPoll,pollClock,paymentQueryDelayMs,PAYMENT_POLL,paymentPollError,DurablePaymentQueryFailure,type PaymentPollToken} from './payment-polling.js';
import type { Database,Transaction } from '../db/database.js';
import { one,insertRow } from '../db/database.js';
import { assertFence,cleanup,enqueue,type Job } from '../db/queue.js';
import { get,type Actor,type ContractRow,type OrderRow,type SessionRow,type TaskRow,type QuoteRow } from '../domain/models.js';
import type { CommerceService } from '../domain/commerce-service.js';
import type { Config } from '../shared/config.js';
import type { Body,Schema } from '../shared/contracts.js';
import { invariant,AppError } from '../shared/errors.js';
import { newId,sha256 } from '../shared/crypto.js';
import type { PlatformAdapter,Platforms,RefundFact } from './types.js';
import { decryptSubject } from './auth.js';
import { merchantReference } from './http.js';

function bodyOrigin(actor:Actor,order:OrderRow){return order.provider===actor.provider&&order.app_alias===actor.appAlias;}
interface Attempt {id:string;state:string;provider_order_ref:string|null;checkout_payload:Record<string,unknown>|null;}
interface RefundRow {id:string;order_id:string;merchant_refund_ref:string;amount_minor:number;amount_unit:string;status:string;reason:string;operation_id:string;}
export class PaymentService {
 constructor(readonly config:Config,readonly db:Database,readonly commerce:CommerceService,readonly platforms:Platforms){}
 adapter(order:Pick<OrderRow,'provider'|'app_alias'>):PlatformAdapter{const adapter=this.platforms.get(order.provider);
  invariant(adapter?.configured&&adapter.appAlias===order.app_alias,'PAYMENT_NOT_CONFIGURED','原支付平台通道尚未配置。',503);return adapter;}
 private async lockOrder(tx:Transaction,id:string){const initial=await get<OrderRow>(tx,'orders',id);
  const contract=await get<ContractRow>(tx,'processing_contracts',initial.contract_id);const task=await get<TaskRow>(tx,'tasks',contract.task_id,true);
  const session=await get<SessionRow>(tx,'agent_sessions',task.agent_session_id,true);const order=await get<OrderRow>(tx,'orders',id,true);return {order,session,task,contract};}
 private async assertCheckout(tx:Transaction,actor:Actor,context:Awaited<ReturnType<PaymentService['lockOrder']>>){
  const {order,session,contract,task}=context;
  invariant(bodyOrigin(actor,order),'ORIGIN_MISMATCH','请在原平台打开收银。',403);
  invariant(!order.retired_at&&!task.deleted_at&&session.status==='AWAITING_PAYMENT'&&session.cleanup_status==='NOT_REQUESTED'
   &&(session.idle_expires_at?.getTime()??Infinity)>Date.now()&&!['CONFIRMED','CLOSED','FAILED'].includes(order.payment_status)
   &&!order.reconciliation_required&&order.refunded_minor+order.refund_reserved_minor===0,'CHECKOUT_UNAVAILABLE','本次原订单只可核对，不能继续打开收银。',409);
  const quote=await get<QuoteRow>(tx,'quotes',order.quote_id);
  invariant(quote.contract_id===contract.id&&quote.provider===order.provider&&quote.app_alias===order.app_alias&&quote.sku_id===order.sku_id
   &&quote.amount_minor===order.amount_minor&&quote.amount_unit===order.amount_unit&&task.current_plan_id===contract.confirmed_plan_id
   &&task.current_source_set_id===contract.source_set_id&&task.goal_version===contract.goal_version,'QUOTE_STALE','原订单与当前确认范围或报价不符。',409);
  const plan=await get<{status:string}>(tx,'execution_plans',contract.confirmed_plan_id);invariant(plan.status==='CONFIRMED','PLAN_STALE','原执行方案已变化。',409);
  this.adapter(order);await this.commerce.assertRuntime(session,contract);await this.commerce.assertTradeAdmission(tx,actor,quote);return quote;
 }
 async checkout(actor:Actor,id:string,body:Body<'13'>):Promise<Schema['Data13']>{
  const queryRequired=():Schema['Data13']=>({order_id:id,provider:actor.provider,provider_checkout_payload:{query_required:true},expires_at:null});
  const prepared=await this.db.withOwner(actor.owner,async tx=>{
   const context=await this.lockOrder(tx,id),{order}=context;
   invariant(body.expected_channel===actor.provider&&bodyOrigin(actor,order),'ORIGIN_MISMATCH','请在原平台打开收银。',403);
   const account=await get<{status:string}>(tx,'accounts',actor.owner);invariant(account.status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能打开收银。',403);
   invariant(!order.retired_at,'ORIGINAL_ORDER_RETIRED','原单已停止新收银，请仅查询原付款和退款事实。',409);
   const old=await one<Attempt>(tx,'SELECT * FROM p07.payment_attempts WHERE order_id=$1 ORDER BY created_at DESC LIMIT 1',[id]);
   // Unknown original creates remain query-only, even if new-trade capability was disabled.
   if(old&&!old.checkout_payload)return {kind:'QUERY' as const,attempt:old};
   const quote=await this.assertCheckout(tx,actor,context);
   if(old?.checkout_payload){const adapter=this.adapter(order),payload=adapter.refreshCheckout?.(order,old.checkout_payload)??old.checkout_payload;
    await this.commerce.assertTradeAdmission(tx,actor,quote);
    return {kind:'PAYLOAD' as const,data:{order_id:id,provider:order.provider,provider_checkout_payload:payload,
     expires_at:new Date(Math.min(quote.expires_at.getTime(),Date.now()+(order.provider==='DOUYIN'?240000:900000))).toISOString()}};
   }
   const identity=await one<{subject_cipher_ref:string;subject_hash:string}>(tx,'SELECT subject_cipher_ref,subject_hash FROM p07.platform_identities WHERE id=$1 AND provider=$2 AND app_alias=$3',[actor.identity,order.provider,order.app_alias]);
   invariant(identity,'IDENTITY_UNAVAILABLE','支付登录身份已失效。',401);
   const buyer=decryptSubject(this.config.P07_IDENTITY_SECRET,identity.subject_cipher_ref,order.provider+'|'+order.app_alias+'|'+identity.subject_hash);
   const attempt:Attempt={id:newId(),state:'CREATING',provider_order_ref:null,checkout_payload:null};
   await insertRow(tx,'payment_attempts',{id:attempt.id,owner_id:actor.owner,order_id:id,provider:order.provider,merchant_reference:merchantReference(id),state:'CREATING'});
   await tx.query("UPDATE p07.orders SET payment_status='UNKNOWN',version=version+1,updated_at=now() WHERE id=$1",[id]);
   // Persist original-reference lookup before any external side effect; crashes never permit a blind create retry.
   const queryJob=await enqueue(tx,actor.owner,'PAYMENT_QUERY','payment-query:'+attempt.id,{order_id:id});
   await tx.query("UPDATE p07.jobs SET available_at=now()+interval '30 seconds' WHERE id=$1",[queryJob]);
   return {kind:'CREATE' as const,attempt,buyer};
  });
  if(prepared.kind==='PAYLOAD')return prepared.data;
  if(prepared.kind==='QUERY'){await this.reconcile(actor.owner,id);return queryRequired();}
  try{
   return await this.db.withOwner(actor.owner,async tx=>{
    const context=await this.lockOrder(tx,id),{order}=context;
    const attempt=await one<Attempt>(tx,'SELECT * FROM p07.payment_attempts WHERE id=$1 AND order_id=$2 FOR UPDATE',[prepared.attempt.id,id]);
    invariant(attempt?.state==='CREATING'&&!attempt.checkout_payload,'PAYMENT_QUERY_REQUIRED','原请求已有状态，请只查询原订单。',409);
    const quote=await this.assertCheckout(tx,actor,context);
    // The scope lock is retained through the bounded adapter call; release writes serialize after this observation.
    const result=await this.adapter(order).createPayment(order,prepared.buyer,this.config.P07_PUBLIC_URL+'/v1/p07/platform-events/'+order.provider);
    await tx.query("UPDATE p07.payment_attempts SET state='PENDING',provider_order_ref=$2,checkout_payload=$3,last_checked_at=now() WHERE id=$1",[attempt.id,result.providerReference,result.payload]);
    await tx.query("UPDATE p07.orders SET payment_status='PENDING',version=version+1,updated_at=now() WHERE id=$1 AND payment_status<>'CONFIRMED'",[id]);
    // Evidence can expire or be removed while an already-sent provider create is returning. Keep the original result, but expose no checkout data.
    try{await this.assertCheckout(tx,actor,context);}catch(error){if(error instanceof AppError)return queryRequired();throw error;}
    return {order_id:id,provider:order.provider,provider_checkout_payload:result.payload,expires_at:new Date(Math.min(quote.expires_at.getTime(),Date.now()+(order.provider==='DOUYIN'?240000:900000))).toISOString()};
   });
  }catch{
   await this.db.withOwner(actor.owner,async tx=>{await this.lockOrder(tx,id);
    await tx.query("UPDATE p07.payment_attempts SET state='UNKNOWN',last_checked_at=now() WHERE id=$1 AND state='CREATING'",[prepared.attempt.id]);
    await enqueue(tx,actor.owner,'PAYMENT_QUERY','payment-query:'+prepared.attempt.id,{order_id:id});});
   return queryRequired();
  }
 }
 async reconcile(owner:string,id:string,job?:Job):Promise<Schema['Order']>{
  const prepared=await this.db.withOwner(owner,async tx=>{
   if(job)await assertFence(tx,job);const order=await get<OrderRow&{created_at:Date}>(tx,'orders',id),attempt=await latestPaymentPoll(tx,id),now=await pollClock(tx);
   if(job&&(order.payment_status==='CONFIRMED'||!attempt)){await tx.query("UPDATE p07.jobs SET status='DONE',lease_until=NULL,lease_owner=NULL WHERE id=$1",[job.id]);return {order,skip:true,token:null};}
   const running=attempt?.query_inflight&&attempt.query_started_at&&attempt.query_started_at.getTime()+PAYMENT_POLL.inflight_ms>now;
   if(running){if(job)await tx.query("UPDATE p07.jobs SET status='DONE',lease_until=NULL,lease_owner=NULL WHERE id=$1",[job.id]);return {order,skip:true,token:null};}
   if(!attempt)return {order,skip:false,token:null};
   invariant(attempt.query_generation<Number.MAX_SAFE_INTEGER,'PAYMENT_POLL_INVALID','原单查询代次已超出范围。',503);const token:PaymentPollToken={attempt_id:attempt.id,generation:attempt.query_generation+1};
   await tx.query('UPDATE p07.payment_attempts SET query_generation=$2,query_inflight=true,query_started_at=$3,query_next_at=$4 WHERE id=$1',[attempt.id,token.generation,new Date(now),new Date(now+PAYMENT_POLL.inflight_ms)]);return {order,skip:false,token};
  });
  if(prepared.skip){if(job)return this.commerce.orderView(prepared.order);return this.db.withOwner(owner,async tx=>this.commerce.currentOrderView(tx,{owner,identity:'',provider:prepared.order.provider,appAlias:prepared.order.app_alias},await get<OrderRow>(tx,'orders',id)));}
  try{
   const fact=await this.adapter(prepared.order).queryPayment(id);
   return await this.db.withOwner(owner,async tx=>{const {order:current}=await this.lockOrder(tx,id);if(job)await assertFence(tx,job);
    const attempt=prepared.token?await latestPaymentPoll(tx,id):undefined,owns=!prepared.token||attempt?.id===prepared.token.attempt_id&&attempt.query_generation===prepared.token.generation;
    // Older negative observations never overwrite a newer query, create, callback or confirmed payment.
    const ignore=fact.status!=='CONFIRMED'&&(!owns||current.version!==prepared.order.version||current.payment_status==='CONFIRMED');
    if(!ignore)await this.commerce.applyPayment(tx,{owner,identity:'',provider:current.provider,appAlias:current.app_alias},current,fact);
    if(attempt&&owns){const now=await pollClock(tx),next=new Date(now+paymentQueryDelayMs(prepared.order.created_at.getTime(),0,now));
     if(!ignore)await tx.query('UPDATE p07.payment_attempts SET state=$2,provider_order_ref=$3,last_checked_at=$4 WHERE id=$1',[attempt.id,fact.status,fact.providerReference,new Date(now)]);
     await tx.query('UPDATE p07.payment_attempts SET query_inflight=false,query_finished_at=$2,query_next_at=$3,query_failures=0,query_error_code=NULL WHERE id=$1',[attempt.id,new Date(now),next]);
    }
    const view=await this.commerce.currentOrderView(tx,{owner,identity:'',provider:current.provider,appAlias:current.app_alias},await get<OrderRow>(tx,'orders',id));
    if(job)await tx.query("UPDATE p07.jobs SET status='DONE',lease_until=NULL,lease_owner=NULL,last_error_code=NULL WHERE id=$1",[job.id]);return view;
   });
  }catch(error){
   if(!prepared.token||error instanceof AppError&&error.code==='WORKER_FENCE_LOST')throw error;
   const saved=await this.db.withOwner(owner,async tx=>{const {order}=await this.lockOrder(tx,id);if(job)await assertFence(tx,job);const attempt=await latestPaymentPoll(tx,id);if(!attempt||attempt.id!==prepared.token!.attempt_id||attempt.query_generation!==prepared.token!.generation||order.payment_status==='CONFIRMED'){
    if(attempt?.id===prepared.token!.attempt_id&&attempt.query_generation===prepared.token!.generation)await tx.query('UPDATE p07.payment_attempts SET query_inflight=false,query_finished_at=clock_timestamp() WHERE id=$1',[attempt.id]);
    if(job)await tx.query("UPDATE p07.jobs SET status='DONE',lease_until=NULL,lease_owner=NULL,last_error_code='PAYMENT_QUERY_SUPERSEDED' WHERE id=$1",[job.id]);return {deferred:false,order};}
    const now=await pollClock(tx),failures=Math.min(PAYMENT_POLL.max_failures,attempt.query_failures+1),next=new Date(now+paymentQueryDelayMs(prepared.order.created_at.getTime(),failures,now));
    await tx.query('UPDATE p07.payment_attempts SET query_inflight=false,query_finished_at=$2,query_next_at=$3,query_failures=$4,query_error_code=$5 WHERE id=$1',[attempt.id,new Date(now),next,failures,paymentPollError(error)]);
    if(job)await tx.query("UPDATE p07.jobs SET status='DONE',lease_until=NULL,lease_owner=NULL,last_error_code='PAYMENT_QUERY_DEFERRED' WHERE id=$1",[job.id]);return {deferred:true,order};
   });
   if(saved.deferred)throw new DurablePaymentQueryFailure(error);if(job)return this.commerce.orderView(saved.order);return this.db.withOwner(owner,async tx=>{const current=await get<OrderRow>(tx,'orders',id);return this.commerce.currentOrderView(tx,{owner,identity:'',provider:current.provider,appAlias:current.app_alias},current);});
  }
 }
 async notify(provider:Schema['Provider'],raw:Buffer,headers:Record<string,string|undefined>):Promise<void>{
  const adapter=this.platforms.get(provider);invariant(adapter,'PAYMENT_NOT_CONFIGURED','回调通道未配置。',503);
  const event=await adapter.verifyEvent(raw,headers);
  const match=(await this.db.pool.query<{owner_id:string;order_id:string}>('SELECT * FROM p07.find_payment_order($1,$2)',[provider,event.merchantReference])).rows[0];
  invariant(match,'UNKNOWN_PLATFORM_ORDER','原订单引用无效。',404);
  await this.db.withOwner(match.owner_id,async tx=>{
   const locked=await this.lockOrder(tx,match.order_id);
   const inserted=await tx.query(`INSERT INTO p07.platform_events(id,owner_id,provider,provider_event_key,order_id,event_kind,verified_at,event_summary)
    VALUES($1,$2,$3,$4,$5,$6,now(),$7) ON CONFLICT(provider,provider_event_key) DO NOTHING RETURNING id`,
    [newId(),match.owner_id,provider,event.eventKey,match.order_id,event.kind,{raw_sha256:sha256(raw),kind:event.kind}]);
   if(!inserted.rowCount)return;
   if(event.kind==='PAYMENT')await enqueue(tx,match.owner_id,'PAYMENT_QUERY','platform-event:'+provider+':'+event.eventKey,{order_id:match.order_id});
   else{
    const own=event.refundReference?await one(tx,'SELECT id FROM p07.refunds WHERE order_id=$1 AND($2=merchant_refund_ref OR $2=\'p07_\'||replace(merchant_refund_ref,\'-\',\'\') OR $2=provider_refund_ref)',[match.order_id,event.refundReference]):null;
    if(!own){
     await tx.query("UPDATE p07.orders SET reconciliation_required=true,refund_status='UNKNOWN',version=version+1,updated_at=now() WHERE id=$1",[match.order_id]);
     await tx.query('UPDATE p07.entitlement_grants SET revoked_at=coalesce(revoked_at,now()) WHERE order_id=$1',[match.order_id]);
     await tx.query("UPDATE p07.runs SET execution_status='CANCELED',cancel_requested_at=now(),finished_at=now(),version=version+1 WHERE contract_id=$1 AND execution_status IN('QUEUED','RUNNING')",[locked.order.contract_id]);
     if(!['CLOSED','RELEASING_RUNTIME','FAILED','CANCELED','INITIALIZATION_FAILED'].includes(locked.session.status)){
      await tx.query("UPDATE p07.agent_sessions SET status='CANCELED' WHERE id=$1",[locked.session.id]);await cleanup(tx,match.owner_id,locked.session);
     }
    }
    const refunds=(await tx.query<{id:string}>(txTextRefunds,[match.order_id])).rows;
    for(const refund of refunds)await enqueue(tx,match.owner_id,'REFUND_QUERY','platform-event:'+event.eventKey+':'+refund.id,{refund_id:refund.id});
   }
  });
 }
 async refund(job:Job,queryOnly=false):Promise<void>{
  const id=job.payload.refund_id;invariant(id,'REFUND_SCOPE_MISSING','退款任务引用缺失。',503);
  const state=await this.db.withOwner(job.owner_id,async tx=>{
   await assertFence(tx,job);const initial=await one<RefundRow>(tx,'SELECT * FROM p07.refunds WHERE id=$1',[id]);invariant(initial,'REFUND_NOT_FOUND','退款记录不存在。',404);
   const {order}=await this.lockOrder(tx,initial.order_id);const refund=(await one<RefundRow>(tx,'SELECT * FROM p07.refunds WHERE id=$1 FOR UPDATE',[id]))!;
   if(refund.status==='SUCCEEDED'||refund.status==='FAILED')return null;
   const create=refund.status==='REQUESTED'&&!queryOnly;
   if(create)await tx.query("UPDATE p07.refunds SET status='PROCESSING',last_checked_at=now() WHERE id=$1",[id]);
   return {order,refund,create};
  });if(!state)return;
  let fact:RefundFact;
  try{const adapter=this.adapter(state.order);fact=state.create?await adapter.refund(state.order,state.refund.merchant_refund_ref,state.refund.amount_minor,state.refund.reason):
   await adapter.queryRefund(state.order,state.refund.merchant_refund_ref);}
  catch{await this.db.withOwner(job.owner_id,async tx=>{await assertFence(tx,job);await tx.query("UPDATE p07.refunds SET status='UNKNOWN',last_checked_at=now() WHERE id=$1",[id]);
   await tx.query("UPDATE p07.orders SET refund_status='UNKNOWN',version=version+1,updated_at=now() WHERE id=$1",[state.order.id]);});return;}
  await this.db.withOwner(job.owner_id,async tx=>{
   const {order}=await this.lockOrder(tx,state.order.id);await assertFence(tx,job);
   const refund=(await one<RefundRow>(tx,'SELECT * FROM p07.refunds WHERE id=$1 FOR UPDATE',[id]))!;
   invariant(fact.amountMinor===refund.amount_minor&&fact.amountUnit===refund.amount_unit&&fact.factKey===merchantReference(refund.merchant_refund_ref),
    'REFUND_FACT_MISMATCH','原平台退款金额、单位或原请求引用不符。',409);
   if(refund.status==='SUCCEEDED')return;
   if(fact.status==='SUCCEEDED'){
    const inserted=await tx.query(`INSERT INTO p07.payment_ledger(id,owner_id,order_id,provider,provider_fact_key,kind,amount_minor,amount_unit,fact_at)
     VALUES($1,$2,$3,$4,$5,'REFUND',$6,$7,now()) ON CONFLICT(provider,provider_fact_key,kind) DO NOTHING RETURNING id`,
    [newId(),job.owner_id,order.id,order.provider,fact.factKey,fact.amountMinor,fact.amountUnit]);
    invariant(inserted.rowCount,'REFUND_FACT_REUSED','退款事实已关联其他处理，请核对原订单。',409);
    await tx.query("UPDATE p07.orders SET refunded_minor=refunded_minor+$2,refund_reserved_minor=refund_reserved_minor-$2,refund_status='SUCCEEDED',version=version+1,updated_at=now() WHERE id=$1",[order.id,refund.amount_minor]);
    await tx.query("UPDATE p07.operations SET status='SUCCEEDED',resource_ref=$2,finished_at=now() WHERE id=$1",[refund.operation_id,{id:refund.id,kind:'REFUND'}]);
   }else if(fact.status==='FAILED'){
    await tx.query("UPDATE p07.orders SET refund_reserved_minor=refund_reserved_minor-$2,refund_status='FAILED',version=version+1,updated_at=now() WHERE id=$1",[order.id,refund.amount_minor]);
    await tx.query("UPDATE p07.operations SET status='FAILED',error_code='PROVIDER_REFUND_FAILED',finished_at=now() WHERE id=$1",[refund.operation_id]);
   }else await tx.query('UPDATE p07.orders SET refund_status=$2,version=version+1,updated_at=now() WHERE id=$1',[order.id,fact.status]);
   await tx.query('UPDATE p07.refunds SET status=$2,provider_refund_ref=$3,last_checked_at=now() WHERE id=$1',[refund.id,fact.status,fact.providerReference]);
  });
 }
 async process(job:Job):Promise<void>{
  if(job.kind==='PAYMENT_QUERY'){try{await this.reconcile(job.owner_id,job.payload.order_id!,job);}catch(error){if(!(error instanceof DurablePaymentQueryFailure))throw error;}return;}
  else if(job.kind==='REFUND'||job.kind==='REFUND_QUERY')await this.refund(job,job.kind==='REFUND_QUERY');
  else invariant(false,'PAYMENT_JOB_INVALID','资金任务类型无效。',503);
  await this.db.withOwner(job.owner_id,async tx=>{await assertFence(tx,job);await tx.query("UPDATE p07.jobs SET status='DONE',lease_until=NULL,lease_owner=NULL WHERE id=$1",[job.id]);});
 }
}
const txTextRefunds="SELECT id FROM p07.refunds WHERE order_id=$1 AND status IN('REQUESTED','PROCESSING','UNKNOWN')";
