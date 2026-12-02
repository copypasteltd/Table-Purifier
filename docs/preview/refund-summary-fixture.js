// Explicit documentation-only amounts and original-refund summaries; no live transaction.
export function refundSummaryFixture(order,variant='NONE'){
 const amount=order.amount.amount_minor,base={total:0,requested:0,processing:0,unknown:0,succeeded:0,failed:0};let c={...base},refunded=0,reserved=0,status='NONE',blocked=false;
 if(variant==='PARTIAL'){c={...base,total:1,succeeded:1};refunded=1;status='SUCCEEDED';}
 if(variant==='UNKNOWN'){c={...base,total:2,succeeded:1,unknown:1};refunded=1;reserved=2;status='UNKNOWN';}
 if(variant==='PROCESSING'){c={...base,total:3,succeeded:1,processing:1,requested:1};refunded=1;reserved=3;status='PROCESSING';}
 if(variant==='MIXED_FAILED'){c={...base,total:2,succeeded:1,failed:1};refunded=1;status='FAILED';}
 if(variant==='FULL'){c={...base,total:2,succeeded:2};refunded=amount;status='SUCCEEDED';}
 if(variant==='UNVERIFIED'){c={...base,total:2,succeeded:1,unknown:1};refunded=1;reserved=2;status='UNKNOWN';blocked=true;}
 const paid=variant!=='NONE'||order.payment_status==='CONFIRMED';
 return {...order,payment_status:variant==='NONE'?order.payment_status:'CONFIRMED',refund_status:status,refunded_minor:refunded,refund_summary:{protocol:'P07-ORDER-REFUND-SUMMARY-1',status,request_counts:c,amount_unit:order.amount.amount_unit,refunded_minor:refunded,reserved_minor:reserved,successful_request_minor:refunded,pending_request_minor:reserved,available_minor:blocked||!paid?null:amount-refunded-reserved,amount_progress:blocked||!paid?'UNVERIFIED':refunded===0?'NONE':refunded===amount?'FULL':'PARTIAL',consistent:!blocked,reconciliation_required:blocked},allowed_actions:variant==='NONE'?order.allowed_actions:[{action:'CHECKOUT',enabled:false},{action:'RUN',enabled:false},{action:'QUERY_PAYMENT',enabled:true},{action:'REFUND',enabled:!blocked&&refunded+reserved<amount}]};
}
