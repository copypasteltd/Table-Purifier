import {canonical,digestText} from './journal.js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,HASH=/^[a-f0-9]{64}$/;
export function clearBulkPreview(page){page.bulkEpoch=(page.bulkEpoch??0)+1;page.setData({bulkPreview:null,bulkAcknowledged:false});}
export function bulkRequest(data,run,schema,session){
 if(!data.queryReceipt||!data.queryApplied||data.queryDirty||data.recordColumnsOpen)throw new Error('请先应用搜索条件并关闭选列面板，再核对完整批量范围。');
 if(!data.bulkOption||!['USER_VALUE','KEEP_UNRESOLVED'].includes(data.bulkAction)||!UUID.test(session?.session_id)||session.status!=='READY_FOR_INPUT')throw new Error('请先选择问题类型、动作，并等待新调整会话完整就绪。');
 const filters=data.queryApplied,query={result_version:run.result_version,text:filters.text??'',disposition:filters.disposition==='ALL'?null:filters.disposition,fields:filters.fields??null,search_field_id:filters.search_field_id??null,record_id:filters.record_id??null},request={new_session_id:session.session_id,query,query_sha256:data.queryReceipt.query_sha256,field_id:data.bulkOption.field_id,issue_code:data.bulkOption.code,action:data.bulkAction};
 if(request.action==='USER_VALUE'){
  const field=schema.fields.find(f=>f.field_id===request.field_id);if(!field||field.value_rule)throw new Error('计算输出不能直接覆盖，请修改依赖或原规范。');
  let value=data.bulkValue;if(typeof value!=='string'||!value.trim()||value.length>1000)throw new Error('请输入明确的同一补充值，最多1000字；不能把空值当零。');
  if(field.type==='INTEGER'){if(!/^-?(?:0|[1-9][0-9]*)$/.test(value)||!Number.isSafeInteger(Number(value)))throw new Error('请输入精确的安全整数。');value=Number(value);}
  if(field.type==='BOOLEAN'){if(!['true','false'].includes(value))throw new Error('布尔字段请填写 true 或 false。');value=value==='true';}request.user_value=value;
 }
 canonical(request);return request;
}
export function bulkPreviewView(reply,request,run,receipt){
 const number=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000;
 if(reply?.protocol!=='P07-BULK-DECISION-1'||reply.run_id!==run.run_id||reply.result_id!==receipt.result_id||reply.result_version!==run.result_version||reply.new_session_id!==request.new_session_id||reply.query_sha256!==request.query_sha256||reply.request_sha256!==digestText(canonical(request))||!HASH.test(reply.scope_sha256)||reply.field_id!==request.field_id||reply.issue_code!==request.issue_code||reply.action!==request.action||reply.scope_kind!=='ALL_MATCHING_RECORDS'||reply.original_result_unchanged!==true||reply.sample_only!==true||!number(reply.matched_records)||!number(reply.affected_records)||!number(reply.exception_records)||reply.matched_records!==receipt.matched_records||reply.matched_records!==reply.affected_records+reply.exception_records||!Array.isArray(reply.exception_summary)||reply.exception_summary.length>20||reply.exception_summary.some(s=>typeof s.reason!=='string'||!number(s.count))||reply.exception_summary.reduce((n,s)=>n+s.count,0)!==reply.exception_records||!Array.isArray(reply.sample_records)||reply.sample_records.length>5||reply.sample_records.some(r=>!UUID.test(r.record_id)||!Number.isSafeInteger(r.ordinal)||r.ordinal<0))throw new Error('批量影响回执与当前完整范围或动作不符，未保留批准。');
 const preview=reply.preview;if(reply.affected_records===0&&preview!==null||reply.affected_records>0&&(!UUID.test(preview?.preview_id)||!HASH.test(preview?.preview_hash)||preview.affected_records!==reply.affected_records||preview.billing_class!=='USER_REVISION'||preview.will_reserve_rounds!==0||!Number.isFinite(Date.parse(preview.expires_at))||Date.parse(preview.expires_at)<=Date.now()))throw new Error('批量预览不存在或已到期，请重新核对。');
 return {...reply,request,scopeShort:reply.scope_sha256.slice(0,12),actionLabel:request.action==='USER_VALUE'?'为合资格记录提供同一明确值':'继续保留待确认',valueLabel:request.action==='USER_VALUE'?String(request.user_value):'不补值、不关闭问题'};
}
