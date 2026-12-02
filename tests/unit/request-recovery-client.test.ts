import {beforeAll,describe,expect,it} from 'vitest';
import {build} from 'esbuild';
import {createContext,runInContext} from 'node:vm';
import {join} from 'node:path';
import {newId,canonicalJson,contentHash} from '../../src/shared/crypto.js';
import {intentDigest} from '../../src/shared/request-recovery.js';
import {PROJECT_ROOT} from '../../src/shared/config.js';
const accountA=newId(),accountB=newId(),session=newId();
const config={apiBaseUrl:'https://synthetic.invalid',buildId:'synthetic',skillReleaseId:'synthetic',ALIPAY:{appAlias:'test'},DOUYIN:{appAlias:'test'}};
const bundles=new Map<string,string>();
beforeAll(async()=>{for(const provider of ['ALIPAY','DOUYIN']){
 const code=await build({stdin:{contents:"export * from './miniapp/src/client.js';export * from './miniapp/src/journal.js';export {createPage} from './miniapp/src/controller.js';export {changeView} from './miniapp/src/schema-change-view.js';export {originalOrderRecovery} from './miniapp/src/order-recovery-view.js';export {privateHistoryView,privateVersionView} from './miniapp/src/private-schema-view.js';",resolveDir:PROJECT_ROOT},bundle:true,write:false,format:'cjs',platform:'neutral',target:'es2017',define:{__P07_PROVIDER__:JSON.stringify(provider)},plugins:[{name:'fixture-config',setup(b){b.onLoad({filter:/config\.generated\.json$/},()=>({contents:JSON.stringify(config),loader:'json'}));}}]});bundles.set(provider,code.outputFiles[0]!.text);
}});
function harness(provider:string){
 const storage=new Map<string,any>(),requests:any[]=[];let account=accountA,mode='normal',outcome='COMMITTED',writeCalls=0,loginCalls=0,payCalls=0,storageFail=false,confirmValue=true;let releaseHeld:(()=>void)|null=null;let taskFixture:any=null,proposalFixture:any=null,orderRecoveryFixture:any=null,cashierReturned=false,privateVersionFixture:any=null,privateHistoryFixture:any=null,appliedReference:any=null;
 const host:any={getSystemInfoSync:()=>({platform:'android',version:'synthetic',SDKVersion:'synthetic'}),
  getStorageSync:(key:any)=>{if(storageFail)throw new Error('synthetic storage read failure');const value=storage.get(typeof key==='string'?key:key.key);return provider==='ALIPAY'?{data:value}:value;},
  setStorageSync:(key:any,data:any)=>{if(storageFail)throw new Error('synthetic storage write failure');storage.set(typeof key==='string'?key:key.key,JSON.parse(JSON.stringify(typeof key==='string'?data:key.data)));},
  confirm:(p:any)=>p.success({confirm:confirmValue}),showModal:(p:any)=>p.success({confirm:confirmValue}),
  removeStorageSync:(key:any)=>storage.delete(typeof key==='string'?key:key.key),
  getAuthCode:(p:any)=>{loginCalls++;p.success({authCode:'synthetic'});},login:(p:any)=>{loginCalls++;p.success({code:'synthetic'});},
  navigateTo:(p:any)=>p.success({}),reLaunch:(p:any)=>p.success({}),
  tradePay:(p:any)=>{payCalls++;cashierReturned=true;p.success({});},requestOrder:(p:any)=>{payCalls++;p.success({orderId:'synthetic-original-order'});},getOrderPayment:(p:any)=>{payCalls++;cashierReturned=true;p.success({});},
  request(p:any){requests.push({url:p.url,method:p.method,data:p.data,headers:p.headers??p.header});let status=200,data:any;
   if(p.url.endsWith('/auth/platform-sessions'))data={account_id:account,session_token:'a'.repeat(64),expires_at:new Date(Date.now()+3600000).toISOString()};
   else if(p.url.endsWith('/auth/context'))data={account_id:account,provider,app_alias:'test',status:'ACTIVE',process_consent_id:null};
   else if(p.url.includes('/request-recovery/'))data={protocol:'P07-REQUEST-RECOVERY-1',status:p.url.endsWith('/cancel')?'CANCELED':outcome,references:outcome==='COMMITTED'?{session_id:session}:{},replay_allowed:false,cancel_supported:true,observed_at:new Date().toISOString()};
   else if(p.method==='GET'&&p.url.includes('/transport/v1/private-templates/'))data=p.url.includes('/versions?')?privateHistoryFixture:privateVersionFixture;
   else if(p.method==='GET'&&p.url.includes('/transport/v1/tasks/')&&p.url.endsWith('/uploads'))data={protocol:'P07-UPLOAD-LIST-1',task_id:taskFixture?.task_id,complete:true,items:[]};
   else if(p.method==='GET'&&p.url.includes('/privacy/policies'))data={policy_version:'synthetic-policy'};
   else if(p.method==='GET'&&p.url.endsWith('/standard'))data={schema:appliedReference?privateVersionFixture?.schema:null,private_template_reference:appliedReference};
   else if(p.method==='GET'&&p.url.endsWith('/recovery'))data=orderRecoveryFixture;
   else if(p.method==='GET'&&p.url.includes('/orders/')&&!p.url.includes('?'))data={order_id:p.url.split('/').at(-1),payment_status:cashierReturned&&mode!=='cashier-pending'?'CONFIRMED':'PENDING',fulfillment_status:'NOT_STARTED',refund_status:'NONE',allowed_actions:mode==='trade-malformed'?[]:[{action:'CHECKOUT',enabled:!cashierReturned&&mode!=='trade-revoked',reason_code:null},{action:'RUN',enabled:cashierReturned&&mode==='cashier-paid',reason_code:null},{action:'QUERY_PAYMENT',enabled:true,reason_code:null}]};
   else if(p.method==='POST'&&p.url.endsWith('/checkout')&&mode.startsWith('cashier-')){writeCalls++;data={order_id:p.url.split('/').at(-2),provider,provider_checkout_payload:provider==='ALIPAY'?{tradeNO:'SYNTHETIC_ONLY'}:{mode:'DOUYIN_GENERAL_TRADE',data:'synthetic',byteAuthorization:'synthetic'},expires_at:null};}
   else if(p.method==='POST'&&p.url.endsWith('/checkout')&&mode==='query-only'){writeCalls++;data={order_id:p.url.split('/').at(-2),provider,provider_checkout_payload:{query_required:true},expires_at:null};}
   else if(p.method==='GET'&&taskFixture&&p.url.endsWith('/tasks/'+taskFixture.task_id))data=taskFixture;
   else if(p.method==='GET'&&proposalFixture&&p.url.endsWith('/schema-proposal'))data=proposalFixture;
   else if(p.method==='POST'){
    writeCalls++;if(mode==='held'){releaseHeld=()=>p.success(provider==='ALIPAY'?{status:200,data:{data:{session_id:session,status:'INITIALIZING',operation_id:newId()}}}:{statusCode:200,data:{data:{session_id:session,status:'INITIALIZING',operation_id:newId()}}});return;}if(mode==='timeout'){p.fail({});return;}if(mode==='auth'){status=401;data=null;}else if(mode==='conflict'){status=409;data=null;}else data=p.url.endsWith('/consents')?{consent_id:newId()}:p.url.endsWith('/copies')?{template_id:newId(),template_version_id:newId(),version:1}:p.url.endsWith('/standard')?{draft_id:taskFixture?.task_id,version:taskFixture?.version+1,schema:privateVersionFixture?.schema}:p.url.endsWith('/reconfirm')?{order_id:p.url.split('/').at(-2),task_id:taskFixture?.task_id??newId(),session_id:session,operation_id:newId(),old_order_reused:false,batch_started:false}:{session_id:session,status:'INITIALIZING',operation_id:newId()};
     if(status===200&&p.url.endsWith('/standard')&&privateVersionFixture)appliedReference={template_id:privateVersionFixture.template_id,template_version_id:privateVersionFixture.template_version_id,version:privateVersionFixture.version,content_sha256:privateVersionFixture.content_sha256,name_at_save:privateVersionFixture.name_at_save};
   }else if(p.url.includes('/agent-sessions/'))data={session_id:session,version:1,status:proposalFixture?'WAITING_CONFIRMATION':'READY_FOR_INPUT'};
   else if(p.url.includes('/capabilities'))data={flags:{},commercial_enabled:false};
   else if(p.url.endsWith('/tasks?limit=20')||p.url.endsWith('/orders?limit=20')||p.url.endsWith('/private-templates?limit=20'))data={items:[],next_cursor:null};
   else if(mode==='auth'){status=401;data=null;}
   else data={};
   const response=status===401?{error:{code:'AUTH_REQUIRED',message:'Synthetic expiry.'}}:status===409?{error:{code:'VERSION_CONFLICT',message:'Synthetic conflict.',current_versions:{task_version:8,secret:'private'}}}:{data};
   p.success(provider==='ALIPAY'?{status,data:response}:{statusCode:status,data:response});
  }};
 function load(){const module={exports:{} as any},context=createContext({module,exports:module.exports,my:host,tt:host,Uint8Array,Uint32Array,DataView,Date,Math,Set,Map,Promise,encodeURIComponent,setTimeout,clearTimeout});runInContext(bundles.get(provider)!,context);return module.exports;}
 return {load,storage,requests,setPrivateVersion:(v:any)=>{privateVersionFixture=v;},setPrivateHistory:(v:any)=>{privateHistoryFixture=v;},setOrderRecovery:(value:any)=>{orderRecoveryFixture=value;},setTask:(t:any)=>{taskFixture=t;},setProposal:(p:any)=>{proposalFixture=p;},setConfirm:(v:boolean)=>{confirmValue=v;},releaseHeld:()=>releaseHeld?.(),setAccount:(id:string)=>{account=id;},setMode:(m:string)=>{mode=m;},setOutcome:(s:string)=>{outcome=s;},setStorageFail:(v:boolean)=>{storageFail=v;},counts:()=>({writeCalls,loginCalls,payCalls})};
}
function privateVersionFixture(){const schema={schema_id:newId(),version:1,origin:'PRIVATE_TEMPLATE',purpose:'SYNTHETIC_PRIVATE_PURPOSE',row_kind:'one synthetic event',fields:[{field_id:'code',label:'编码',order:0,type:'TEXT',unit:null,required:false,nullable:true,description:'SYNTHETIC_PRIVATE_DEFINITION',text_format:{version:'P07-TEXT-FORMAT-1',pattern:'^ID[0-9]{2}$',max_codepoints:4}}],identity_keys:['code'],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};return {protocol:'P07-PRIVATE-SCHEMA-VERSION-1',template_id:newId(),template_version_id:newId(),version:1,head_version:3,name:'Current name',name_at_save:'Original name',created_at:new Date().toISOString(),content_sha256:contentHash(schema),sanitizer_version:'P07-PURE-SCHEMA-1',copied_from_version_id:null,copied_from_sha256:null,schema};}
for(const provider of ['ALIPAY','DOUYIN'])describe(provider+' production request journal and account recovery',()=>{
 it('persists no content and never replays an unknown write after page/restart, only a read and explicit acknowledgement',async()=>{
  const h=harness(provider),a=h.load(),key=newId(),body={client_request_id:newId(),skill_release_id:'synthetic',optional_goal:'SYNTHETIC_PRIVATE_GOAL'};
  h.setMode('timeout');await expect(a.api('/agent-sessions','POST',body,key)).rejects.toThrow();expect(h.counts().writeCalls).toBe(1);
  const entry=a.pendingRecovery();expect(entry.key).toBe(key);expect(entry.intent_sha256).toBe(intentDigest('POST','/v1/p07/agent-sessions',body,key));expect(JSON.stringify([...h.storage])).not.toContain('SYNTHETIC_PRIVATE_GOAL');
  await expect(a.api('/agent-sessions','POST',body,newId())).rejects.toMatchObject({code:'RECOVERY_REQUIRED'});expect(h.counts().writeCalls).toBe(1);
  const b=h.load();h.setMode('normal');await b.restore();expect(b.pendingRecovery().key).toBe(key);expect(b.state.session).toBeNull();expect(h.counts().writeCalls).toBe(1);
  await b.recoverOriginal();expect(b.recoveryView().canAcknowledge).toBe(true);await b.acknowledgeRecovery();expect(b.state.session.session_id).toBe(session);expect(b.pendingRecovery()).toBeNull();expect(h.counts().writeCalls).toBe(1);expect(h.counts().payCalls).toBe(0);
 });
 it('requires explicit authorization after expiry and keeps the original request under the original account',async()=>{
  const h=harness(provider),a=h.load();h.setMode('auth');await expect(a.api('/agent-sessions','POST',{client_request_id:newId(),skill_release_id:'synthetic'},newId())).rejects.toMatchObject({code:'AUTH_REQUIRED'});
  const key=a.pendingRecovery().key,logins=h.counts().loginCalls;
  const b=h.load();await expect(b.restore()).rejects.toMatchObject({code:'AUTH_REQUIRED'});expect(h.counts().loginCalls).toBe(logins);
  h.setMode('normal');await b.reauthenticate();await b.recoverOriginal();expect(b.pendingRecovery().key).toBe(key);expect(h.counts().writeCalls).toBe(1);expect(h.counts().payCalls).toBe(0);
 });
 it('isolates another account and clears its page drafts without reading or replaying the old journal',async()=>{
  const h=harness(provider),a=h.load();h.setMode('timeout');await expect(a.api('/agent-sessions','POST',{client_request_id:newId(),skill_release_id:'synthetic'},newId())).rejects.toThrow();const original=a.pendingRecovery().key;
  const page=a.createPage('MP02');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({task:newId()});page.setData({text:'OLD_ACCOUNT_PRIVATE_DRAFT',draft:{purpose:'private'}});
  h.setAccount(accountB);h.setMode('normal');await page.act('reauthorize');expect(page.data.text).toBe('');expect(page.data.draft).toBeNull();expect(a.state.accountId).toBe(accountB);expect(a.pendingRecovery()).toBeNull();
  expect(h.requests.filter(r=>r.url.includes('/request-recovery/'))).toHaveLength(0);expect(h.counts().writeCalls).toBe(1);
  h.setAccount(accountA);await a.reauthenticate();expect(a.pendingRecovery().key).toBe(original);page.onUnload();
 });
 it('never treats NOT_OBSERVED or BUSY as permission to write, and cancels only through the explicit fence action',async()=>{
  const h=harness(provider),a=h.load();h.setMode('timeout');await expect(a.api('/agent-sessions','POST',{client_request_id:newId(),skill_release_id:'synthetic'},newId())).rejects.toThrow();
  h.setMode('normal');h.setOutcome('NOT_OBSERVED');await a.recoverOriginal();expect(a.recoveryView()).toMatchObject({canCancel:true,canAcknowledge:false});await expect(a.acknowledgeRecovery()).rejects.toMatchObject({code:'RECOVERY_REQUIRED'});
  h.setOutcome('BUSY');await a.recoverOriginal();expect(a.recoveryView().canAcknowledge).toBe(false);expect(h.counts().writeCalls).toBe(1);
  await a.recoverOriginal(true);expect(a.recoveryView().status).toBe('CANCELED');await a.acknowledgeRecovery();expect(a.pendingRecovery()).toBeNull();expect(h.counts().writeCalls).toBe(1);
 });
 it('clears every dynamic source excerpt, issue fact, artifact and selection on account switch',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const page=a.createPage('MP10');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({run:newId()});
  page.setData({issue:{message:'PRIVATE_SOURCE'},issueFacts:[{value:'PRIVATE_FACT'}],excerpts:[{excerpt:'PRIVATE_EXCERPT'}],additionalFiles:[{name:'PRIVATE_NAME'}],primaryFiles:[{name:'PRIVATE_FILE'}],counts:{accepted:7},ruleViews:[{text:'PRIVATE_RULE'}],previewRows:[{value:'PRIVATE_ROW'}],selectedAction:'USER_VALUE',supportAccess:true});
  h.setAccount(accountB);await page.act('reauthorize');expect(JSON.stringify(page.data)).not.toContain('PRIVATE_');expect(page.data.counts).toBeNull();expect(page.data.excerpts).toEqual([]);expect(page.data.supportAccess).toBe(false);expect(page.route).toEqual({});page.onUnload();
 });
 it('rejects an old account late success without applying it to the new account or clearing its journal',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();h.setMode('held');const pending=a.api('/agent-sessions','POST',{client_request_id:newId(),skill_release_id:'synthetic'},newId());await Promise.resolve();await Promise.resolve();
  h.setAccount(accountB);h.setMode('normal');await a.reauthenticate();h.releaseHeld();await expect(pending).rejects.toMatchObject({code:'AUTH_CONTEXT_CHANGED'});expect(a.state.accountId).toBe(accountB);expect(a.state.session).toBeNull();expect(a.pendingRecovery()).toBeNull();
  h.setAccount(accountA);await a.reauthenticate();expect(a.pendingRecovery()).not.toBeNull();expect(h.counts().writeCalls).toBe(1);
 });
 it('refuses to send when journal storage is unreadable and leaves content only in page memory',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();h.setStorageFail(true);
  await expect(a.api('/agent-sessions','POST',{client_request_id:newId(),skill_release_id:'synthetic'},newId())).rejects.toThrow();expect(h.counts().writeCalls).toBe(0);
 });
 it('does not drop a checkout receipt on a merchant UNKNOWN conflict and never calls platform pay while recovering',async()=>{
  const h=harness(provider),a=h.load();h.setMode('conflict');await expect(a.api('/orders/'+newId()+'/checkout','POST',{expected_channel:provider},newId())).rejects.toMatchObject({code:'VERSION_CONFLICT'});expect(a.pendingRecovery()).not.toBeNull();
  h.setMode('normal');h.setOutcome('ORDER_REFERENCE');await a.recoverOriginal();expect(a.recoveryView().status).toBe('ORDER_REFERENCE');expect(h.counts().writeCalls).toBe(1);expect(h.counts().payCalls).toBe(0);
 });
 it.each(['trade-revoked','trade-malformed'])('rereads original order before checkout and refuses %s without a write or native pay',async mode=>{
  const h=harness(provider),a=h.load();await a.authenticate();a.state.order={order_id:newId(),payment_status:'PENDING',allowed_actions:[{action:'CHECKOUT',enabled:true}]};
  h.setMode(mode);const page=a.createPage('MP16');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({});await expect(page.act('continue-checkout')).rejects.toThrow();
  expect(h.requests.filter(r=>r.method==='GET'&&r.url.endsWith('/orders/'+a.state.order.order_id))).toHaveLength(1);expect(h.counts().writeCalls).toBe(0);expect(h.counts().payCalls).toBe(0);page.onUnload();
 });
 it.each(['cashier-paid','cashier-pending','cashier-denied'])('refreshes production controls only from the server original-order RUN action after %s',async mode=>{
  const h=harness(provider),a=h.load();await a.authenticate();const id=newId();a.state.order={order_id:id};h.setMode(mode);const page=a.createPage('MP04');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});page.setData({canRun:true,orderRecovery:{status:'RECONFIRM_AVAILABLE'}});
  await page.act('checkout');expect(h.counts().payCalls).toBe(provider==='ALIPAY'?1:2);expect(page.data.canRun).toBe(mode==='cashier-paid');expect(page.data.canCheckout).toBe(false);expect(page.data.orderRecovery).toBeNull();expect(page.data.order.payment_status).toBe(mode==='cashier-pending'?'PENDING':'CONFIRMED');expect(h.requests.filter(r=>r.method==='POST'&&r.url.endsWith('/runs'))).toHaveLength(0);page.onUnload();
 });
 it('keeps a query-only checkout result out of the native cashier',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();a.state.order={order_id:newId(),payment_status:'PENDING'};h.setMode('query-only');const page=a.createPage('MP16');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({});
  await page.act('continue-checkout');expect(h.counts().writeCalls).toBe(1);expect(h.counts().payCalls).toBe(0);expect(a.pendingRecovery()).toBeNull();page.onUnload();
 });
 it('preserves explicit format editor drafts, refuses implicit non-text removal and submits the exact field patch',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const page=a.createPage('MP07');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({});
  const field={field_id:'code',label:'编号',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:''},schema={schema_id:newId(),version:1,origin:'DISCOVERED',purpose:'合成格式',row_kind:'一条一行',fields:[field],identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
  page.loadEditor(schema,'fixture');const input=(property:string,value:string)=>page.onSchemaInput({currentTarget:{dataset:{id:'code',property}},detail:{value}});
  input('text_format_pattern','^[A-Z]{2}[0-9]{4}$');input('text_format_limit','6');expect(page.data.draft.fields[0].text_format).toEqual({version:'P07-TEXT-FORMAT-1',pattern:'^[A-Z]{2}[0-9]{4}$',max_codepoints:6});
  input('text_format_limit','0');expect(page.data.draft.fields[0].text_format.max_codepoints).toBe(6);page.loadEditor(schema,'fixture');expect(page.data.fields[0].formatPattern).toBe('^[A-Z]{2}[0-9]{4}$');
  await expect(page.act('field-type-INTEGER','code')).rejects.toThrow();expect(page.data.draft.fields[0].type).toBe('TEXT');expect(page.data.draft.fields[0].text_format).toBeTruthy();
  a.state.task={task_id:newId(),version:1,source_set_version:1,goal_version:1};a.state.proposal={version:1};h.setMode('conflict');await expect(page.act('save-schema-edit')).rejects.toThrow();const submitted=h.requests.find(r=>r.url.endsWith('/schema-proposal/revisions'));expect(submitted.data.patch[0].field.text_format).toEqual(page.data.draft.fields[0].text_format);expect(JSON.stringify(submitted.data.patch[0].field)).not.toContain('formatSummary');
  input('text_format_pattern','');await page.act('field-type-INTEGER','code');expect(page.data.draft.fields[0].type).toBe('INTEGER');expect(page.data.draft.fields[0].text_format).toBeUndefined();page.onUnload();
 });
 it('edits approved calculation drafts explicitly, preserves dependencies, and submits rule plus rounding without record writes',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const page=a.createPage('MP07');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({});
  const fields:any[]=['a','b','out'].map((field_id,i)=>({field_id,label:field_id,type:'DECIMAL',unit:'元',order:i,required:false,nullable:true,description:'',scale:2}));fields.push({field_id:'guard',label:'guard',type:'BOOLEAN',unit:null,order:3,required:false,nullable:true,description:''});
  const schema={schema_id:newId(),version:1,origin:'MANUAL',purpose:'合成计算',row_kind:'一项一行',fields,identity_keys:[],rules:[],rounding:'NONE',locale:'zh-CN',timezone:'Asia/Shanghai',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
  page.loadEditor(schema,'calculation');await page.act('calc-target','out');await page.act('calc-left','a');await page.act('calc-op-DECIMAL_ADD');await page.act('calc-right','b');
  await expect(page.act('apply-calculation')).rejects.toThrow();page.setData({calcReason:'批准同单位合计'});await page.act('apply-calculation');const rule=page.data.draft.fields[2].value_rule;
  expect(rule.expression).toEqual({op:'DECIMAL_ADD',args:[{op:'FIELD',field_id:'a'},{op:'FIELD',field_id:'b'}]});expect(h.counts().writeCalls).toBe(0);
  await expect(page.act('remove-field','a')).rejects.toThrow();await expect(page.act('field-type-TEXT','out')).rejects.toThrow();page.loadEditor(schema,'calculation');expect(page.data.draft.fields[2].value_rule).toEqual(rule);
  await page.act('rounding-HALF_EVEN');a.state.task={task_id:newId(),version:1,source_set_version:1,goal_version:1};a.state.proposal={version:1};h.setMode('conflict');await expect(page.act('save-schema-edit')).rejects.toThrow();
  const sent=h.requests.find(r=>r.url.endsWith('/schema-proposal/revisions')).data;expect(sent.patch.find((p:any)=>p.op==='UPDATE_FIELD').field.value_rule).toEqual(rule);expect(sent.patch).toContainEqual({op:'SET_ROUNDING',rounding:'HALF_EVEN'});expect(JSON.stringify(sent)).not.toContain('calculationSummary');
  h.setConfirm(false);await page.act('clear-calculation','out');expect(page.data.draft.fields[2].value_rule).toEqual(rule);h.setConfirm(true);await page.act('clear-calculation','out');expect(page.data.draft.fields[2].value_rule).toBeUndefined();
  await page.act('calc-mode-DEFAULT');await page.act('calc-guard','guard');page.setData({calcGuardValue:'true',calcMissingText:'a:明确空白',calcConstant:'0.00',calcReason:'仅原值明确缺失并满足条件时默认'});await page.act('apply-calculation');
  expect(page.data.draft.fields[2].value_rule).toMatchObject({mode:'DEFAULT',source_field_id:'a',when:{field_id:'guard',equals:true},expression:{op:'CONST',value:'0.00',value_type:'DECIMAL',unit:'元'}});page.onUnload();
 });
 it('requires current difference acknowledgement and submits only its digest and versions, not sample facts',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const t={task_id:newId(),version:8,source_set_version:2,goal_version:2,goal:'新用途',sources:[]};a.state.task=t;a.state.session={session_id:session,status:'WAITING_CONFIRMATION'};h.setTask(t);
  const field={field_id:'code',label:'新编码',type:'TEXT',unit:null,order:0,required:false,nullable:true,description:'合成'},schema={schema_id:newId(),version:2,origin:'MANUAL',purpose:'合成规范',row_kind:'事件一行',fields:[field],identity_keys:[],rules:[],rounding:'NONE',locale:'zh-CN',timezone:'Asia/Shanghai',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
  const p={proposal_id:newId(),version:2,schema,preview_records:[],change_preview:{schema_change:{sha256:'a'.repeat(64),base_proposal_version:1,before_goal:'原用途',after_goal:'新用途',before_goal_version:1,after_goal_version:2,before_preview_count:1,after_preview_count:0,before_estimated_records:100,after_estimated_records:null,field_changes:[{field_id:'code',kind:'UPDATED',properties:['label'],before:{...field,label:'原编码'},after:field}],global_changes:[],sample_impacts:[]}}};h.setProposal(p);
  const page=a.createPage('MP06');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({});await page.refresh();expect(page.data.change.warning).toContain('不代表全量影响');expect(JSON.parse(page.data.change.fields[0].before).label).toBe('原编码');
  await expect(page.act('adopt')).rejects.toThrow();expect(h.counts().writeCalls).toBe(0);await page.act('toggle-change','field:code');await page.act('acknowledge-change');await page.refresh();expect(page.data.changeAcknowledged).toBe(true);expect(page.data.expandedChange).toBe('field:code');
  h.setMode('conflict');await expect(page.act('adopt')).rejects.toThrow();const sent=h.requests.find(r=>r.method==='POST'&&r.url.endsWith('/schema-adoptions'));expect(sent.data).toMatchObject({expected_proposal_version:2,expected_change_sha256:'a'.repeat(64),expected_source_set_version:2,expected_goal_version:2});expect(JSON.stringify(sent.data)).not.toContain('原编码');
  p.change_preview.schema_change.sha256='b'.repeat(64);h.setProposal(p);await page.refresh();expect(page.data.changeAcknowledged).toBe(false);expect(page.data.expandedChange).toBe('');await expect(page.act('adopt')).rejects.toThrow();page.onUnload();
 });
 it('confirms goal revision explicitly, preserves canceled/conflicted drafts and clears old confirmations only after success',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const t={task_id:newId(),version:4,source_set_version:1,goal_version:1,goal:'原用途'};a.state.task=t;a.state.proposal={version:3};a.state.quote={quote_id:newId()};a.state.confirmation={contract_id:newId()};
  const page=a.createPage('MP07');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({});page.onInput({currentTarget:{dataset:{field:'revisionGoal'}},detail:{value:'新用途'}});page.setData({draft:{unsent:'必须不发送'}});
  h.setConfirm(false);await page.act('revise-goal');expect(h.counts().writeCalls).toBe(0);expect(a.state.quote).not.toBeNull();h.setConfirm(true);h.setMode('conflict');await expect(page.act('revise-goal')).rejects.toThrow();expect(page.data.revisionGoal).toBe('新用途');expect(a.state.confirmation).not.toBeNull();
  h.setMode('normal');await page.act('revise-goal');expect(a.state.quote).toBeNull();expect(a.state.confirmation).toBeNull();expect(a.state.proposal).toBeNull();const sent=h.requests.filter(r=>r.url.endsWith('/schema-proposal/revisions')).at(-1)!.data;expect(sent).toMatchObject({expected_proposal_version:3,expected_task_version:4,expected_goal_version:1,expected_source_set_version:1,new_goal:'新用途'});expect(JSON.stringify(sent)).not.toContain('unsent');expect(JSON.stringify([...h.storage])).not.toContain('新用途');page.onUnload();
 });
 it('rereads the original recovery receipt and never treats UNKNOWN, malformed or another order as safe to reconfirm',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const id=newId();a.state.order={order_id:id};const page=a.createPage('MP16');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});
  const proof={protocol:'P07-ORDER-RECOVERY-1',order_id:id,order_version:4,task_version:7,session_version:6,quote_expires_at:new Date().toISOString(),idle_expires_at:new Date(Date.now()+1000).toISOString(),status:'QUERY_ORIGINAL',reason_code:'ORIGINAL_PAYMENT_UNRESOLVED',can_reconfirm:false,remote_close_supported:false,unknown_is_unpaid:false};
  h.setOrderRecovery(proof);await expect(page.act('reconfirm-original-order')).rejects.toThrow();expect(h.counts().writeCalls).toBe(0);expect(page.data.orderRecovery.title).toContain('核对原订单');
  for(const patch of [{can_reconfirm:true},{order_id:newId()},{status:'constructor'},{unknown_is_unpaid:true}]){h.setOrderRecovery({...proof,...patch});page.setData({canCheckout:true,canRun:true});await expect(page.readOriginalRecovery()).rejects.toThrow();expect(page.data.canCheckout).toBe(false);expect(page.data.canRun).toBe(false);}
  expect(h.counts().payCalls).toBe(0);page.onUnload();
 });
 it('confirms original-order retirement explicitly, sends exact versions and does not reopen cashier on cancel or conflict',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const id=newId(),task={task_id:newId(),version:7,source_set_version:2,goal_version:1};h.setTask(task);a.state.task=task;a.state.order={order_id:id};a.state.quote={quote_id:newId()};a.state.confirmation={contract_id:newId()};
  const proof={protocol:'P07-ORDER-RECOVERY-1',order_id:id,order_version:4,task_version:7,session_version:6,quote_expires_at:new Date().toISOString(),idle_expires_at:null,status:'RECONFIRM_AVAILABLE',reason_code:'NEVER_SUBMITTED',can_reconfirm:true,remote_close_supported:false,unknown_is_unpaid:false};h.setOrderRecovery(proof);const page=a.createPage('MP16');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});
  h.setConfirm(false);await page.act('reconfirm-original-order');expect(h.counts().writeCalls).toBe(0);expect(a.state.quote).not.toBeNull();h.setConfirm(true);h.setMode('conflict');await expect(page.act('reconfirm-original-order')).rejects.toThrow();expect(a.state.order.order_id).toBe(id);expect(a.state.confirmation).not.toBeNull();
  h.setMode('normal');await page.act('reconfirm-original-order');expect(a.state.order).toBeNull();expect(a.state.quote).toBeNull();expect(a.state.confirmation).toBeNull();const request=h.requests.filter(r=>r.method==='POST'&&r.url.endsWith('/reconfirm')).at(-1)!.data;expect(request).toEqual({expected_order_version:4,expected_task_version:7,expected_session_version:6,confirm:true});expect(h.counts().payCalls).toBe(0);page.onUnload();
 });
 it('keeps a lost reconfirmation acknowledgement in the original journal and never retries automatically',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const id=newId();a.state.order={order_id:id};h.setOrderRecovery({protocol:'P07-ORDER-RECOVERY-1',order_id:id,order_version:1,task_version:1,session_version:1,quote_expires_at:new Date().toISOString(),idle_expires_at:null,status:'RECONFIRM_AVAILABLE',reason_code:'VERIFIED_CLOSED',can_reconfirm:true,remote_close_supported:false,unknown_is_unpaid:false});const page=a.createPage('MP16');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});h.setMode('timeout');await expect(page.act('reconfirm-original-order')).rejects.toThrow();expect(a.pendingRecovery().path).toBe('/transport/v1/orders/'+id+'/reconfirm');await expect(page.act('reconfirm-original-order')).rejects.toThrow();expect(h.counts().writeCalls).toBe(1);expect(h.counts().payCalls).toBe(0);page.onUnload();
 });
 it('verifies complete old-version definitions and history scope before offering any copy or reuse action',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const v=privateVersionFixture();expect(a.privateVersionView(v,v.template_id,v.template_version_id).fieldDefinitions[0].definition).toContain('最多字符数：4');expect(a.privateVersionView(v,v.template_id,v.template_version_id).globalDefinition).toContain('SYNTHETIC_PRIVATE_PURPOSE');
  for(const value of [{...v,content_sha256:'0'.repeat(64)},{...v,template_id:newId()},{...v,schema:{...v.schema,fields:[]}},{...v,head_version:0}])expect(()=>a.privateVersionView(value,v.template_id,v.template_version_id)).toThrow();
  const history={protocol:'P07-PRIVATE-SCHEMA-HISTORY-1',template_id:v.template_id,head_version:3,snapshot_version:3,versions:[v],next_cursor:null};expect(a.privateHistoryView(history,v.template_id).versions[0].title).toContain('Original name');expect(()=>a.privateHistoryView({...history,versions:[v,v]},v.template_id)).toThrow();expect(()=>a.privateHistoryView({...history,template_id:newId()},v.template_id)).toThrow();
 });
 it('selects an exact old private version without applying it and preserves selection when copy is canceled',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const v=privateVersionFixture();h.setPrivateVersion(v);const page=a.createPage('MP14');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});page.setData({privateVersion:v,privateName:'UNSAVED_COPY_NAME'});h.setConfirm(false);await page.act('select-private-version');expect(a.state.selectedPrivateVersion).toBeNull();await page.act('copy-private-version');expect(h.counts().writeCalls).toBe(0);expect(page.data.privateName).toBe('UNSAVED_COPY_NAME');
  h.setConfirm(true);await page.act('select-private-version');expect(a.state.selectedPrivateVersion.template_version_id).toBe(v.template_version_id);expect(h.counts().writeCalls).toBe(0);expect(a.state.privateApplied).toBeNull();expect(JSON.stringify([...h.storage])).not.toContain('SYNTHETIC_PRIVATE');page.onUnload();
 });
 it('can cancel an unapplied private version without a task and never sends its rules while preparing a fresh session',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const v=privateVersionFixture();h.setPrivateVersion(v);a.state.selectedPrivateVersion=v;const page=a.createPage('MP03');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});page.setData({privateVersion:v});await page.act('clear-private-selection');expect(a.state.selectedPrivateVersion).toBeNull();expect(h.counts().writeCalls).toBe(0);
  a.state.selectedPrivateVersion=v;await page.act('prepare-private-session');expect(a.state.selectedPrivateVersion.template_version_id).toBe(v.template_version_id);expect(a.state.task).toBeNull();expect(a.state.privateApplied).toBeNull();const writes=h.requests.filter(r=>r.method==='POST'&&!r.url.endsWith('/auth/platform-sessions'));expect(writes).toHaveLength(1);expect(writes[0].url).toMatch(/agent-sessions$/);expect(JSON.stringify(writes)).not.toContain('SYNTHETIC_PRIVATE');page.onUnload();
 });
 it('applies only the exact version under a separate reuse grant and clears old confirmation only after success',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const v=privateVersionFixture(),task={task_id:newId(),agent_session_id:session,version:5,source_set_version:1,goal_version:1,mode:'PROVIDED',sources:[]};h.setPrivateVersion(v);h.setTask(task);a.state.task=task;a.state.session={session_id:session,status:'READY_FOR_INPUT'};a.state.consent=newId();a.state.selectedPrivateVersion=v;a.state.quote={quote_id:newId()};a.state.confirmation={contract_id:newId()};const page=a.createPage('MP03');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});
  h.setConfirm(false);await page.act('apply-private-version');expect(h.counts().writeCalls).toBe(0);expect(a.state.confirmation).not.toBeNull();h.setConfirm(true);h.setMode('conflict');await expect(page.act('apply-private-version')).rejects.toThrow();expect(a.state.confirmation).not.toBeNull();expect(a.state.selectedPrivateVersion.template_version_id).toBe(v.template_version_id);
  h.setMode('normal');await page.act('apply-private-version');const grant=h.requests.find(r=>r.method==='POST'&&r.url.endsWith('/consents'))!;expect(grant.data.scopes).toEqual(['REUSE_PRIVATE_TEMPLATE']);const write=h.requests.find(r=>r.method==='POST'&&r.url.endsWith('/standard'))!;expect(write.data).toMatchObject({expected_task_version:5,private_template_version_id:v.template_version_id,private_template_sha256:v.content_sha256});expect(write.data.reuse_consent_id).toMatch(/^[a-f0-9-]{36}$/);expect(write.data.fields_schema).toBeUndefined();expect(a.state.confirmation).toBeNull();expect(a.state.privateApplied).toMatchObject({task_id:task.task_id,version_id:v.template_version_id});expect(h.counts().payCalls).toBe(0);expect(JSON.stringify([...h.storage])).not.toContain('SYNTHETIC_PRIVATE');page.onUnload();
 });
 it('does not re-copy after an unknown acknowledgement and keeps the original exact route in the content-free journal',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const v=privateVersionFixture();h.setPrivateVersion(v);const page=a.createPage('MP14');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});page.setData({privateVersion:v,privateName:'PRIVATE_COPY_LABEL'});const write=page.write.bind(page);page.write=async(...args:any[])=>{const value=await write(...args);if(args[0]==='private-copy-consent')h.setMode('timeout');return value;};
  await expect(page.act('copy-private-version')).rejects.toThrow();expect(a.pendingRecovery().path).toBe('/transport/v1/private-templates/'+v.template_id+'/copies');const n=h.counts().writeCalls;await expect(page.act('copy-private-version')).rejects.toThrow();expect(h.counts().writeCalls).toBe(n);expect(JSON.stringify([...h.storage])).not.toContain('PRIVATE_COPY_LABEL');page.onUnload();
 });
 it('clears private history and selected rule content on account switch before another action',async()=>{
  const h=harness(provider),a=h.load();await a.authenticate();const v=privateVersionFixture();a.state.selectedPrivateVersion=v;a.state.privateApplied={task_id:newId(),version_id:v.template_version_id};const page=a.createPage('MP14');page.setData=(p:any)=>Object.assign(page.data,p);page.onLoad({});page.setData({privateVersion:v,templateHistory:{versions:[v]},historyRows:[v],privateName:'PRIVATE_COPY_LABEL'});h.setAccount(accountB);await a.reauthenticate();await page.refresh();expect(a.state.selectedPrivateVersion).toBeNull();expect(a.state.privateApplied).toBeNull();expect(page.data.privateVersion).toBeNull();expect(page.data.historyRows).toEqual([]);expect(page.data.privateName).toBe('');expect(h.counts().payCalls).toBe(0);page.onUnload();
 });
 it('preserves a version-conflict draft and safe versions without automatic refresh/overwrite',async()=>{
  const h=harness(provider),a=h.load(),page=a.createPage('MP02');page.setData=(patch:any)=>Object.assign(page.data,patch);page.onLoad({});page.setData({text:'UNSAVED_PRIVATE_TEXT'});h.setMode('conflict');
  await page.perform(()=>a.api('/tasks/'+newId()+'/sources','POST',{role:'SOURCE',text:page.data.text,expected_task_version:1},newId()));
  expect(page.data.text).toBe('UNSAVED_PRIVATE_TEXT');expect(page.data.conflictVersions).toBe('task_version：8');expect(a.pendingRecovery()).toBeNull();expect(JSON.stringify([...h.storage])).not.toContain('UNSAVED_PRIVATE_TEXT');page.onUnload();
 });
});

it('matches server canonical digest over a bounded safe-integer and Unicode object domain',async()=>{
 const h=harness('ALIPAY'),a=h.load(),key=newId();for(let n=-32;n<=32;n++)for(const text of ['甲','😀','e\u0301','\u{10000}','\ue000']){
  const body={count:n,text,truth:n%2===0,nullable:null,list:[text,n],nested:{'\u{10000}':n,'\ue000':text}};
  expect(a.canonical(body)).toBe(canonicalJson(body));expect(a.requestDigest('POST','/v1/p07/tasks',body,key)).toBe(intentDigest('POST','/v1/p07/tasks',body,key));
 }
 for(const bad of [NaN,Infinity,0.1,Number.MAX_SAFE_INTEGER+1,undefined,'\ud800'])expect(()=>a.canonical(bad)).toThrow();
});
