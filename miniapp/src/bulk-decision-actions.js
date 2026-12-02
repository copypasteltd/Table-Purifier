import {state,api,businessTransport,clearDraft,remember,pendingRecovery} from './client.js';
import {confirm,navigate} from './platform.js';
import {canonical,digestText} from './journal.js';
import {bulkRequest,bulkPreviewView,clearBulkPreview} from './bulk-decision-view.js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function refreshBulkSession(page){
 if(state.reworkSession&&state.reworkForRun===state.run?.run_id){const owner=state.accountId,run=state.run,sessionId=state.reworkSession.session_id,epoch=page.bulkEpoch;const current=await api('/agent-sessions/'+sessionId);if(owner!==state.accountId||run?.run_id!==state.run?.run_id||run?.result_version!==state.run?.result_version||sessionId!==state.reworkSession?.session_id||epoch!==page.bulkEpoch)return;state.reworkSession=current;page.setData({reworkReady:state.reworkSession.status==='READY_FOR_INPUT',reworkPhase:state.reworkSession.status==='INITIALIZING'?'新调整会话正在完整预载，请等待。':state.reworkSession.status==='READY_FOR_INPUT'?'新调整会话已就绪；原结果不会直接修改。':'原调整会话不可继续，请重新准备。'});}
 else page.setData({reworkReady:false,reworkPhase:'先明确准备新调整会话，完整就绪后才可提交预览。'});
}
async function transportWrite(page,action,path,body){const result=await businessTransport(path,'POST',body,page.key(action));page.done(action);return result;}
export async function bulkDecisionAction(action,id){
 if(action==='bulk-open'){
  if(!state.run?.result_version||!this.data.queryReceipt)throw new Error('请先读取已保存结果。');clearBulkPreview(this);const epoch=this.bulkEpoch,owner=state.accountId,run=state.run;
  const options=await businessTransport('/runs/'+run.run_id+'/bulk-decision-options?result_version='+run.result_version);
  if(epoch!==this.bulkEpoch||owner!==state.accountId||run.run_id!==state.run?.run_id||run.result_version!==state.run?.result_version)return true;
  if(options?.protocol!=='P07-BULK-OPTIONS-1'||options.run_id!==run.run_id||options.result_version!==run.result_version||!Array.isArray(options.options)||options.options.length>200||options.options.some(o=>typeof o.option_id!=='string'||typeof o.code!=='string'||!state.resultSchema.fields.some(f=>f.field_id===o.field_id)))throw new Error('批量问题类型不可核对。');
  this.setData({bulkOpen:true,bulkOptions:options.options,bulkOption:null,bulkAction:'',bulkValue:''});await refreshBulkSession(this);return true;
 }
 if(action==='bulk-close'){clearBulkPreview(this);this.setData({bulkOpen:false,bulkOptions:[],bulkOption:null,bulkAction:'',bulkValue:''});return true;}
 if(action==='bulk-option'){const option=this.data.bulkOptions.find(o=>o.option_id===id);if(!option)throw new Error('请选择当前结果的问题类型。');clearBulkPreview(this);this.setData({bulkOption:option});return true;}
 if(action==='bulk-user'||action==='bulk-keep'){clearBulkPreview(this);this.setData({bulkAction:action==='bulk-user'?'USER_VALUE':'KEEP_UNRESOLVED'});return true;}
 if(action==='bulk-ack'){if(!this.data.bulkPreview)throw new Error('请先核对完整批量影响。');this.setData({bulkAcknowledged:!this.data.bulkAcknowledged});return true;}
 if(action==='bulk-preview'){
  await refreshBulkSession(this);const run=state.run,owner=state.accountId,receipt=this.data.queryReceipt,request=bulkRequest(this.data,run,state.resultSchema,state.reworkSession);clearBulkPreview(this);const epoch=this.bulkEpoch;
  const result=await transportWrite(this,'bulk-preview','/runs/'+run.run_id+'/bulk-decision-previews',request);
  if(epoch!==this.bulkEpoch||owner!==state.accountId||run.run_id!==state.run?.run_id||run.result_version!==state.run?.result_version||receipt.query_sha256!==this.data.queryReceipt?.query_sha256)return true;
  this.setData({bulkPreview:bulkPreviewView(result,request,run,receipt),bulkAcknowledged:false});return true;
 }
 if(action==='bulk-submit'){
  const p=this.data.bulkPreview;if(!p?.preview||!this.data.bulkAcknowledged)throw new Error('请先核对完整预览并明确承认例外未处理。');
  const request=bulkRequest(this.data,state.run,state.resultSchema,state.reworkSession);if(digestText(canonical(request))!==p.request_sha256||Date.parse(p.preview.expires_at)<=Date.now())throw new Error('范围、动作或会话已变化，请重新预览。');
  const owner=state.accountId,runId=state.run.run_id,version=state.run.result_version,epoch=this.bulkEpoch;
  if(!await confirm('确认安排 '+p.affected_records+' 条记录的新流程','完整匹配 '+p.matched_records+' 条，其中 '+p.exception_records+' 条例外不会应用本动作。只安排新会话；仍需重传必要原件、完整分析、确认和估费。原结果不变，不直接生产或收款。','确认安排新流程'))return true;
  if(epoch!==this.bulkEpoch||owner!==state.accountId||runId!==state.run?.run_id||version!==state.run?.result_version||pendingRecovery())throw new Error('当前上下文已变化，请重新核对。');
  const result=await transportWrite(this,'bulk-submit','/runs/'+runId+'/bulk-decisions',{preview_id:p.preview.preview_id,preview_hash:p.preview.preview_hash,expected_result_version:version,new_session_id:p.new_session_id,scope_sha256:p.scope_sha256,affected_records:p.affected_records,exceptions_acknowledged:true,confirm:true});
  if(!UUID.test(result?.new_session_id)||result.new_session_id!==p.new_session_id||!UUID.test(result.revision_intent_id)||result.requires_seven_step_flow!==true)throw new Error('原批量提交回执不可核对，请查询原动作。');
  if(epoch!==this.bulkEpoch||owner!==state.accountId||runId!==state.run?.run_id||version!==state.run?.result_version)return true;
  clearDraft(true);state.session=await api('/agent-sessions/'+result.new_session_id);remember();clearBulkPreview(this);this.setData({bulkOpen:false});await navigate('MP01');return true;
 }
 return false;
}
