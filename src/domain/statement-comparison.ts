import type {Transaction} from '../db/database.js';
import {one} from '../db/database.js';
import {invariant} from '../shared/errors.js';
import {businessDay,compareStatement,idFromMerchant,statementRequest,type StatementRequest,type StatementSnapshot} from '../shared/statement-comparison.js';
/** One owner-scoped MVCC statement, including cross-day original-payment multiplicity; read-only, no provider calls. */
export async function statementComparison(tx:Transaction,input:StatementRequest){
 const request=statementRequest.parse(input),range=businessDay(request.business_date),orderIds=request.rows.map(r=>idFromMerchant(r.merchant_order_reference)),keys=request.rows.map(r=>r.provider_fact_key);
 const row=await one<{snapshot:StatementSnapshot;observed_at:Date;context_owner:string|null;account_exists:boolean}>(tx,`WITH day_and_referenced_ledger AS MATERIALIZED (
 SELECT p.id,p.order_id,p.provider,p.provider_fact_key,p.kind,p.amount_minor,p.amount_unit,p.fact_at FROM p07.payment_ledger p JOIN p07.orders o ON o.id=p.order_id AND o.owner_id=p.owner_id
 WHERE p.owner_id=$1 AND p.kind IN('PAYMENT','REFUND') AND ((o.provider=$2 AND o.app_alias=$3 AND o.amount_unit=$4 AND p.fact_at>=$5 AND p.fact_at<$6) OR (p.provider=$2 AND p.provider_fact_key=ANY($7::text[]))) ORDER BY p.id LIMIT 1001),
 selected_orders AS MATERIALIZED (SELECT o.id,o.owner_id,o.provider,o.app_alias,o.amount_minor,o.amount_unit,o.payment_status,o.reconciliation_required FROM p07.orders o WHERE o.owner_id=$1 AND (o.id=ANY($8::uuid[]) OR o.id IN(SELECT order_id FROM day_and_referenced_ledger)) ORDER BY o.id LIMIT 1501),
 selected_ledger AS MATERIALIZED (SELECT p.id,p.order_id,p.provider,p.provider_fact_key,p.kind,p.amount_minor,p.amount_unit,p.fact_at FROM p07.payment_ledger p WHERE p.owner_id=$1 AND (p.id IN(SELECT id FROM day_and_referenced_ledger) OR (p.kind='PAYMENT' AND p.order_id IN(SELECT id FROM selected_orders WHERE provider=$2 AND app_alias=$3 AND amount_unit=$4))) ORDER BY p.id LIMIT 1001),
 selected_refunds AS MATERIALIZED (SELECT f.id,f.order_id,f.provider,f.merchant_refund_ref,f.amount_minor,f.amount_unit,f.status FROM p07.refunds f WHERE f.owner_id=$1 AND f.order_id IN(SELECT id FROM selected_orders) ORDER BY f.id LIMIT 2001)
 SELECT current_setting('p07.owner_id',true) context_owner,EXISTS(SELECT 1 FROM p07.accounts WHERE id=$1) account_exists,statement_timestamp() observed_at,jsonb_build_object('orders',coalesce((SELECT jsonb_agg(to_jsonb(o)) FROM selected_orders o),'[]'::jsonb),'refunds',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM selected_refunds r),'[]'::jsonb),'ledger',coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM selected_ledger p),'[]'::jsonb)) snapshot`,[request.owner_id,request.provider,request.app_alias,request.amount_unit,new Date(range.start),new Date(range.end),keys,orderIds]);
 invariant(row?.context_owner===request.owner_id,'STATEMENT_OWNER_MISMATCH','账单账号与数据库核对范围不符。',403);
 invariant(row.account_exists,'STATEMENT_ACCOUNT_NOT_FOUND','账单核对账号不存在或不可访问。',404);
 return compareStatement(request,row.snapshot,row.observed_at.toISOString());
}
