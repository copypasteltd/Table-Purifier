import {canonical,digestText} from './journal.js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,HASH=/^[a-f0-9]{64}$/;
const safeInt=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export const recordDispositions=[{id:'ALL',label:'全部'},{id:'ACCEPTED',label:'通过'},{id:'NEEDS_REVIEW',label:'待确认'},{id:'EXCLUDED',label:'已排除'}];
export function recordQueryScope(runId,resultId,bindingHash,request,selected){return {protocol:'P07-RECORD-QUERY-1',run_id:runId,result_id:resultId,result_version:request.result_version,binding_sha256:bindingHash,text:request.text??'',disposition:request.disposition??null,selected_fields:selected,search_field_id:request.search_field_id??null,record_id:request.record_id??null};}
export function queryBody(version,filters={},cursor){
 const text=filters.text??'';if(typeof text!=='string'||Array.from(text).length>100||text.includes('\0'))throw new Error('搜索最多100个字符，且不能包含空字符。');canonical(text);
 if(!safeInt(version,1,Number.MAX_SAFE_INTEGER)||!recordDispositions.some(d=>d.id===(filters.disposition??'ALL')))throw new Error('结果版本或筛选状态不可核对。');
 const fields=filters.fields??null;if(fields!==null&&(!Array.isArray(fields)||!fields.length||fields.length>50||new Set(fields).size!==fields.length||fields.some(id=>typeof id!=='string'||!id.length||id.length>200)))throw new Error('至少选择一个字段，字段不能重复。');
 return {result_version:version,text,disposition:filters.disposition&&filters.disposition!=='ALL'?filters.disposition:null,fields,search_field_id:filters.search_field_id??null,record_id:filters.record_id??null,limit:20,...(cursor?{cursor}:{})};
}
export function recordQueryView(data,run,schema,request,previous){
 const all=[...schema.fields].sort((a,b)=>a.order-b.order).map(f=>f.field_id),selected=all.filter(id=>request.fields===null||request.fields.includes(id)),binding=digestText(canonical(schema));
 if(data?.protocol!=='P07-RECORD-QUERY-1'||!UUID.test(data.run_id)||data.run_id!==run.run_id||!UUID.test(data.result_id)||data.result_version!==request.result_version||data.result_version!==run.result_version||data.binding_sha256!==binding||!HASH.test(data.query_sha256)||data.match_mode!=='EXACT_LITERAL_SUBSTRING_V1'||data.search_scope!=='RAW_AND_TYPED_SCALARS'||data.search_field_id!==request.search_field_id||canonical(data.selected_fields)!==canonical(selected)||!safeInt(data.matched_records,0,1000)||!Array.isArray(data.records)||data.records.length>request.limit||!(data.next_cursor===null||typeof data.next_cursor==='string'&&data.next_cursor.length>0&&data.next_cursor.length<=3000))throw new Error('记录查询回执与当前结果或范围不符，请重新查询。');
 const expected=digestText(canonical(recordQueryScope(run.run_id,data.result_id,binding,request,selected)));if(expected!==data.query_sha256)throw new Error('记录查询条件摘要不符，未混入旧页面。');
 const counts=data.counts;if(!counts||!['total_candidates','accepted','needs_review','excluded','issue_count'].every(k=>safeInt(counts[k],0,Number.MAX_SAFE_INTEGER))||counts.total_candidates>1000||counts.total_candidates!==counts.accepted+counts.needs_review+counts.excluded||data.matched_records>counts.total_candidates)throw new Error('匹配条数和原批次总数不守恒。');
 if(previous&&(previous.query_sha256!==data.query_sha256||previous.result_id!==data.result_id||previous.matched_records!==data.matched_records||canonical(previous.selected_fields)!==canonical(selected)))throw new Error('分页查询范围变化，请从第一页重新查询。');
 let after=previous?.lastOrdinal??-1;const records=data.records.map(r=>{
  if(!UUID.test(r.record_id)||!safeInt(r.ordinal,0,Number.MAX_SAFE_INTEGER)||r.ordinal<=after||!recordDispositions.some(d=>d.id!=='ALL'&&d.id===r.disposition)||request.disposition!==null&&r.disposition!==request.disposition||request.record_id!==null&&r.record_id!==request.record_id||!Array.isArray(r.fields)||canonical(r.fields.map(f=>f.field_id))!==canonical(selected)||!Array.isArray(r.issue_ids)||r.issue_ids.some(id=>!UUID.test(id)))throw new Error('记录页有重复、错序或错误字段。');after=r.ordinal;
  const values=r.fields.map(f=>{if(!(f.typed_value===null||typeof f.typed_value==='string'||typeof f.typed_value==='boolean'||Number.isSafeInteger(f.typed_value)))throw new Error('记录值不可核对。');return {id:f.field_id,label:schema.fields.find(x=>x.field_id===f.field_id).label,value:f.typed_value===null?'—':String(f.typed_value),status:f.status,evidence:f.evidence_ids};});
  return {...r,values,keyValues:values.slice(0,5),moreFields:values.length>5};
 });
 if(new Set(records.map(r=>r.record_id)).size!==records.length||data.next_cursor!==null&&!records.length)throw new Error('记录分页不可继续，未保存旧游标。');
 return {records,counts,queryReceipt:{query_sha256:data.query_sha256,result_id:data.result_id,result_version:data.result_version,matched_records:data.matched_records,selected_fields:selected,lastOrdinal:after},matchedRecords:data.matched_records,nextCursor:data.next_cursor,selectedColumns:selected.length};
}
