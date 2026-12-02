const labels={NONE:'无退款申请',UNKNOWN:'退款仍有待核对请求',PROCESSING:'仍有退款处理中',REQUESTED:'仍有退款已申请',FAILED:'有退款请求未成功',SUCCEEDED:'本次申请已退回'};
const countKeys=['requested','processing','unknown','succeeded','failed'],integer=v=>Number.isSafeInteger(v)&&v>=0;
/** Display only. Client arithmetic never authorizes funds; new writes still require original server action gates. */
export function refundSummaryView(order){
 const s=order?.refund_summary,fallback={available:false,valid:false,title:labels[order?.refund_status]??'退款状态待核对',message:'尚无可核对的逐笔退款摘要，请查询原订单；未知不代表已退回。',canRefund:false};
 if(!s)return fallback;
 const c=s.request_counts;
 if(s.protocol!=='P07-ORDER-REFUND-SUMMARY-1'||!Object.hasOwn(labels,s.status)||s.status!==order.refund_status||!c||!integer(c.total)||countKeys.some(k=>!integer(c[k]))||countKeys.reduce((n,k)=>n+c[k],0)!==c.total||!['CNY_FEN','DOUYIN_DIAMOND'].includes(s.amount_unit)||s.amount_unit!==order.amount?.amount_unit||s.refunded_minor!==order.refunded_minor||!integer(s.refunded_minor)||!integer(s.reserved_minor)||[s.successful_request_minor,s.pending_request_minor,s.available_minor].some(v=>v!==null&&!integer(v))||typeof s.consistent!=='boolean'||typeof s.reconciliation_required!=='boolean'||!['NONE','PARTIAL','FULL','UNVERIFIED'].includes(s.amount_progress))return {...fallback,title:'退款摘要需要重新核对'};
 const blocked=!s.consistent||s.reconciliation_required,paid=order.payment_status==='CONFIRMED';
 const status=blocked||c.unknown?'UNKNOWN':c.processing?'PROCESSING':c.requested?'REQUESTED':c.failed?'FAILED':c.succeeded?'SUCCEEDED':'NONE';if(s.status!==status)return fallback;
 if(blocked&&(s.status!=='UNKNOWN'||s.available_minor!==null||s.amount_progress!=='UNVERIFIED'))return fallback;
 if(!blocked&&(!integer(order.amount?.amount_minor)||s.successful_request_minor!==s.refunded_minor||s.pending_request_minor!==s.reserved_minor||s.available_minor!==(paid?order.amount.amount_minor-s.refunded_minor-s.reserved_minor:null)||s.amount_progress!==(!paid?'UNVERIFIED':s.refunded_minor===0?'NONE':s.refunded_minor===order.amount.amount_minor?'FULL':'PARTIAL')))return fallback;
 const title=blocked?'退款记录需要核对':!paid?'付款尚未核实，退款余额待核对':s.amount_progress==='FULL'&&s.status==='SUCCEEDED'?'原订单已全额退回':s.status==='SUCCEEDED'&&s.amount_progress==='PARTIAL'?'已部分退回，非整单退款':labels[s.status];
 return {available:true,valid:true,title,message:blocked?'记录、账本或占额存在待核对项，请查询原订单或联系售后。不会按未知结果自动增加退款。':!paid?'报价金额不代表已付款，可退余额要先核对原平台实付。':s.amount_progress==='FULL'?'已核实退回金额达到原订单金额。':s.amount_progress==='PARTIAL'?'已退金额不代表整单退完；其余请求和可退余额分别列示。':'申请或处理中不表示已到账，金额始终按原订单单位核对。',unit:s.amount_unit==='CNY_FEN'?'人民币分':'抖音钻石',refunded:s.refunded_minor,reserved:s.reserved_minor,availableAmount:!paid?'待实付核对':s.available_minor===null?'待核对':String(s.available_minor),counts:c,progress:s.amount_progress,canRefund:paid&&!blocked&&s.available_minor>0&&order.allowed_actions?.some(a=>a.action==='REFUND'&&a.enabled===true)===true};
}
