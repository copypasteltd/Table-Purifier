import {beforeAll,describe,expect,it} from 'vitest';
import {build} from 'esbuild';
import {createContext,runInContext} from 'node:vm';
import {newId,sha256} from '../../src/shared/crypto.js';
import {PROJECT_ROOT} from '../../src/shared/config.js';
const bundles=new Map<string,string>(),owner=newId(),other=newId(),session=newId(),task=newId();
const config={apiBaseUrl:'https://upload-fixture.invalid',buildId:'test',skillReleaseId:'test',ALIPAY:{appAlias:'test'},DOUYIN:{appAlias:'test'}};
beforeAll(async()=>{for(const provider of ['ALIPAY','DOUYIN']){const result=await build({stdin:{contents:"export * from './miniapp/src/client.js';export * from './miniapp/src/upload-queue.js';export {createPage} from './miniapp/src/controller.js';",resolveDir:PROJECT_ROOT},bundle:true,write:false,platform:'neutral',format:'cjs',target:'es2017',define:{__P07_PROVIDER__:JSON.stringify(provider)},plugins:[{name:'config',setup(b){b.onLoad({filter:/config\.generated\.json$/},()=>({contents:JSON.stringify(config),loader:'json'}));}}]});bundles.set(provider,result.outputFiles[0]!.text);}});
function harness(provider:string){
 const storage=new Map<string,any>(),requests:any[]=[],rows=new Map<string,any>();let account=owner,mode='',uploads=0,issues=0,completes=0,links=0,renews=0,version=1,failStore=false;
 let unknown:any=null,release:(()=>void)|null=null;
 const reply=(p:any,data:any)=>p.success(provider==='ALIPAY'?{status:200,data:{data}}:{statusCode:200,data:{data}});
 const receipt=(row:any)=>({protocol:'P07-UPLOAD-RECEIPT-1',upload_id:row.id,task_id:task,session_id:session,role:row.role,status:row.status,expected_bytes:row.bytes,expected_sha256:row.sha256,mime:row.mime,source_id:row.source,linked:row.status==='COMPLETED'&&row.linked,removed:row.status==='COMPLETED'&&row.removed,editable:!['CLOSED','ABANDONED'].includes(row.status),can_resume:row.status==='ISSUED',can_complete:row.status==='RECEIVED',expires_at:new Date(Date.now()+300000).toISOString(),observed_at:new Date().toISOString()});
 const occurrences:any[]=[];
 const sourceView=(row:any)=>({source_id:row.source,role:row.role,status:'RECEIVED',name:'PRIVATE_FILENAME.txt',bytes:row.bytes,sha256:row.sha256});
 const host:any={chooseImage:(p:any)=>p.success({apFilePaths:['PRIVATE_PATH'],tempFilePaths:['PRIVATE_PATH']}),
  getFileSystemManager:()=>({readFile:(p:any)=>p.success({data:Uint8Array.from(Buffer.from('originalfile')).buffer})}),
  getSystemInfoSync:()=>({platform:'android',version:'test',SDKVersion:'test'}),getAuthCode:(p:any)=>p.success({authCode:'fixture'}),login:(p:any)=>p.success({code:'fixture'}),
  getStorageSync:(k:any)=>{const v=storage.get(typeof k==='string'?k:k.key);return provider==='ALIPAY'?{data:v}:v;},
  setStorageSync:(k:any,d:any)=>{const key=typeof k==='string'?k:k.key;if(failStore&&key.startsWith('p07-uploads-'))throw new Error('queue storage failed');storage.set(key,JSON.parse(JSON.stringify(typeof k==='string'?d:k.data)));},removeStorageSync:(k:any)=>storage.delete(typeof k==='string'?k:k.key),
  uploadFile(p:any){uploads++;const row=rows.get(p.url.split('/').at(-1))!;row.status='RECEIVED';const observed={upload_id:row.id,observed_bytes:row.bytes,observed_sha256:row.sha256};
   const finish=()=>p.success(provider==='ALIPAY'?{status:200,data:JSON.stringify(observed)}:{statusCode:200,data:JSON.stringify(observed)});
   if(mode==='lost-transfer'){p.fail({});mode='';return;}if(mode==='held-transfer'){release=finish;return;}finish();
  },
  request(p:any){requests.push({url:p.url,method:p.method,body:p.data});const path=new URL(p.url).pathname;
   if(path.endsWith('/auth/platform-sessions'))return reply(p,{account_id:account,session_token:'a'.repeat(64),expires_at:new Date(Date.now()+3600000).toISOString()});
   if(path.endsWith('/auth/context'))return reply(p,{account_id:account,provider,app_alias:'test',status:'ACTIVE',process_consent_id:null});
   if(path.includes('/request-recovery/'))return reply(p,{protocol:'P07-REQUEST-RECOVERY-1',status:'COMMITTED',references:{upload_id:unknown.id,task_id:task,session_id:session},replay_allowed:false,cancel_supported:true,observed_at:new Date().toISOString()});
   if(path==='/v1/p07/tasks/'+task)return reply(p,{task_id:task,agent_session_id:session,version,source_set_version:version,
    sources:[...[...rows.values()].filter(r=>r.linked&&!r.removed).map(sourceView),...occurrences]});
   if(path==='/v1/p07/agent-sessions/'+session)return reply(p,{session_id:session,version:1,status:'INPUT_RECEIVED'});
   if(path==='/transport/v1/tasks/'+task+'/uploads')return reply(p,{protocol:'P07-UPLOAD-LIST-1',task_id:task,items:[...rows.values()].filter(r=>r.status!=='ABANDONED').map(receipt),complete:true});
   if(path.endsWith('/upload-sessions')){issues++;const id=newId(),row={id,...p.data,status:'ISSUED',source:null,linked:false,removed:false};rows.set(id,row);return reply(p,{upload_id:id,method:'POST',limited_upload_target:config.apiBaseUrl+'/transport/v1/uploads/'+id,upload_token:'PRIVATE_UPLOAD_TOKEN',expires_at:new Date(Date.now()+300000).toISOString(),limits:{bytes:row.bytes,sha256:row.sha256,mime:row.mime}});}
   if(path.endsWith('/receipt')){const row=rows.get(path.split('/').at(-2)!)!;return reply(p,receipt(row));}
   if(path.endsWith('/resume')){renews++;const row=rows.get(path.split('/').at(-2)!)!;return reply(p,{upload_id:row.id,method:'POST',limited_upload_target:config.apiBaseUrl+'/transport/v1/uploads/'+row.id,upload_token:'PRIVATE_RENEWED_TOKEN',expires_at:new Date(Date.now()+300000).toISOString(),limits:{bytes:row.bytes,sha256:row.sha256,mime:row.mime}});}
   if(path.endsWith('/abandon')){const row=rows.get(path.split('/').at(-2)!)!;row.status='ABANDONED';return reply(p,{upload_id:row.id,status:'ABANDONED'});}
   if(path.endsWith('/complete')){completes++;const row=rows.get(path.split('/').at(-2)!)!;row.status='COMPLETED';row.source??=newId();if(mode==='lost-complete'){unknown=row;mode='';p.fail({});return;}return reply(p,{source_id:row.source,role:row.role,status:'RECEIVED',bytes:row.bytes,sha256:row.sha256});}
   if(path.endsWith('/sources')&&p.data.duplicate_relation){
    const relation=p.data.duplicate_relation,original=[...rows.values()].find(r=>r.source===p.data.source_id&&r.linked);
    if(!original||!relation.confirm||relation.expected_sha256!==original.sha256||p.data.expected_task_version!==version)throw new Error('Stale fixture request');
    const event={...sourceView(original),source_id:newId(),duplicate_relation:{protocol:relation.protocol,kind:relation.kind,original_source_id:original.source}};
    occurrences.push(event);version++;return reply(p,{received_source:event,task_version:version,source_set_version:version});
   }
   if(path.endsWith('/sources')||path.endsWith('/standard')){links++;const row=[...rows.values()].find(r=>r.source===(p.data.source_id??p.data.template_source_id))!;row.linked=true;version++;if(mode==='lost-link'){unknown=row;mode='';p.fail({});return;}return reply(p,{task_version:version,source_set_version:version});}
   throw new Error('Unexpected fixture route '+path);
  }};
 function load(){const module={exports:{} as any};runInContext(bundles.get(provider)!,createContext({module,exports:module.exports,my:host,tt:host,Date,Math,Uint8Array,Uint32Array,DataView,Promise,Set,Map,encodeURIComponent,setTimeout,clearTimeout}));return module.exports;}
 async function setup(){const api=load();await api.authenticate();api.state.session={session_id:session,status:'INPUT_RECEIVED'};api.state.task={task_id:task,agent_session_id:session,version};api.remember();return api;}
 async function issue(api:any,role='SOURCE'){return api.api('/tasks/'+task+'/upload-sessions','POST',{name:'PRIVATE_FILENAME.txt',bytes:12,sha256:sha256('originalfile'),mime:'text/plain',role},newId());}
 return {setup,load,issue,storage,rows,requests,receipt,setMode:(v:string)=>{mode=v;},setAccount:(v:string)=>{account=v;},setStoreFail:(v:boolean)=>{failStore=v;},release:()=>release?.(),counts:()=>({uploads,issues,completes,links,renews})};
}
for(const provider of ['ALIPAY','DOUYIN'])describe(provider+' original upload production-client recovery',()=>{
 async function editablePage(){
  const h=harness(provider),a=await h.setup(),grant=await h.issue(a);
  await a.transferOriginalUpload('PRIVATE_LOCAL_PATH',grant);await a.finishOriginalUpload(grant.upload_id);
  a.state.capability={flags:{file_input:true,template_input:false}};
  const page=a.createPage('MP02');page.setData=(patch:object)=>Object.assign(page.data,patch);page.onLoad({});await page.refresh();
  return {a,h,page,row:h.rows.get(grant.upload_id)!};
 }
 it('reselects only a verified original and explicitly confirms another occurrence with no additional transfer',async()=>{
  const {h,page,row}=await editablePage();try{
   await page.act('add-image');expect(page.data.notice).toContain('没有再上传');
   await page.act('review-event',row.source);expect(page.data.eventChoice).toMatchObject({count:1,next:2});
   await page.act('cancel-event');await expect(page.act('confirm-event',row.source)).rejects.toThrow();
   await page.act('review-event',row.source);await page.act('confirm-event',row.source);
   expect(page.data.sourceCount).toBe(2);expect(page.data.sources[1].eventLabel).toContain('资料 1');
   const events=h.requests.filter(r=>r.body?.duplicate_relation);expect(events).toHaveLength(1);
   expect(events[0].body.duplicate_relation).toMatchObject({original_source_id:row.source,confirm:true,kind:'INDEPENDENT_EVENT'});
   expect(JSON.stringify(events)).not.toContain('PRIVATE_');expect(JSON.stringify([...h.storage])).not.toContain('PRIVATE_');
   expect(h.counts()).toEqual({uploads:1,issues:1,completes:1,links:1,renews:0});
  }finally{page.onUnload();}
 });
 it('refuses a corrupt matching receipt and discards previews on hide, version or owner changes',async()=>{
  const {a,h,page,row}=await editablePage();try{
   row.status='CORRUPT';await expect(page.act('add-image')).rejects.toThrow(/回执/);expect(page.data.notice).not.toContain('已核对');
   row.status='COMPLETED';await page.act('review-event',row.source);page.onHide();expect(page.data.eventChoice).toBeNull();
   await expect(page.act('confirm-event',row.source)).rejects.toThrow();page.visible=true;
   await page.act('review-event',row.source);a.state.task.version++;await expect(page.act('confirm-event',row.source)).rejects.toThrow();
   await page.refresh();await page.act('review-event',row.source);h.setAccount(other);await a.reauthenticate();
   await expect(page.act('confirm-event',row.source)).rejects.toThrow();expect(h.requests.some(r=>r.body?.duplicate_relation)).toBe(false);
   expect(h.counts()).toEqual({uploads:1,issues:1,completes:1,links:1,renews:0});
  }finally{page.onUnload();}
 });
 it('recovers lost transfer ACK after restart without selecting, retransferring or issuing a second upload',async()=>{
  const h=harness(provider),a=await h.setup(),grant=await h.issue(a);h.setMode('lost-transfer');await expect(a.transferOriginalUpload('PRIVATE_LOCAL_PATH',grant)).rejects.toThrow();expect(a.uploadQueueView()[0].phase).toBe('UNKNOWN');
  expect(JSON.stringify([...h.storage])).not.toContain('PRIVATE_');const b=h.load();await b.restore();await b.refreshUploads();expect(b.uploadQueueView()[0].phase).toBe('RECEIVED');
  await b.finishOriginalUpload(grant.upload_id);expect(b.uploadQueueView()[0].phase).toBe('LINKED');expect(h.counts()).toEqual({uploads:1,issues:1,completes:1,links:1,renews:0});
 });
 it.each(['lost-complete','lost-link'])('recovers %s via R007 then skips already committed file actions',async mode=>{
  const h=harness(provider),a=await h.setup(),grant=await h.issue(a);await a.transferOriginalUpload('PRIVATE_LOCAL_PATH',grant);h.setMode(mode);await expect(a.finishOriginalUpload(grant.upload_id)).rejects.toThrow();
  expect(a.pendingRecovery()).not.toBeNull();const b=h.load();await b.restore();await b.recoverOriginal();await b.acknowledgeRecovery();await b.refreshUploads();await b.finishOriginalUpload(grant.upload_id);
  expect(h.counts()).toEqual({uploads:1,issues:1,completes:1,links:1,renews:0});expect(b.uploadQueueView()[0].phase).toBe('LINKED');
 });
 it('rejects mismatched selections and only renews the exact original upload',async()=>{
  const h=harness(provider),a=await h.setup(),grant=await h.issue(a);
  await expect(a.resumeOriginalUpload(grant.upload_id,'PRIVATE_PATH',13,sha256('different'))).rejects.toMatchObject({code:'UPLOAD_IDENTITY_MISMATCH'});expect(h.counts().renews).toBe(0);
  await a.resumeOriginalUpload(grant.upload_id,'PRIVATE_PATH',12,sha256('originalfile'));await a.finishOriginalUpload(grant.upload_id);expect(h.counts()).toEqual({uploads:1,issues:1,completes:1,links:1,renews:1});
 });
 it('reconciles abandonment on another client without granting a second upload or leaving a stale selection',async()=>{
  const h=harness(provider),a=await h.setup(),grant=await h.issue(a),row=h.rows.get(grant.upload_id)!;row.status='ABANDONED';
  await a.refreshUploads();expect(a.uploadQueueView()[0].phase).toBe('ABANDONED');expect(a.matchingUpload('SOURCE',12,sha256('originalfile'))).toBeNull();expect(h.counts().uploads).toBe(0);
 });
 it('retains each file phase independently and never re-adds an explicitly removed original',async()=>{
  const h=harness(provider),a=await h.setup(),g1=await h.issue(a),g2=await h.issue(a,'TEMPLATE');await a.transferOriginalUpload('PRIVATE_PATH',g1);await a.finishOriginalUpload(g1.upload_id);await a.abandonOriginalUpload(g2.upload_id);
  const states=a.uploadQueueView();expect(states.map((i:any)=>i.phase).sort()).toEqual(['ABANDONED','LINKED']);const row=h.rows.get(g1.upload_id)!;row.linked=false;row.removed=true;await a.refreshUploads();await expect(a.finishOriginalUpload(g1.upload_id)).rejects.toMatchObject({code:'UPLOAD_SCOPE_REMOVED'});expect(h.counts().links).toBe(1);
 });
 it('does not transmit bytes if queue persistence fails after a grant committed',async()=>{
  const h=harness(provider),a=await h.setup();h.setStoreFail(true);await expect(h.issue(a)).rejects.toThrow();expect(a.pendingRecovery()).not.toBeNull();expect(h.counts().uploads).toBe(0);expect(h.counts().issues).toBe(1);
 });
 it('rejects a late old-account transfer result without exposing its queue in the new account',async()=>{
  const h=harness(provider),a=await h.setup(),grant=await h.issue(a);h.setMode('held-transfer');const pending=a.transferOriginalUpload('PRIVATE_PATH',grant);await Promise.resolve();await Promise.resolve();
  h.setAccount(other);await a.reauthenticate();h.release();await expect(pending).rejects.toMatchObject({code:'AUTH_CONTEXT_CHANGED'});expect(a.uploadQueueView()).toEqual([]);h.setAccount(owner);await a.reauthenticate();a.state.task={task_id:task};a.state.session={session_id:session};await a.refreshUploads();expect(a.uploadQueueView()[0].phase).toBe('RECEIVED');
 });
 it('does not offer abandonment for a corrupt already-completed original',async()=>{
  const h=harness(provider),a=await h.setup(),grant=await h.issue(a);await a.transferOriginalUpload('PRIVATE_PATH',grant);await a.finishOriginalUpload(grant.upload_id);
  const row=h.rows.get(grant.upload_id)!;row.status='CORRUPT';await a.readUploadReceipt(grant.upload_id);expect(a.uploadQueueView()[0].canAbandon).toBe(false);
  await expect(a.abandonOriginalUpload(grant.upload_id)).rejects.toMatchObject({code:'UPLOAD_RESUME_UNAVAILABLE'});expect(h.requests.filter((r:any)=>r.url.endsWith('/abandon'))).toHaveLength(0);
 });
 it('refuses BUSY/CORRUPT/closed or identity-drift receipts and does not send file or completion writes',async()=>{
  const h=harness(provider),a=await h.setup(),grant=await h.issue(a),row=h.rows.get(grant.upload_id)!;
  for(const status of ['BUSY','CORRUPT','CLOSED']){row.status=status;await expect(a.finishOriginalUpload(grant.upload_id)).rejects.toThrow();}
  row.status='ISSUED';row.sha256='0'.repeat(64);await expect(a.readUploadReceipt(grant.upload_id)).rejects.toMatchObject({code:'UPLOAD_RECOVERY_INVALID'});expect(h.counts().uploads).toBe(0);expect(h.counts().completes).toBe(0);
 });
});

