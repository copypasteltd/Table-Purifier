import { provider,options,request,loginCode,getStored,readStoredStrict,store,forget,uuid,apiBase } from './platform.js';
import {createJournal,journalContext,digestText} from './journal.js';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const service=digestText(provider+'|'+options.appAlias+'|'+apiBase),loginKey='p07-login-'+service,authKey='p07-auth-required-'+service;
const savedLogin=getStored(loginKey),savedBlock=getStored(authKey);
export const state={session:null,task:null,draftGoal:'',draftMode:'DISCOVER',proposal:null,confirmation:null,quote:null,order:null,run:null,resultSchema:null,resultVersion:null,selectedIssue:null,selectedTemplate:null,capability:null,consent:null,reworkSession:null,reworkForRun:null,accountId:null,authRequired:!!savedBlock,accountChanged:false,recoveryResult:null};
let token=savedLogin&&typeof savedLogin.token==='string'&&/^[a-f0-9]{64}$/.test(savedLogin.token)?savedLogin.token:null;
let expires=savedLogin?.expires??null,expectedOwner=savedLogin?.owner_id??savedBlock?.owner_id??null,verified=false,loginPromise=null,scope=null,journal=null,identityEpoch=0;
function fault(code,message){const e=new Error(message);e.code=code;return e;}
function resetMemory(){for(const k of ['session','task','proposal','confirmation','quote','order','run','resultSchema','resultVersion','selectedIssue','selectedTemplate','capability','consent','reworkSession','reworkForRun','recoveryResult'])state[k]=null;state.draftGoal='';state.draftMode='DISCOVER';state.correction=false;}
function expire(){identityEpoch++;token=null;verified=false;state.authRequired=true;forget(loginKey);store(authKey,{owner_id:state.accountId??expectedOwner??null});}
async function raw(path,method='GET',body,key){const epoch=identityEpoch;try{const result=await request(path,method,body,token,key);if(epoch!==identityEpoch)throw fault('AUTH_CONTEXT_CHANGED','账号上下文已变化，迟到响应不会应用到当前账号。');return result;}catch(e){if(epoch===identityEpoch&&e.code==='AUTH_REQUIRED')expire();throw e;}}
async function bindAccount(){
 const context=await raw('/transport/v1/auth/context');
 if(!UUID.test(context?.account_id)||context.provider!==provider||context.app_alias!==options.appAlias)throw fault('AUTH_CONTEXT_INVALID','当前账号上下文不可核对，已停止新提交。');
 const changed=!!expectedOwner&&expectedOwner!==context.account_id||!!state.accountId&&state.accountId!==context.account_id;
 if(changed){identityEpoch++;resetMemory();state.accountChanged=true;}state.accountId=context.account_id;state.consent=UUID.test(context.process_consent_id)?context.process_consent_id:null;
 expectedOwner=context.account_id;scope=journalContext(context.account_id,provider,options.appAlias,apiBase);journal=createJournal({get:readStoredStrict,set:store,remove:forget},scope,context.account_id);verified=true;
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
 if(path.endsWith('/rework-sessions')){ids.session=old.session;ids.reworkSession=result.session_id;ids.reworkForRun=path.split('/').at(-2);}
 if(path.endsWith('/agent-sessions')||path.endsWith('/correction-sessions')||path.endsWith('/decisions')){delete ids.task;delete ids.run;delete ids.order;if(path.endsWith('/correction-sessions'))ids.purpose='PLATFORM_CORRECTION';}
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
 if(ids.session)state.session=await api('/agent-sessions/'+ids.session);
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
 const refs={},allowed=['session_id','task_id','run_id','order_id','operation_id','template_id','deletion_request_id','upload_id','source_id','contract_id','binding_id','quote_id','ticket_id','consent_id','authorization_id'];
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
 const refs=result.references,workflow=/\/(agent-sessions|correction-sessions|decisions)$/.test(entry.path);const ids={};
 for(const [key,name]of [['session_id','session'],['task_id','task'],['run_id','run'],['order_id','order']])if(refs[key])ids[name]=refs[key];
 if(workflow){delete ids.task;delete ids.run;delete ids.order;if(entry.path.endsWith('/correction-sessions'))ids.purpose='PLATFORM_CORRECTION';}
 if(result.status!=='CANCELED'){
  const previous=safeIds(getStored(currentKey()));
   if(entry.path.endsWith('/rework-sessions')){delete ids.session;ids.reworkSession=refs.session_id;ids.reworkForRun=refs.run_id;}
   saveIds(workflow?ids:{...previous,...ids});
  if(refs.deletion_request_id){rememberDeletion(refs);resetMemory();saveIds({});}
 }
 journal.clear();state.recoveryResult=null;resetMemory();await restore();
 // Resolve actual original-order/task context, never a stale checkout response or a new write.
 if(refs.order_id){state.order=await api('/orders/'+refs.order_id);const ctx=await orderContext(refs.order_id);state.task=await api('/tasks/'+ctx.task_id);state.session=await api('/agent-sessions/'+ctx.session_id);state.run=ctx.run_id?await api('/runs/'+ctx.run_id):null;remember();}
 return {status:result.status};
}
