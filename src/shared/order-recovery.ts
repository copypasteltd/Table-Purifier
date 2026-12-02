import {z} from 'zod';
export const orderReconfirmSchema=z.object({expected_order_version:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),expected_task_version:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),expected_session_version:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),confirm:z.literal(true)}).strict();
export type OrderReconfirm=z.infer<typeof orderReconfirmSchema>;
export const orderRecoverySchema=z.object({protocol:z.literal('P07-ORDER-RECOVERY-1'),order_id:z.uuid(),order_version:z.number().int().min(1),task_version:z.number().int().min(1),session_version:z.number().int().min(1),quote_expires_at:z.iso.datetime(),idle_expires_at:z.iso.datetime().nullable(),
 status:z.enum(['ACTIVE','QUERY_ORIGINAL','RECONFIRM_AVAILABLE','RUNTIME_CLOSED','RETIRED','PAID_OR_REFUND','UNAVAILABLE']),reason_code:z.enum(['QUOTE_ACTIVE','ORIGINAL_PAYMENT_UNRESOLVED','NEVER_SUBMITTED','VERIFIED_CLOSED','CLOSURE_NOT_RECENT','RUNTIME_UNAVAILABLE','ORIGINAL_ORDER_RETIRED','PAYMENT_OR_REFUND_FACT','SCOPE_CHANGED']),can_reconfirm:z.boolean(),remote_close_supported:z.literal(false),unknown_is_unpaid:z.literal(false)}).strict();
export type RecoveryDecision=Pick<z.infer<typeof orderRecoverySchema>,'status'|'reason_code'|'can_reconfirm'>;
export interface ExpiryState {quoteExpired:boolean;runtimeLive:boolean;scopeMatches:boolean;retired:boolean;payment:string;refundedOrReserved:boolean;reconciliation:boolean;attempts:number;closureFresh:boolean;hasRun:boolean;}
/** Local expiry is never a platform payment/closure fact. Failed/unknown and stale closure remain query-only. */
export function orderRecoveryDecision(s:ExpiryState):RecoveryDecision{
 if(s.retired)return {status:'RETIRED',reason_code:'ORIGINAL_ORDER_RETIRED',can_reconfirm:false};
 if(s.payment==='CONFIRMED'||s.refundedOrReserved||s.reconciliation)return {status:'PAID_OR_REFUND',reason_code:'PAYMENT_OR_REFUND_FACT',can_reconfirm:false};
 if(!s.runtimeLive)return {status:'RUNTIME_CLOSED',reason_code:'RUNTIME_UNAVAILABLE',can_reconfirm:false};
 if(!s.scopeMatches||s.hasRun)return {status:'UNAVAILABLE',reason_code:'SCOPE_CHANGED',can_reconfirm:false};
 if(!s.quoteExpired)return {status:'ACTIVE',reason_code:'QUOTE_ACTIVE',can_reconfirm:false};
 if(s.payment==='NOT_CREATED'&&s.attempts===0)return {status:'RECONFIRM_AVAILABLE',reason_code:'NEVER_SUBMITTED',can_reconfirm:true};
 if(s.payment==='CLOSED'&&s.closureFresh)return {status:'RECONFIRM_AVAILABLE',reason_code:'VERIFIED_CLOSED',can_reconfirm:true};
 return {status:'QUERY_ORIGINAL',reason_code:s.payment==='CLOSED'?'CLOSURE_NOT_RECENT':'ORIGINAL_PAYMENT_UNRESOLVED',can_reconfirm:false};
}
