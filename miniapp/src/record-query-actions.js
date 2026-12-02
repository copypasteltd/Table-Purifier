import {clearBulkPreview} from './bulk-decision-view.js';
import {state,queryRecords} from './client.js';
import {queryBody,recordQueryView,recordDispositions} from './record-query-view.js';
const fieldOrder=()=>[...state.resultSchema.fields].sort((a,b)=>a.order-b.order);
export function resetRecordQuery(page){clearBulkPreview(page);page.setData({bulkOpen:false,bulkOptions:[],bulkOption:null,bulkAction:'',bulkValue:''});page.recordQueryEpoch=(page.recordQueryEpoch??0)+1;page.recordQueryKey=null;page.setData({queryText:'',queryDisposition:'ALL',querySearchField:null,querySearchLabel:'全部字段',queryApplied:null,queryReceipt:null,queryDirty:false,recordColumnsOpen:false,recordColumnDraft:[],recordColumnViews:[],recordSearchFields:[],searchFieldsOpen:false,selectedColumnLabels:'',matchedRecords:null,selectedColumns:0,nextCursor:null,records:[],counts:null,expandedRecord:''});}
export async function loadRecordQuery(page,filters,append=false){
 const owner=state.accountId,run=state.run,schema=state.resultSchema;if(!run?.result_version||!schema)throw new Error('请选择已保存的完整结果版本。');
 const epoch=page.recordQueryEpoch=(page.recordQueryEpoch??0)+1,key=run.run_id+':'+run.result_version,previous=append?page.data.queryReceipt:null,old=append?page.data.records:[];
 const request=queryBody(run.result_version,filters,append?page.data.nextCursor:undefined);
 if(append&&!page.data.nextCursor)return;
 let response;try{response=await queryRecords(run.run_id,request);}catch(error){const current=epoch===page.recordQueryEpoch&&state.accountId===owner&&state.run?.run_id===run.run_id&&state.run?.result_version===run.result_version;if(!current&&Number.isInteger(error.httpStatus))return;if(current&&[401,403,404,410].includes(error.httpStatus))resetRecordQuery(page);throw error;}
 if(epoch!==page.recordQueryEpoch||state.accountId!==owner||state.run?.run_id!==run.run_id||state.run?.result_version!==run.result_version||state.resultSchema!==schema)return;
 const view=recordQueryView(response,run,schema,request,previous),records=append?[...old,...view.records]:view.records;
 if(new Set(records.map(r=>r.record_id)).size!==records.length||records.length>view.matchedRecords||records.length>1000)throw new Error('记录页存在重复或数量超出当前查询，未追加。');
 if(page.data.bulkPreview&&(page.data.bulkPreview.query_sha256!==view.queryReceipt.query_sha256||page.data.bulkPreview.result_id!==view.queryReceipt.result_id||page.data.bulkPreview.matched_records!==view.matchedRecords))clearBulkPreview(page);
 page.recordQueryKey=key;page.setData({...view,records,queryApplied:{...filters},queryDirty:page.data.queryText!==(filters.text??'')||page.data.queryDisposition!==(filters.disposition??'ALL')||page.data.querySearchField!==(filters.search_field_id??null),selectedColumnLabels:fieldOrder().filter(f=>view.queryReceipt.selected_fields.includes(f.field_id)).map(f=>f.label).join('、'),expandedRecord:''});
}
export async function refreshRecordQuery(page){
 const key=state.run?.run_id+':'+state.run?.result_version;if(page.recordQueryKey!==key)resetRecordQuery(page);
 page.setData({recordSearchFields:fieldOrder().map(f=>({id:f.field_id,label:f.label}))});
 if(!page.data.queryApplied){const fields=null;page.setData({queryApplied:{text:'',disposition:'ALL',fields,search_field_id:null}});}
 await loadRecordQuery(page,page.data.queryApplied);
}
export async function recordQueryAction(action,id){
 if(['record-search','record-reset','record-disposition','record-search-field','record-columns-apply'].includes(action))clearBulkPreview(this);
 if(action==='record-search'){
  const filters={text:this.data.queryText,disposition:this.data.queryDisposition,fields:this.data.queryApplied?.fields??null,search_field_id:this.data.querySearchField};await loadRecordQuery(this,filters);return true;
 }
 if(action==='record-reset'){
  this.setData({queryText:'',queryDisposition:'ALL',querySearchField:null,querySearchLabel:'全部字段'});await loadRecordQuery(this,{text:'',disposition:'ALL',fields:this.data.queryApplied?.fields??null,search_field_id:null});return true;
 }
 if(action==='record-disposition'){
  if(!recordDispositions.some(d=>d.id===id))throw new Error('记录状态筛选无效。');this.setData({queryDisposition:id,queryDirty:true});return true;
 }
 if(action==='record-search-fields-toggle'){this.setData({searchFieldsOpen:!this.data.searchFieldsOpen});return true;}
 if(action==='record-search-field'){
  if(id!=='ALL'&&!fieldOrder().some(f=>f.field_id===id))throw new Error('搜索字段不属于当前规范。');this.setData({querySearchField:id==='ALL'?null:id,querySearchLabel:id==='ALL'?'全部字段':fieldOrder().find(f=>f.field_id===id).label,searchFieldsOpen:false,queryDirty:true});return true;
 }
 if(action==='record-columns'){
  const selected=this.data.queryReceipt?.selected_fields??fieldOrder().map(f=>f.field_id);this.setData({recordColumnsOpen:true,recordColumnDraft:[...selected],recordColumnViews:fieldOrder().map(f=>({id:f.field_id,label:f.label,selected:selected.includes(f.field_id)}))});return true;
 }
 if(action==='record-column-toggle'){
  if(!this.data.recordColumnsOpen||!fieldOrder().some(f=>f.field_id===id))throw new Error('请先打开选列面板。');const set=new Set(this.data.recordColumnDraft);if(set.has(id))set.delete(id);else set.add(id);this.setData({recordColumnDraft:fieldOrder().filter(f=>set.has(f.field_id)).map(f=>f.field_id),recordColumnViews:fieldOrder().map(f=>({id:f.field_id,label:f.label,selected:set.has(f.field_id)}))});return true;
 }
 if(action==='record-columns-all'){this.setData({recordColumnDraft:fieldOrder().map(f=>f.field_id),recordColumnViews:fieldOrder().map(f=>({id:f.field_id,label:f.label,selected:true}))});return true;}
 if(action==='record-columns-cancel'){this.setData({recordColumnsOpen:false,recordColumnDraft:[],recordColumnViews:[]});return true;}
 if(action==='record-columns-apply'){
  if(!this.data.recordColumnDraft.length)throw new Error('至少保留一个显示字段。');const filters={...this.data.queryApplied,fields:[...this.data.recordColumnDraft]};await loadRecordQuery(this,filters);this.setData({recordColumnsOpen:false,recordColumnDraft:[],recordColumnViews:[]});return true;
 }
 if(action==='load-more-records'){if(this.data.queryApplied)await loadRecordQuery(this,this.data.queryApplied,true);return true;}
 return false;
}