it('enforces queue identity and receipt invariants over a bounded file-size/role domain without persisting names, tokens or paths',async()=>{
 const h=harness('ALIPAY'),a=await h.setup(),storage=new Map<string,any>(),adapter={get:(k:string)=>storage.get(k),set:(k:string,v:any)=>storage.set(k,JSON.parse(JSON.stringify(v)))},queue=a.createUploadQueue(adapter,'synthetic-scope',owner,newId);
 for(const role of ['SOURCE','TEMPLATE'])for(const bytes of [1,1024,4999999,5000000]){
  const identity={upload_id:newId(),task_id:task,session_id:session,role,expected_bytes:bytes,expected_sha256:'f'.repeat(64),mime:'text/plain'};
  queue.register(identity);const receipt={protocol:'P07-UPLOAD-RECEIPT-1',...identity,status:'RECEIVED',source_id:null,linked:false,removed:false,editable:true,can_resume:false,can_complete:true,expires_at:new Date().toISOString(),observed_at:new Date().toISOString()};queue.observe(receipt);expect(queue.get(identity.upload_id).phase).toBe('RECEIVED');
  for(const patch of [{expected_bytes:bytes+1},{expected_sha256:'a'.repeat(64)},{role:role==='SOURCE'?'TEMPLATE':'SOURCE'},{task_id:newId()},{session_id:newId()}])expect(()=>queue.observe({...receipt,...patch})).toThrow();
 }
 const row=queue.list()[0];for(const field of ['name','token','path','data','filePath'])expect(a.validateUploadItem({...row,[field]:'PRIVATE'})).toBeNull();
 expect(()=>a.validateReceipt({...h.receipt({id:row.upload_id,role:'SOURCE',bytes:1,sha256:'f'.repeat(64),mime:'text/plain',status:'ISSUED',source:null,linked:false,removed:false}),editable:false,can_resume:true})).toThrow();
});
