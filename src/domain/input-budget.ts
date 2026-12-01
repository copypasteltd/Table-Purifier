import {one,type Transaction} from '../db/database.js';
import {invariant} from '../shared/errors.js';
/** Caller owns the task/session row locks. Expired transfer tokens do not release unabandoned upload reservations. */
export async function assertInputBudget(tx:Transaction,sessionId:string,taskId:string,role:'SOURCE'|'TEMPLATE',bytes:number,excludingUpload?:string){
 const used=await one<{sources:number;templates:number;bytes:number}>(tx,
  "SELECT count(*) FILTER(WHERE role='SOURCE')::integer sources,count(*) FILTER(WHERE role='TEMPLATE')::integer templates,coalesce(sum(byte_count),0)::bigint bytes FROM p07.source_files WHERE session_id=$1 AND deleted_at IS NULL",[sessionId]);
 const reserved=await one<{sources:number;templates:number;bytes:number}>(tx,
  "SELECT count(*) FILTER(WHERE role='SOURCE')::integer sources,count(*) FILTER(WHERE role='TEMPLATE')::integer templates,coalesce(sum(expected_bytes),0)::bigint bytes FROM p07.upload_sessions WHERE task_id=$1 AND status IN('ISSUED','RECEIVING','RECEIVED') AND id IS DISTINCT FROM $2::uuid",[taskId,excludingUpload??null]);
 invariant(used&&reserved&&Number.isSafeInteger(bytes)&&bytes>0&&bytes<=(role==='TEMPLATE'?5_000_000:20_000_000)
  &&used.sources+reserved.sources+(role==='SOURCE'?1:0)<=10&&used.templates+reserved.templates+(role==='TEMPLATE'?1:0)<=1
  &&used.bytes+reserved.bytes+bytes<=50_000_000,'LIMIT_EXCEEDED','原件及待恢复上传已占用本次数量或总字节预算，请先核对或放弃未完成上传。',413);
}
