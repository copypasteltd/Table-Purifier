import type {Transaction} from '../db/database.js';
import {one} from '../db/database.js';
import {enqueue} from '../db/queue.js';
import {invariant,AppError} from '../shared/errors.js';
import {newId} from '../shared/crypto.js';
export const REFUND_POLL={protocol:'P07-ORIGINAL-REFUND-POLL-1',recent_ms:86400000,recent_interval_ms:30000,historical_interval_ms:3600000,max_failure_delay_ms:21600000,inflight_ms:90000,max_failures:16} as const;
export function refundQueryDelayMs(createdAt:number,failures:number,now:number):number{
 invariant(Number.isFinite(createdAt)&&Number.isFinite(now)&&Number.isSafeInteger(failures)&&failures>=0&&failures<=REFUND_POLL.max_failures,'REFUND_POLL_INVALID','原退款查询调度参数无效。',503);
 return Math.min(REFUND_POLL.max_failure_delay_ms,(createdAt>now-REFUND_POLL.recent_ms?REFUND_POLL.recent_interval_ms:REFUND_POLL.historical_interval_ms)*2**Math.max(0,failures-1));
}
export interface RefundPollRow {id:string;owner_id:string;order_id:string;status:string;created_at:Date;last_checked_at:Date|null;query_next_at:Date|null;query_generation:number;query_inflight:boolean;query_started_at:Date|null;query_finished_at:Date|null;query_failures:number;submit_started_at:Date|null;}
export function refundDueAt(row:RefundPollRow,now:number):number{return Math.max(row.query_next_at?.getTime()??-Infinity,row.last_checked_at?row.last_checked_at.getTime()+refundQueryDelayMs(row.created_at.getTime(),0,now):row.created_at.getTime());}
/** Only queue the exact existing refund; never allocate a new refund or merchant reference. */
export async function scheduleOriginalRefundQuery(tx:Transaction,owner:string,id:string):Promise<string|null>{
 const row=await one<RefundPollRow>(tx,'SELECT * FROM p07.refunds WHERE id=$1 AND owner_id=$2 FOR UPDATE',[id,owner]);if(!row||!['PROCESSING','UNKNOWN'].includes(row.status))return null;
 const now=(await one<{at:Date}>(tx,'SELECT clock_timestamp() at'))!.at.getTime();if(refundDueAt(row,now)>now)return null;
 if(await one(tx,"SELECT id FROM p07.jobs WHERE kind IN('REFUND','REFUND_QUERY') AND payload->>'refund_id'=$1 AND (status='READY' AND attempts<3 OR status='LEASED' AND (attempts<3 OR lease_until>clock_timestamp())) LIMIT 1",[id]))return null;
 const job=await enqueue(tx,owner,'REFUND_QUERY','poll:REFUND_QUERY:'+id+':'+newId(),{refund_id:id});await tx.query('UPDATE p07.refunds SET query_next_at=$2 WHERE id=$1',[id,new Date(now+REFUND_POLL.inflight_ms)]);return job;
}
export function refundPollError(error:unknown):'QUERY_UNAVAILABLE'|'FACT_REJECTED'|'QUERY_FAILED'{return error&&typeof error==='object'&&'code' in error&&['REFUND_FACT_MISMATCH','REFUND_FACT_REUSED','REFUND_RESERVATION_INVALID','REFUND_UNIT_MISMATCH','PAYMENT_FACT_MISMATCH'].includes(String(error.code))?'FACT_REJECTED':error instanceof AppError&&['PAYMENT_NOT_CONFIGURED','PROVIDER_UNAVAILABLE','PROVIDER_RESPONSE_INVALID','PROVIDER_RESPONSE_TOO_LARGE','REFUND_NOT_FOUND'].includes(error.code)?'QUERY_UNAVAILABLE':'QUERY_FAILED';}
