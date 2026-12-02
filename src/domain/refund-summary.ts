import {one,type Transaction} from '../db/database.js';
import {invariant} from '../shared/errors.js';
import {summarizeRefunds,type RefundSummary} from '../shared/refund-summary.js';
import type {OrderRow} from './models.js';
interface Snapshot extends OrderRow {request_total:string;requested:string;processing:string;unknown:string;succeeded:string;failed:string;successful:string;pending:string;ledger:string;ledger_count:string;mismatches:string;}
/** One statement = one MVCC snapshot. Never mix old order counters and new request/ledger facts. */
export async function readRefundSummary(tx:Transaction,id:string):Promise<{order:OrderRow;summary:RefundSummary}>{
 const r=await one<Snapshot>(tx,`SELECT o.*,r.*,l.ledger,l.ledger_count,(r.mismatches+l.mismatches)::text mismatches FROM p07.orders o
 CROSS JOIN LATERAL (SELECT count(*)::text request_total,count(*) FILTER(WHERE status='REQUESTED')::text requested,count(*) FILTER(WHERE status='PROCESSING')::text processing,count(*) FILTER(WHERE status='UNKNOWN')::text unknown,count(*) FILTER(WHERE status='SUCCEEDED')::text succeeded,count(*) FILTER(WHERE status='FAILED')::text failed,
 coalesce(sum(amount_minor) FILTER(WHERE status='SUCCEEDED'),0)::text successful,coalesce(sum(amount_minor) FILTER(WHERE status IN('REQUESTED','PROCESSING','UNKNOWN')),0)::text pending,
 count(*) FILTER(WHERE provider<>o.provider OR amount_unit<>o.amount_unit OR amount_minor>o.amount_minor OR status NOT IN('REQUESTED','PROCESSING','UNKNOWN','SUCCEEDED','FAILED')) mismatches
 FROM p07.refunds f WHERE f.owner_id=o.owner_id AND f.order_id=o.id)r
 CROSS JOIN LATERAL (SELECT count(*)::text ledger_count,coalesce(sum(amount_minor),0)::text ledger,
 count(*) FILTER(WHERE provider<>o.provider OR amount_unit<>o.amount_unit OR NOT EXISTS(SELECT 1 FROM p07.refunds f WHERE f.owner_id=o.owner_id AND f.order_id=o.id AND f.provider=p.provider AND f.status='SUCCEEDED' AND f.amount_minor=p.amount_minor AND f.amount_unit=p.amount_unit AND p.provider_fact_key='p07_'||replace(f.merchant_refund_ref,'-',''))) mismatches
 FROM p07.payment_ledger p WHERE p.owner_id=o.owner_id AND p.order_id=o.id AND p.kind='REFUND')l WHERE o.id=$1`,[id]);
 invariant(r,'ORDER_NOT_FOUND','原订单不存在。',404);
 const summary=summarizeRefunds({...r,counts:{total:Number(r.request_total),requested:Number(r.requested),processing:Number(r.processing),unknown:Number(r.unknown),succeeded:Number(r.succeeded),failed:Number(r.failed)}});return {order:r,summary};
}
/** Caller holds the original order lock. Never repair money counters or release reservations. */
export async function syncRefundSummary(tx:Transaction,id:string){
 const {order,summary}=await readRefundSummary(tx,id);
 if(order.refund_status!==summary.status||!summary.consistent&&!order.reconciliation_required)await tx.query('UPDATE p07.orders SET refund_status=$2,reconciliation_required=reconciliation_required OR $3,version=version+1,updated_at=clock_timestamp() WHERE id=$1',[id,summary.status,!summary.consistent]);
 if(!summary.consistent)await tx.query('UPDATE p07.entitlement_grants SET revoked_at=coalesce(revoked_at,clock_timestamp()) WHERE order_id=$1',[id]);return summary;
}
