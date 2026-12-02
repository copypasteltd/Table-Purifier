import type {Transaction} from '../db/database.js';
import {one} from '../db/database.js';
import {enqueue} from '../db/queue.js';
import {AppError,invariant} from '../shared/errors.js';
import {newId} from '../shared/crypto.js';
export const PAYMENT_POLL={protocol:'P07-ORIGINAL-PAYMENT-POLL-1',recent_ms:86400000,recent_interval_ms:30000,historical_interval_ms:3600000,max_failure_delay_ms:21600000,inflight_ms:90000,max_failures:16} as const;
export function paymentQueryDelayMs(createdAt:number,failures:number,now:number):number{
 invariant(Number.isFinite(createdAt)&&Number.isFinite(now)&&Number.isSafeInteger(failures)&&failures>=0&&failures<=PAYMENT_POLL.max_failures,'PAYMENT_POLL_INVALID','原单查询调度参数无效。',503);
 const base=createdAt>now-PAYMENT_POLL.recent_ms?PAYMENT_POLL.recent_interval_ms:PAYMENT_POLL.historical_interval_ms;
 return Math.min(PAYMENT_POLL.max_failure_delay_ms,base*2**Math.max(0,failures-1));
}
export interface PaymentPollRow {id:string;query_generation:number;query_inflight:boolean;query_started_at:Date|null;query_finished_at:Date|null;query_next_at:Date|null;query_failures:number;last_checked_at:Date|null;created_at:Date;}
export interface PaymentPollToken {attempt_id:string;generation:number;}
export async function latestPaymentPoll(tx:Transaction,orderId:string):Promise<PaymentPollRow|undefined>{return one<PaymentPollRow>(tx,'SELECT * FROM p07.payment_attempts WHERE order_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE',[orderId]);}
export async function pollClock(tx:Transaction):Promise<number>{return (await one<{at:Date}>(tx,'SELECT clock_timestamp() at'))!.at.getTime();}
export function pollDueAt(row:PaymentPollRow,orderCreatedAt:number,now:number):number{return Math.max(row.query_next_at?.getTime()??-Infinity,row.last_checked_at?row.last_checked_at.getTime()+paymentQueryDelayMs(orderCreatedAt,0,now):row.created_at.getTime());}
/** Candidate discovery is worker-only. This fixed owner-scoped transaction rechecks the exact original before enqueue. */
export async function scheduleOriginalPaymentQuery(tx:Transaction,owner:string,orderId:string):Promise<string|null>{
 const attempt=await latestPaymentPoll(tx,orderId);if(!attempt)return null;
 const order=await one<{payment_status:string;created_at:Date}>(tx,'SELECT payment_status,created_at FROM p07.orders WHERE id=$1',[orderId]);if(!order||!['PENDING','UNKNOWN'].includes(order.payment_status))return null;
 const now=await pollClock(tx);if(pollDueAt(attempt,order.created_at.getTime(),now)>now)return null;
 const active=await one(tx,"SELECT id FROM p07.jobs WHERE kind='PAYMENT_QUERY' AND payload->>'order_id'=$1 AND (status='READY' AND attempts<3 OR status='LEASED' AND (attempts<3 OR lease_until>clock_timestamp())) LIMIT 1",[orderId]);if(active)return null;
 const job=await enqueue(tx,owner,'PAYMENT_QUERY','poll:PAYMENT_QUERY:'+orderId+':'+newId(),{order_id:orderId});
 await tx.query('UPDATE p07.payment_attempts SET query_next_at=$2 WHERE id=$1',[attempt.id,new Date(now+PAYMENT_POLL.inflight_ms)]);return job;
}
export function paymentPollError(error:unknown):'QUERY_UNAVAILABLE'|'FACT_REJECTED'|'QUERY_FAILED'{return error instanceof AppError&&(error.code==='PAYMENT_FACT_MISMATCH'||error.code==='PAYMENT_FACT_REUSED')?'FACT_REJECTED':error instanceof AppError&&['PAYMENT_NOT_CONFIGURED','PROVIDER_UNAVAILABLE','PROVIDER_RESPONSE_TOO_LARGE','PROVIDER_RESPONSE_INVALID'].includes(error.code)?'QUERY_UNAVAILABLE':'QUERY_FAILED';}
/** Raised only after a failure schedule was durably committed; no provider text is retained. */
export class DurablePaymentQueryFailure extends AppError {constructor(error:unknown){super(error instanceof AppError?error.code:'PAYMENT_QUERY_FAILED',error instanceof AppError?error.statusCode:502,'原单查询尚未取得可用事实，请稍后仅核对原订单。',{},true);}}
