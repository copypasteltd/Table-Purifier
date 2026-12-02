import { provider,options,request,loginCode,getStored,readStoredStrict,store,forget,uuid,apiBase,upload as transferUpload } from './platform.js';
import {createJournal,journalContext,digestText} from './journal.js';
import {createUploadQueue,validateReceipt,uploadRows} from './upload-queue.js';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const service=digestText(provider+'|'+options.appAlias+'|'+apiBase),loginKey='p07-login-'+service,authKey='p07-auth-required-'+service;
const savedLogin=getStored(loginKey),savedBlock=getStored(authKey);
export const state={session:null,task:null,draftGoal:'',draftMode:'DISCOVER',proposal:null,confirmation:null,quote:null,order:null,run:null,resultSchema:null,resultVersion:null,selectedIssue:null,selectedTemplate:null,selectedPrivateVersion:null,privateApplied:null,capability:null,consent:null,reworkSession:null,reworkForRun:null,accountId:null,authRequired:!!savedBlock,accountChanged:false,recoveryResult:null,uploadReceipts:[]};
let token=savedLogin&&typeof savedLogin.token==='string'&&/^[a-f0-9]{64}$/.test(savedLogin.token)?savedLogin.token:null;
let expires=savedLogin?.expires??null,expectedOwner=savedLogin?.owner_id??savedBlock?.owner_id??null,verified=false,loginPromise=null,scope=null,journal=null,uploadQueue=null,identityEpoch=0;
function fault(code,message){const e=new Error(message);e.code=code;return e;}
function resetMemory(){for(const k of ['session','task','proposal','confirmation','quote','order','run','resultSchema','resultVersion','selectedIssue','selectedTemplate','selectedPrivateVersion','privateApplied','capability','consent','reworkSession','reworkForRun','recoveryResult'])state[k]=null;state.draftGoal='';state.draftMode='DISCOVER';state.correction=false;state.uploadReceipts=[];}
function expire(){identityEpoch++;token=null;verified=false;state.authRequired=true;forget(loginKey);store(authKey,{owner_id:state.accountId??expectedOwner??null});}
async function raw(path,method='GET',body,key){const epoch=identityEpoch;try{const result=await request(path,method,body,token,key);if(epoch!==identityEpoch)throw fault('AUTH_CONTEXT_CHANGED','账号上下文已变化，迟到响应不会应用到当前账号。');return result;}catch(e){if(epoch===identityEpoch&&e.code==='AUTH_REQUIRED')expire();throw e;}}
async function bindAccount(){
 const context=await raw('/transport/v1/auth/context');
 if(!UUID.test(context?.account_id)||context.provider!==provider||context.app_alias!==options.appAlias)throw fault('AUTH_CONTEXT_INVALID','当前账号上下文不可核对，已停止新提交。');
 const changed=!!expectedOwner&&expectedOwner!==context.account_id||!!state.accountId&&state.accountId!==context.account_id;
 if(changed){identityEpoch++;resetMemory();state.accountChanged=true;}state.accountId=context.account_id;state.consent=UUID.test(context.process_consent_id)?context.process_consent_id:null;
 expectedOwner=context.account_id;scope=journalContext(context.account_id,provider,options.appAlias,apiBase);journal=createJournal({get:readStoredStrict,set:store,remove:forget},scope,context.account_id);uploadQueue=createUploadQueue({get:readStoredStrict,set:store,remove:forget},scope,context.account_id,uuid);verified=true;
 store(loginKey,{token,expires,owner_id:context.account_id});return context;
}
export async function authenticate(){
 if(state.authRequired)throw fault('AUTH_REQUIRED','登录已失效。请明确重新授权，再查询原动作；不会自动重发。');
 if(token&&expires&&(!Number.isFinite(Date.parse(expires))||Date.parse(expires)<=Date.now())){expire();throw fault('AUTH_REQUIRED','登录已到期，请重新授权后核对原动作。');}
 if(verified&&token)return;
 if(!loginPromise)loginPromise=(async()=>{const generation=identityEpoch;
  if(!token){const code=await loginCode(),key=uuid(),r=await request('/v1/p07/auth/platform-sessions','POST',{provider,app_alias:options.appAlias,one_time_code:code},null,key);
   if(!/^[a-f0-9]{64}$/.test(r?.session_token)||!UUID.test(r.account_id)||!Number.isFinite(Date.parse(r.expires_at)))throw fault('AUTH_CONTEXT_INVALID','平台登录回执不可核对。');
   if(generation!==identityEpoch)throw fault('AUTH_CONTEXT_CHANGED','登录流程已交接，旧授权结果不会用于当前账号。');
   token=r.session_token;expires=r.expires_at;
  }
  await bindAccount();
 })().finally(()=>{loginPromise=null;});await loginPromise;
}
export async function reauthenticate(){identityEpoch++;state.accountChanged=false;state.authRequired=false;forget(authKey);token=null;verified=false;try{await authenticate();}catch(e){expire();throw e;}return {changed:state.accountChanged};}
const currentKey=()=>scope?'p07-current-'+scope:null;
function safeIds(raw){if(!raw||raw.protocol!=='P07-CURRENT-1'||raw.scope!==scope||raw.owner_id!==state.accountId)return {};const result={};for(const k of ['session','task','run','order','reworkSession','reworkForRun'])if(UUID.test(raw[k]))result[k]=raw[k];if(raw.purpose==='PLATFORM_CORRECTION')result.purpose=raw.purpose;return result;}
function saveIds(ids){if(!scope)return;const expected={protocol:'P07-CURRENT-1',scope,owner_id:state.accountId,...ids};store(currentKey(),expected);const observed=readStoredStrict(currentKey());if(JSON.stringify(observed)!==JSON.stringify(expected))throw fault('RECOVERY_STORAGE_INVALID','当前资源引用未可靠保存，请先核对原动作。');}
function responseRefs(path,body,result){
 const old=safeIds(getStored(currentKey())),ids={...old};for(const row of [body,result])if(row&&typeof row==='object'){
  for(const [from,to]of [['session_id','session'],['agent_session_id','session'],['new_session_id','session'],['task_id','task'],['run_id','run'],['order_id','order']])if(UUID.test(row[from]))ids[to]=row[from];
 }
 if(path.endsWith('/rework-sessions')||path.endsWith('/bulk-decision-previews')||path.endsWith('/issue-review-previews')){ids.session=old.session;ids.reworkSession=result.new_session_id??result.session_id;ids.reworkForRun=path.split('/').at(-2);}
 if(path.endsWith('/agent-sessions')||path.endsWith('/correction-sessions')||path.endsWith('/decisions')||path.endsWith('/bulk-decisions')||path.endsWith('/issue-reviews')){delete ids.task;delete ids.run;delete ids.order;if(path.endsWith('/correction-sessions'))ids.purpose='PLATFORM_CORRECTION';}
 if(UUID.test(result?.upload_id)&&path.endsWith('/upload-sessions')){const task=path.split('/').at(-2),session=state.session?.session_id??old.session;
  if(!UUID.test(task)||!UUID.test(session)||!body||result.limits?.sha256!==body.sha256||result.limits?.bytes!==body.bytes||result.limits?.mime!==body.mime)throw fault('UPLOAD_RECOVERY_INVALID','上传许可与原请求不符，未发送文件。');
  uploadQueue.register({upload_id:result.upload_id,task_id:task,session_id:session,role:body.role,expected_bytes:body.bytes,expected_sha256:body.sha256,mime:body.mime});}
 if(UUID.test(result?.deletion_request_id))rememberDeletion(result);saveIds(ids);
}
async function send(path,method='GET',body,key){
 await authenticate();if(method==='GET')return raw(path,method,body);
 const originalJournal=journal,entry=originalJournal.begin(method,path,body,key??uuid());
 let result;
 try{result=await raw(path,method,body,entry.key);}
 catch(e){
  const ambiguous=['IDEMPOTENCY_CONFLICT','IDEMPOTENCY_EXPIRED','AUTH_REQUIRED','REQUEST_CANCELED'];
  if(!path.endsWith('/checkout')&&Number.isInteger(e.httpStatus)&&e.httpStatus>=400&&e.httpStatus<500&&![408].includes(e.httpStatus)&&!ambiguous.includes(e.code))originalJournal.clear();
  throw e;
 }
 // Keep UNKNOWN if local acknowledgement persistence fails after the server committed.
 responseRefs(path,body,result);originalJournal.clear();return result;
}
export async function api(path,method='GET',body,key,publicCall=false){if(publicCall)return request('/v1/p07'+path,method,body,null,null);return send('/v1/p07'+path,method,body,key);}
export function remember(){if(!scope||journal?.current())return;const ids={purpose:state.correction?'PLATFORM_CORRECTION':null};for(const [from,to]of [['session','session'],['task','task'],['run','run'],['order','order'],['reworkSession','reworkSession']]){const id=state[from]?.[from==='reworkSession'?'session_id':from+'_id'];if(UUID.test(id))ids[to]=id;}if(UUID.test(state.reworkForRun))ids.reworkForRun=state.reworkForRun;saveIds(ids);}
export async function restore(){
 await authenticate();await bindAccount();const ids=safeIds(getStored(currentKey()));state.correction=ids.purpose==='PLATFORM_CORRECTION';
 if(journal.current())return;
 if(ids.session){state.session=await api('/agent-sessions/'+ids.session);if(state.session.required_input_mode==='PROVIDED')state.draftMode='PROVIDED';}
 if(ids.task)state.task=await api('/tasks/'+ids.task);
 if(ids.run)state.run=await api('/runs/'+ids.run);
 if(ids.order)state.order=await api('/orders/'+ids.order);
 if(ids.reworkSession){state.reworkSession=await api('/agent-sessions/'+ids.reworkSession);state.reworkForRun=ids.reworkForRun??null;}
}
export async function refreshTask(){if(state.task)state.task=await api('/tasks/'+state.task.task_id);return state.task;}
export async function readPlan(){return send('/transport/v1/tasks/'+state.task.task_id+'/plan');}
export async function orderContext(id){return send('/transport/v1/orders/'+id+'/context');}
export async function resultSchema(){const r=await send('/transport/v1/runs/'+state.run.run_id+'/schema?result_version='+state.run.result_version);state.resultSchema=r.schema;return r.schema;}
export async function prepareRework(id,key,clientRequestId,skillReleaseId){return send('/transport/v1/runs/'+id+'/rework-sessions','POST',{client_request_id:clientRequestId,skill_release_id:skillReleaseId},key);}
export async function businessTransport(path,method='GET',body,key){return send('/transport/v1'+path,method,body,key);}
/** Read-only POST: no request journal, operation key, resource persistence or automatic replay. */
export async function queryRecords(runId,body){await authenticate();if(!UUID.test(runId))throw fault('INVALID_RESULT_SCOPE','请选择有效的结果。');return raw('/transport/v1/runs/'+runId+'/records/query','POST',body);}
export function deletionReference(){const value=scope?getStored('p07-deletion-'+scope):null;return value?.owner_id===state.accountId&&UUID.test(value.id)?value.id:null;}
export function rememberDeletion(job){if(scope&&UUID.test(job?.deletion_request_id))store('p07-deletion-'+scope,{owner_id:state.accountId,id:job.deletion_request_id});}
export function clearDraft(preserveReferences=false){resetMemory();if(!preserveReferences)remember();}
export function pendingRecovery(){return journal?.current()??null;}
export function recoveryView(){
 let entry;try{entry=pendingRecovery();}catch{return {status:'LOCAL_INVALID',title:'原请求凭据不可读取',message:'本机凭据异常，已停止新提交。请在原账号核对任务与订单或联系售后，不要清除凭据后重付。',keySuffix:'不可核对',canCancel:false,canAcknowledge:false};}if(!entry)return null;
 const messages={UNKNOWN:'上次提交未收到可靠结果。先查询原动作，不要重复提交。',COMMITTED:'原动作已提交。请读取当前任务或订单；不会重发原请求。',RETIRED:'原动作曾提交，正文回执已清理。只能读取当前资源，不会重放。',CANCELED:'原请求已停止，迟到请求不能再执行。正文没有保存在本机，需要时由你重新填写。',NOT_OBSERVED:'暂未查到提交凭据，不表示原请求一定未执行。可稍后再查，或明确停止尚未提交的原请求。',BUSY:'原请求仍在核对或提交中，请稍后查询，不要重发。',LEGACY_UNAVAILABLE:'历史动作缺少安全恢复凭据。请核对任务与原订单或联系售后，不自动重发。',ORDER_REFERENCE:'已找回原订单引用；这不证明付款成功。请读取原订单实际状态，不会自动打开收银。'};
 const observed=state.recoveryResult?.key===entry.key?state.recoveryResult:null;
 return {status:entry.status,title:'上次提交待核对',message:messages[entry.status],keySuffix:entry.key.slice(-8),canCancel:entry.status==='NOT_OBSERVED'&&observed?.cancel_supported===true,
  canAcknowledge:!!observed&&['COMMITTED','RETIRED','CANCELED','ORDER_REFERENCE'].includes(entry.status)};
}
function validateObservation(data){
 if(data?.protocol!=='P07-REQUEST-RECOVERY-1'||data.replay_allowed!==false||!['COMMITTED','RETIRED','CANCELED','NOT_OBSERVED','BUSY','LEGACY_UNAVAILABLE','ORDER_REFERENCE'].includes(data.status)||!data.references||typeof data.references!=='object')throw fault('RECOVERY_RESPONSE_INVALID','原动作核对响应不可用，未解除提交保护。');
 const refs={},allowed=['session_id','task_id','run_id','order_id','operation_id','template_id','deletion_request_id','upload_id','source_id','contract_id','binding_id','quote_id','ticket_id','consent_id','authorization_id','preview_id','revision_intent_id'];
 for(const [key,value]of Object.entries(data.references)){if(!allowed.includes(key)||!UUID.test(value))throw fault('RECOVERY_RESPONSE_INVALID','原动作引用不可核对。');refs[key]=value;}return {...data,references:refs};
}
export async function recoverOriginal(cancel=false){
 await authenticate();const entry=journal.current();if(!entry)return null;
 const identity={method:entry.method,path:entry.path,intent_sha256:entry.intent_sha256};
 const url='/transport/v1/request-recovery/'+entry.key;
 const data=validateObservation(cancel?await raw(url+'/cancel','POST',{...identity,confirm:true}):await raw(url+'?'+Object.entries(identity).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&')));
 state.recoveryResult={...data,key:entry.key};journal.mark(data.status);return recoveryView();
}
export async function acknowledgeRecovery(){
 await authenticate();const entry=journal.current(),result=state.recoveryResult;
 if(!entry||result?.key!==entry.key||!['COMMITTED','RETIRED','CANCELED','ORDER_REFERENCE'].includes(result.status))throw fault('RECOVERY_REQUIRED','请先核对原动作结果。');
 const refs=result.references,workflow=/\/(agent-sessions|correction-sessions|bulk-decisions|issue-reviews|decisions)$/.test(entry.path);const ids={};
 for(const [key,name]of [['session_id','session'],['task_id','task'],['run_id','run'],['order_id','order']])if(refs[key])ids[name]=refs[key];
 if(workflow){delete ids.task;delete ids.run;delete ids.order;if(entry.path.endsWith('/correction-sessions'))ids.purpose='PLATFORM_CORRECTION';}
 if(result.status!=='CANCELED'){
  const previous=safeIds(getStored(currentKey()));
   if(entry.path.endsWith('/rework-sessions')||entry.path.endsWith('/bulk-decision-previews')||entry.path.endsWith('/issue-review-previews')){delete ids.session;ids.reworkSession=refs.session_id;ids.reworkForRun=refs.run_id;}
   saveIds(workflow?ids:{...previous,...ids});
  if(refs.deletion_request_id){rememberDeletion(refs);resetMemory();saveIds({});}
 }
 if(refs.upload_id){const receipt=validateReceipt(await raw('/transport/v1/uploads/'+refs.upload_id+'/receipt'),uploadQueue.get(refs.upload_id));uploadQueue.observe(receipt);if(entry.path.endsWith('/resume'))uploadQueue.rotate(refs.upload_id,'resume');}
 if(result.status==='CANCELED')for(const item of uploadQueue.list())for(const action of ['resume','abandon','complete','link'])if(item[action+'_key']===entry.key)uploadQueue.rotate(item.upload_id,action);
 journal.clear();state.recoveryResult=null;resetMemory();await restore();
 // Resolve actual original-order/task context, never a stale checkout response or a new write.
 if(refs.order_id){state.order=await api('/orders/'+refs.order_id);const ctx=await orderContext(refs.order_id);state.task=await api('/tasks/'+ctx.task_id);state.session=await api('/agent-sessions/'+ctx.session_id);state.run=ctx.run_id?await api('/runs/'+ctx.run_id):null;remember();}
 return {status:result.status};
}

export function uploadQueueView(taskId=state.task?.task_id){if(!uploadQueue||!taskId)return [];return uploadRows(uploadQueue.list().filter(i=>i.task_id===taskId),state.uploadReceipts);}
export async function refreshUploads(taskId=state.task?.task_id){
 await authenticate();if(!taskId)return [];
 const result=await raw('/transport/v1/tasks/'+taskId+'/uploads');if(result?.protocol!=='P07-UPLOAD-LIST-1'||result.task_id!==taskId||result.complete!==true||!Array.isArray(result.items)||result.items.length>11)throw fault('UPLOAD_RECOVERY_INVALID','原任务上传清单不完整，未自动恢复。');
 const receipts=result.items.map(r=>validateReceipt(r,uploadQueue.get(r.upload_id)));if(new Set(receipts.map(r=>r.upload_id)).size!==receipts.length||receipts.some(r=>r.task_id!==taskId||state.session&&r.session_id!==state.session.session_id))throw fault('UPLOAD_RECOVERY_INVALID','上传清单不属于当前任务。');
 const present=new Set(receipts.map(r=>r.upload_id));
 for(const known of uploadQueue.list().filter(i=>i.task_id===taskId&&!present.has(i.upload_id)&&!['ABANDONED','CLOSED'].includes(i.phase))){
  const receipt=validateReceipt(await raw('/transport/v1/uploads/'+known.upload_id+'/receipt'),known);receipts.push(receipt);
 }
 for(const receipt of receipts)uploadQueue.observe(receipt);state.uploadReceipts=receipts;return uploadQueueView(taskId);
}
export async function readUploadReceipt(id){
 await authenticate();const known=uploadQueue.get(id);if(!known||known.task_id!==state.task?.task_id||known.session_id!==state.session?.session_id)throw fault('UPLOAD_SCOPE_MISMATCH','请选择当前任务的原上传。');
 const receipt=validateReceipt(await raw('/transport/v1/uploads/'+id+'/receipt'),known);uploadQueue.observe(receipt);state.uploadReceipts=[...state.uploadReceipts.filter(r=>r.upload_id!==id),receipt];return receipt;
}
export function matchingUpload(role,bytes,digest){return uploadQueue?.list().find(i=>i.task_id===state.task?.task_id&&i.role===role&&i.expected_bytes===bytes&&i.expected_sha256===digest&&!['REMOVED','ABANDONED','CLOSED'].includes(i.phase))??null;}
export async function transferOriginalUpload(path,grant){
 await authenticate();if(journal.current())throw fault('RECOVERY_REQUIRED','请先核对上次JSON提交，当前不会传输文件。');
 const originalQueue=uploadQueue,known=originalQueue.get(grant?.upload_id),epoch=identityEpoch;
 if(!known||known.task_id!==state.task?.task_id||known.session_id!==state.session?.session_id||grant.limited_upload_target!==apiBase+'/transport/v1/uploads/'+known.upload_id||grant.limits?.bytes!==known.expected_bytes||grant.limits?.sha256!==known.expected_sha256||grant.limits?.mime!==known.mime||typeof grant.upload_token!=='string')throw fault('UPLOAD_RECOVERY_INVALID','上传许可与原任务计量不符，未发送文件。');
 originalQueue.markUnknown(known.upload_id);
 try{const observed=await transferUpload(path,grant);if(epoch!==identityEpoch)throw fault('AUTH_CONTEXT_CHANGED','账号已变化，旧上传回执不会用于新账号。');
  if(observed?.upload_id!==known.upload_id||observed.observed_bytes!==known.expected_bytes||observed.observed_sha256!==known.expected_sha256)throw fault('UPLOAD_RECEIPT_MISMATCH','上传响应与原许可不符，请查询原回执。');
  return readUploadReceipt(known.upload_id);
 }catch(e){if(epoch===identityEpoch)state.uploadReceipts=state.uploadReceipts.filter(r=>r.upload_id!==known.upload_id);throw e;}
}
export async function resumeOriginalUpload(id,path,bytes,digest){
 const receipt=await readUploadReceipt(id);if(!receipt.can_resume)throw fault('UPLOAD_RESUME_UNAVAILABLE','原上传不是待续传状态，请先核对回执。');
 const item=uploadQueue.get(id);if(bytes!==item.expected_bytes||digest!==item.expected_sha256)throw fault('UPLOAD_IDENTITY_MISMATCH','请重新选择与原upload大小、摘要完全一致的文件。不会创建新上传。');
 const grant=await businessTransport('/uploads/'+id+'/resume','POST',{expected_bytes:bytes,expected_sha256:digest},item.resume_key);uploadQueue.rotate(id,'resume');return transferOriginalUpload(path,grant);
}
export async function finishOriginalUpload(id){
 let receipt=await readUploadReceipt(id);if(!receipt.editable)throw fault('UPLOAD_RESUME_UNAVAILABLE','当前任务不可继续文件接收或资料关联。');
 const item=uploadQueue.get(id);
 if(receipt.status==='RECEIVED'){await api('/uploads/'+id+'/complete','POST',{observed_hash:item.expected_sha256},item.complete_key);receipt=await readUploadReceipt(id);}
 if(receipt.status!=='COMPLETED')throw fault('UPLOAD_NOT_RECEIVED','原文件尚未完整接收，请先查询回执。');
 if(receipt.removed)throw fault('UPLOAD_SCOPE_REMOVED','此原件已由用户明确移除，不会恢复原范围。');if(receipt.linked)return receipt;
 const task=await refreshTask();
 if(task.task_id!==receipt.task_id||state.session?.session_id!==receipt.session_id)throw fault('UPLOAD_SCOPE_MISMATCH','页面任务已切换，旧文件不会加入当前范围。');
 if(receipt.role==='TEMPLATE')await api('/tasks/'+task.task_id+'/standard','POST',{expected_task_version:task.version,template_source_id:receipt.source_id},item.link_key);
 else await api('/tasks/'+task.task_id+'/sources','POST',{role:'SOURCE',source_id:receipt.source_id,expected_task_version:task.version},item.link_key);
 return readUploadReceipt(id);
}
export async function abandonOriginalUpload(id){
 const receipt=await readUploadReceipt(id);if(!receipt.editable||receipt.source_id!==null||['COMPLETED','BUSY','CLOSED','ABANDONED'].includes(receipt.status))throw fault('UPLOAD_RESUME_UNAVAILABLE','此原上传不能直接放弃，请先核对回执。');const item=uploadQueue.get(id);
 await businessTransport('/uploads/'+id+'/abandon','POST',{expected_bytes:item.expected_bytes,expected_sha256:item.expected_sha256},item.abandon_key);return readUploadReceipt(id);
}
