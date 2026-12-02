// Explicit synthetic recovery receipts. No remote close, payment or refund is performed.
export function orderRecoveryFixture(status='ACTIVE',id='DEMO-NOT-A-REAL-ORDER'){
 const reasons={ACTIVE:'QUOTE_ACTIVE',QUERY_ORIGINAL:'ORIGINAL_PAYMENT_UNRESOLVED',RECONFIRM_AVAILABLE:'NEVER_SUBMITTED',RUNTIME_CLOSED:'RUNTIME_UNAVAILABLE',RETIRED:'ORIGINAL_ORDER_RETIRED',PAID_OR_REFUND:'PAYMENT_OR_REFUND_FACT',UNAVAILABLE:'SCOPE_CHANGED'};
 if(!Object.hasOwn(reasons,status))throw new Error('Unknown synthetic original-order state');
 return {protocol:'P07-ORDER-RECOVERY-1',order_id:id,order_version:3,task_version:2,session_version:4,quote_expires_at:'2026-12-02T08:00:00.000Z',idle_expires_at:'2026-12-02T10:00:00.000Z',status,reason_code:reasons[status],can_reconfirm:status==='RECONFIRM_AVAILABLE',remote_close_supported:false,unknown_is_unpaid:false};
}
