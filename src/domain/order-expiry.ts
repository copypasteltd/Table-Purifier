import type {Transaction} from '../db/database.js';
import {one} from '../db/database.js';
import {cleanup,operation} from '../db/queue.js';
import {get,type Actor,type ContractRow,type OrderRow,type QuoteRow,type SessionRow,type TaskRow} from './models.js';
import type {CommerceService} from './commerce-service.js';
import {orderRecoveryDecision,orderRecoverySchema,type OrderReconfirm} from '../shared/order-recovery.js';
import {assertVersion,invariant} from '../shared/errors.js';
import {newId} from '../shared/crypto.js';
export async function recoveryView(commerce:CommerceService,tx:Transaction,actor:Actor,id:string){
 const order=await get<OrderRow>(tx,'orders',id);invariant(order.provider===actor.provider&&order.app_alias===actor.appAlias,'ORIGIN_MISMATCH','请在原平台核对订单。',403);
 const contract=await get<ContractRow>(tx,'processing_contracts',order.contract_id),task=await get<TaskRow>(tx,'tasks',contract.task_id),session=await get<SessionRow>(tx,'agent_sessions',task.agent_session_id),quote=await get<QuoteRow>(tx,'quotes',order.quote_id);
 const attempts=(await one<{n:number}>(tx,'SELECT count(*)::integer n FROM p07.payment_attempts WHERE order_id=$1',[id]))!.n,run=await one(tx,'SELECT id FROM p07.runs WHERE contract_id=$1 LIMIT 1',[contract.id]);
 const decision=orderRecoveryDecision({quoteExpired:quote.expires_at.getTime()<=Date.now(),runtimeLive:!task.deleted_at&&session.status==='AWAITING_PAYMENT'&&session.cleanup_status==='NOT_REQUESTED'&&(session.idle_expires_at?.getTime()??0)>Date.now(),scopeMatches:task.current_plan_id===contract.confirmed_plan_id&&task.current_source_set_id===contract.source_set_id&&task.goal_version===contract.goal_version,retired:!!order.retired_at,payment:order.payment_status,refundedOrReserved:order.refunded_minor+order.refund_reserved_minor>0,reconciliation:!!order.reconciliation_required,attempts,closureFresh:!!order.closure_fact_sha256&&!!order.closure_observed_at&&order.closure_observed_at.getTime()<=Date.now()&&order.closure_observed_at.getTime()>Date.now()-60000,hasRun:!!run});
 return orderRecoverySchema.parse({protocol:'P07-ORDER-RECOVERY-1',order_id:id,order_version:order.version,task_version:task.version,session_version:session.version,quote_expires_at:quote.expires_at.toISOString(),idle_expires_at:session.idle_expires_at?.toISOString()??null,...decision,remote_close_supported:false,unknown_is_unpaid:false});
}
export async function reconfirmOrder(commerce:CommerceService,tx:Transaction,actor:Actor,id:string,body:OrderReconfirm){
 invariant((await get<{status:string}>(tx,'accounts',actor.owner)).status==='ACTIVE','ACCOUNT_UNAVAILABLE','当前账号不能重新确认交易。',403);
 const initial=await get<OrderRow>(tx,'orders',id),contract=await get<ContractRow>(tx,'processing_contracts',initial.contract_id),task=await get<TaskRow>(tx,'tasks',contract.task_id,true),session=await get<SessionRow>(tx,'agent_sessions',task.agent_session_id,true),order=await get<OrderRow>(tx,'orders',id,true);
 assertVersion(order.version,body.expected_order_version,'version');assertVersion(task.version,body.expected_task_version,'task_version');assertVersion(session.version,body.expected_session_version,'session_version');
 invariant(body.confirm===true,'EXPLICIT_CONFIRMATION_REQUIRED','请明确确认旧单只查、重新分析并重核费用。',409);
 const state=await recoveryView(commerce,tx,actor,id);invariant(state.can_reconfirm,'ORIGINAL_ORDER_QUERY_REQUIRED','原单尚未明确关单或无法安全恢复，请先查询原订单；未知不当未付。',409);
 const op=await operation(tx,actor.owner,'ADJUST',task.id);
 await tx.query('UPDATE p07.orders SET retired_at=now(),retirement_operation_id=$2,version=version+1,updated_at=now() WHERE id=$1',[id,op]);
 const revised=await commerce.tasks.reviseRetiredOrder(tx,actor,task.id,id,op);
 await tx.query('UPDATE p07.entitlement_grants SET revoked_at=coalesce(revoked_at,now()) WHERE order_id=$1',[id]);
 return {order_id:id,task_id:task.id,session_id:session.id,operation_id:revised.operation.operation_id,old_order_reused:false as const,batch_started:false as const};
}
/** Existing task/session/order locks serialize this with payment facts and production. One original refund reservation only. */
export async function settleUnfulfilledOrder(commerce:CommerceService,tx:Transaction,actor:Actor,id:string,reason='原任务已停止或确认范围已变，原订单实付退回。'){
 const initial=await get<OrderRow>(tx,'orders',id),contract=await get<ContractRow>(tx,'processing_contracts',initial.contract_id),task=await get<TaskRow>(tx,'tasks',contract.task_id,true),session=await get<SessionRow>(tx,'agent_sessions',task.agent_session_id,true),order=await get<OrderRow>(tx,'orders',id,true);
 invariant(order.provider===actor.provider&&order.app_alias===actor.appAlias,'ORIGIN_MISMATCH','只能处置原支付平台的实付。',403);
 const protectedResult=await one(tx,'SELECT v.id FROM p07.result_versions v JOIN p07.runs r ON r.id=v.run_id AND r.owner_id=v.owner_id WHERE r.contract_id=$1 LIMIT 1',[contract.id]),active=await one(tx,"SELECT id FROM p07.runs WHERE contract_id=$1 AND execution_status IN('QUEUED','RUNNING') LIMIT 1",[contract.id]);
 const live=!order.retired_at&&!task.deleted_at&&session.status==='AWAITING_PAYMENT'&&session.cleanup_status==='NOT_REQUESTED'&&(session.idle_expires_at?.getTime()??0)>Date.now()&&task.current_plan_id===contract.confirmed_plan_id&&task.current_source_set_id===contract.source_set_id&&task.goal_version===contract.goal_version;
 if(protectedResult||active||live)return;
 await tx.query('UPDATE p07.entitlement_grants SET revoked_at=coalesce(revoked_at,now()) WHERE order_id=$1',[id]);
 const remaining=order.amount_minor-order.refunded_minor-order.refund_reserved_minor;
 if(order.payment_status!=='CONFIRMED'||order.reconciliation_required||remaining<=0||order.late_refund_reference)return;
 const reference=newId();await tx.query('UPDATE p07.orders SET late_refund_reference=$2 WHERE id=$1',[id,reference]);
 await commerce.requestRefund(tx,actor,id,{reason,operation_reference:reference,amount_minor:remaining});
}
export async function expireIdleSession(commerce:CommerceService,tx:Transaction,owner:string,id:string){
 const initial=await get<SessionRow>(tx,'agent_sessions',id);if(initial.task_id)await get<TaskRow>(tx,'tasks',initial.task_id,true);const session=await get<SessionRow>(tx,'agent_sessions',id,true);
 if(!['READY_FOR_INPUT','INPUT_RECEIVED','WAITING_CONFIRMATION','QUOTABLE','AWAITING_PAYMENT'].includes(session.status)||!session.idle_expires_at||session.idle_expires_at.getTime()>Date.now())return;
 const active=session.task_id?await one(tx,"SELECT id FROM p07.runs WHERE task_id=$1 AND execution_status IN('QUEUED','RUNNING')",[session.task_id]):null;if(active)return;
 await tx.query("UPDATE p07.agent_sessions SET status='CANCELED' WHERE id=$1",[id]);await cleanup(tx,owner,session);
 if(session.task_id){const orders=(await tx.query<OrderRow>("SELECT o.* FROM p07.orders o JOIN p07.processing_contracts c ON c.id=o.contract_id AND c.owner_id=o.owner_id WHERE c.task_id=$1 AND o.payment_status='CONFIRMED' AND NOT EXISTS(SELECT 1 FROM p07.result_versions v JOIN p07.runs r ON r.id=v.run_id AND r.owner_id=v.owner_id WHERE r.contract_id=c.id) ORDER BY o.id FOR UPDATE OF o",[session.task_id])).rows;
  for(const order of orders)await settleUnfulfilledOrder(commerce,tx,{owner,identity:'',provider:order.provider,appAlias:order.app_alias},order.id,'任务等待已到期，已核实原实付但没有启动生产或结果，退回原单位剩余金额。');
 }
}
