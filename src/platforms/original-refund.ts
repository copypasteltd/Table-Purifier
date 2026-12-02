import {z} from 'zod';
import {readRefundSummary,syncRefundSummary} from '../domain/refund-summary.js';
import type {Transaction} from '../db/database.js';
import {one,insertRow} from '../db/database.js';
import {assertFence,type Job} from '../db/queue.js';
import {REFUND_POLL,refundQueryDelayMs,refundPollError,type RefundPollRow} from './refund-polling.js';
import type {RefundFact} from './types.js';
import type {PaymentService} from './payments.js';
import {invariant,AppError} from '../shared/errors.js';
import {merchantReference} from './http.js';
import {newId,contentHash} from '../shared/crypto.js';
const refundFact=z.object({status:z.enum(['PROCESSING','UNKNOWN','FAILED','SUCCEEDED']),providerReference:z.string().max(2000).nullable(),amountMinor:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),amountUnit:z.string().min(1).max(200),factKey:z.string().min(1).max(200)}).strict();
interface RefundRow extends RefundPollRow {provider:string;merchant_refund_ref:string;provider_refund_ref:string|null;amount_minor:number;amount_unit:string;reason:string;operation_id:string|null;}
async function done(tx:Transaction,job:Job,code:string|null=null){await tx.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL,last_error_code=$2 WHERE id=$1",[job.id,code]);}
async function clock(tx:Transaction){return (await one<{at:Date}>(tx,'SELECT clock_timestamp() at'))!.at.getTime();}
/** Exact original request only. An uncertain submit can never re-enter adapter.refund. */
export async function executeOriginalRefund(service:PaymentService,job:Job,queryOnly:boolean):Promise<void>{
 const id=job.payload.refund_id;invariant(id,'REFUND_SCOPE_MISSING','退款任务引用缺失。',503);
 const prepared=await service.db.withOwner(job.owner_id,async tx=>{
  const initial=await one<RefundRow>(tx,'SELECT * FROM p07.refunds WHERE id=$1',[id]);invariant(initial,'REFUND_NOT_FOUND','退款记录不存在。',404);
  const {order}=await service.lockOriginalOrder(tx,initial.order_id);await assertFence(tx,job);const refund=(await one<RefundRow>(tx,'SELECT * FROM p07.refunds WHERE id=$1 FOR UPDATE',[id]))!;
  invariant(refund.provider===order.provider&&refund.amount_unit===order.amount_unit&&refund.amount_minor>0&&refund.amount_minor<=order.amount_minor,'REFUND_FACT_MISMATCH','原退款请求的渠道、金额或单位不符。',409);
  if(['SUCCEEDED','FAILED'].includes(refund.status)||queryOnly&&refund.status==='REQUESTED'&&!refund.submit_started_at){await done(tx,job);return null;}
  const now=await clock(tx);if(refund.query_inflight&&refund.query_started_at&&refund.query_started_at.getTime()+REFUND_POLL.inflight_ms>now){await done(tx,job);return null;}
  invariant(refund.query_generation<Number.MAX_SAFE_INTEGER,'REFUND_POLL_INVALID','原退款查询代次已超出范围。',503);
  const create=!queryOnly&&refund.status==='REQUESTED'&&!refund.submit_started_at,generation=refund.query_generation+1;
  const before=create?await readRefundSummary(tx,order.id):null;
  if(create&&(before?.summary.reconciliation_required||order.reconciliation_required||order.payment_status!=='CONFIRMED'||order.refund_reserved_minor<refund.amount_minor||await one(tx,"SELECT id FROM p07.runs WHERE contract_id=$1 AND execution_status IN('QUEUED','RUNNING') LIMIT 1",[order.contract_id]))){if(before&&!before.summary.consistent)await syncRefundSummary(tx,order.id);await done(tx,job,'REFUND_RECONCILIATION_REQUIRED');return null;}
  await tx.query("UPDATE p07.refunds SET submit_started_at=CASE WHEN $2 THEN coalesce(submit_started_at,$4) ELSE submit_started_at END,status=CASE WHEN $2 THEN 'PROCESSING' ELSE status END,query_generation=$3,query_inflight=true,query_started_at=$4,query_next_at=$5 WHERE id=$1",[id,create,generation,new Date(now),new Date(now+REFUND_POLL.inflight_ms)]);
  await syncRefundSummary(tx,order.id);return {order,refund,create,generation};
 });if(!prepared)return;
 const finishFailure=async(error:unknown)=>service.db.withOwner(job.owner_id,async tx=>{
  await service.lockOriginalOrder(tx,prepared.order.id);await assertFence(tx,job);const current=(await one<RefundRow>(tx,'SELECT * FROM p07.refunds WHERE id=$1 FOR UPDATE',[id]))!;
  if(current.query_generation!==prepared.generation||['SUCCEEDED','FAILED'].includes(current.status)){await done(tx,job,'REFUND_QUERY_SUPERSEDED');return;}
  const now=await clock(tx),failures=Math.min(REFUND_POLL.max_failures,current.query_failures+1);
  // A transport error is not a verified negative refund fact. Preserve both status and reservation.
  await tx.query("UPDATE p07.refunds SET status=CASE WHEN $2 THEN 'UNKNOWN' ELSE status END,query_inflight=false,query_finished_at=$3,query_next_at=$4,query_failures=$5,query_error_code=$6 WHERE id=$1",[id,prepared.create,new Date(now),new Date(now+refundQueryDelayMs(current.created_at.getTime(),failures,now)),failures,refundPollError(error)]);
  if(error instanceof AppError&&['REFUND_RESERVATION_INVALID','REFUND_FACT_REUSED'].includes(error.code)){await tx.query("UPDATE p07.orders SET reconciliation_required=true,refund_status='UNKNOWN',version=version+1,updated_at=clock_timestamp() WHERE id=$1",[prepared.order.id]);await tx.query('UPDATE p07.entitlement_grants SET revoked_at=coalesce(revoked_at,clock_timestamp()) WHERE order_id=$1',[prepared.order.id]);}
  else if(prepared.create)await tx.query("UPDATE p07.orders SET refund_status='UNKNOWN',version=version+1,updated_at=clock_timestamp() WHERE id=$1",[prepared.order.id]);await syncRefundSummary(tx,prepared.order.id);await done(tx,job,'REFUND_QUERY_DEFERRED');
 });
 let fact:RefundFact;try{const adapter=service.adapter(prepared.order);fact=prepared.create?await adapter.refund(prepared.order,prepared.refund.merchant_refund_ref,prepared.refund.amount_minor,prepared.refund.reason):await adapter.queryRefund(prepared.order,prepared.refund.merchant_refund_ref);}catch(error){await finishFailure(error);return;}
 // Validate outside the publication transaction so a rejected fact retains its original reservation and retry scope.
 const parsed=refundFact.safeParse(fact);if(!parsed.success||parsed.data.amountMinor!==prepared.refund.amount_minor||parsed.data.amountUnit!==prepared.refund.amount_unit||parsed.data.factKey!==merchantReference(prepared.refund.merchant_refund_ref)){await finishFailure(new AppError('REFUND_FACT_MISMATCH',409,'原退款回执范围不符。'));return;}fact=parsed.data;
 try{await service.db.withOwner(job.owner_id,async tx=>{
  const {order}=await service.lockOriginalOrder(tx,prepared.order.id);await assertFence(tx,job);const current=(await one<RefundRow>(tx,'SELECT * FROM p07.refunds WHERE id=$1 FOR UPDATE',[id]))!,owns=current.query_generation===prepared.generation;
  if(current.status==='SUCCEEDED'){await syncRefundSummary(tx,order.id);await done(tx,job,'REFUND_QUERY_SUPERSEDED');return;}
  if(current.status==='FAILED'){
   if(fact.status==='SUCCEEDED'){
    // The previously released reservation may already be reused. Retain contradictory positive evidence, never subtract it twice.
    await insertRow(tx,'audit_events',{id:newId(),owner_id:job.owner_id,actor_kind:'WORKER',actor_ref:contentHash(job.lease_owner),action:'REFUND_TERMINAL_CONTRADICTION',resource_kind:'REFUND',resource_id:id,request_id:job.id,details:{protocol:REFUND_POLL.protocol,refund_id:id,order_id:order.id,observed_status:'SUCCEEDED',fact_sha256:contentHash(fact)}});
    await tx.query("UPDATE p07.orders SET reconciliation_required=true,refund_status='UNKNOWN',version=version+1,updated_at=clock_timestamp() WHERE id=$1",[order.id]);await tx.query('UPDATE p07.entitlement_grants SET revoked_at=coalesce(revoked_at,clock_timestamp()) WHERE order_id=$1',[order.id]);
   }await done(tx,job,'REFUND_QUERY_SUPERSEDED');return;
  }
  if(!owns&&fact.status!=='SUCCEEDED'){await done(tx,job,'REFUND_QUERY_SUPERSEDED');return;}
  if(fact.status==='SUCCEEDED'||fact.status==='FAILED')invariant((await readRefundSummary(tx,order.id)).summary.consistent,'REFUND_RESERVATION_INVALID','原退款请求、账本或占额需要核对，不能直接结算。',409);
  if(fact.status==='SUCCEEDED'){
   invariant(order.refund_reserved_minor>=current.amount_minor,'REFUND_RESERVATION_INVALID','原退款占额不可核对，请核对原订单。',409);
   const prior=await one<{owner_id:string;order_id:string;amount_minor:number;amount_unit:string}>(tx,"SELECT owner_id,order_id,amount_minor,amount_unit FROM p07.payment_ledger WHERE provider=$1 AND provider_fact_key=$2 AND kind='REFUND'",[order.provider,fact.factKey]);
   invariant(!prior,'REFUND_FACT_REUSED','退款事实已有入账，不能重复释放占额。',409);
   await insertRow(tx,'payment_ledger',{id:newId(),owner_id:job.owner_id,order_id:order.id,provider:order.provider,provider_fact_key:fact.factKey,kind:'REFUND',amount_minor:fact.amountMinor,amount_unit:fact.amountUnit,fact_at:new Date()});
   await tx.query("UPDATE p07.orders SET refunded_minor=refunded_minor+$2,refund_reserved_minor=refund_reserved_minor-$2,refund_status='SUCCEEDED',version=version+1,updated_at=clock_timestamp() WHERE id=$1",[order.id,current.amount_minor]);
   await tx.query("UPDATE p07.operations SET status='SUCCEEDED',resource_ref=$2,finished_at=clock_timestamp() WHERE id=$1",[current.operation_id,{id,kind:'REFUND'}]);
  }else if(fact.status==='FAILED'){
   invariant(order.refund_reserved_minor>=current.amount_minor,'REFUND_RESERVATION_INVALID','原退款占额不可核对。',409);
   await tx.query("UPDATE p07.orders SET refund_reserved_minor=refund_reserved_minor-$2,refund_status='FAILED',version=version+1,updated_at=clock_timestamp() WHERE id=$1",[order.id,current.amount_minor]);await tx.query("UPDATE p07.operations SET status='FAILED',error_code='PROVIDER_REFUND_FAILED',finished_at=clock_timestamp() WHERE id=$1",[current.operation_id]);
  }else await tx.query('UPDATE p07.orders SET refund_status=$2,version=version+1,updated_at=clock_timestamp() WHERE id=$1',[order.id,fact.status]);
  const now=await clock(tx);await tx.query('UPDATE p07.refunds SET status=$2,provider_refund_ref=$3,last_checked_at=$4,query_inflight=false,query_finished_at=$4,query_next_at=$5,query_failures=0,query_error_code=NULL WHERE id=$1',[id,fact.status,fact.providerReference,new Date(now),new Date(now+refundQueryDelayMs(current.created_at.getTime(),0,now))]);await syncRefundSummary(tx,order.id);await done(tx,job);
 });}catch(error){if(error instanceof AppError&&['REFUND_RESERVATION_INVALID','REFUND_FACT_REUSED'].includes(error.code)){await finishFailure(error);return;}throw error;}
}
