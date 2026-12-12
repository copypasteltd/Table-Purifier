import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {rm,writeFile} from 'node:fs/promises';
import {PassThrough,Readable} from 'node:stream';
import {nativePostgres} from '../helpers/native-postgres.js';
import {PROJECT_ROOT,loadConfig} from '../../src/shared/config.js';
import {newId,sha256,contentHash} from '../../src/shared/crypto.js';
import {DocumentTools} from '../../src/agent/tools.js';
import type {Schema,Body} from '../../src/shared/contracts.js';
import {executionFixture} from '../helpers/execution-fixture.js';
import {LocalStore} from '../../src/storage/local-store.js';
import {TaskService} from '../../src/domain/task-service.js';
import {UploadService} from '../../src/domain/upload-service.js';
import {RuntimeCleaner} from '../../src/worker/cleanup.js';
import {uploadReceiptSchema} from '../../src/shared/upload-recovery.js';
import {type Actor} from '../../src/domain/models.js';
import type {Job} from '../../src/db/queue.js';
const root=join(PROJECT_ROOT,'runtime/tests','upload-recovery-'+newId()),runtime=executionFixture();
let db:Awaited<ReturnType<typeof nativePostgres>>;
beforeAll(async()=>{db=await nativePostgres();});afterAll(async()=>{await db?.close();await rm(root,{recursive:true,force:true});});
async function fixture(){
 const owner=newId(),actor:Actor={owner,identity:newId(),provider:'ALIPAY',appAlias:'synthetic'};
 await db.admin.query("INSERT INTO p07.accounts(id,status) VALUES($1,'ACTIVE')",[owner]);
 const store=new LocalStore(join(root,owner),PROJECT_ROOT);await store.initialize();
 const config=loadConfig({P07_ENV:'test',P07_TOKEN_SECRET:'synthetic-upload-secret-over-32-characters'},false);
 const tasks=new TaskService(config,store,{enabled:true,skillHash:runtime.skill_manifest_sha256,profileId:runtime.profile_id,skillReleaseId:'synthetic',snapshot:async()=>runtime}),uploads=new UploadService(config,db.app,tasks);
 const tx=<T>(fn:Parameters<typeof db.app.withOwner<T>>[1])=>db.app.withOwner(owner,fn);
 const session=await tx(t=>tasks.session(t,actor,{client_request_id:newId(),skill_release_id:'synthetic'}));await store.prepareSession(session.session_id);
 await db.admin.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2 WHERE id=$1",[session.session_id,{bootstrap_completed:true,host_composition_verified:true,loaded_file_count:8,skill_manifest_sha256:runtime.skill_manifest_sha256,context_sha256:runtime.skill_context_sha256}]);
 const task=await tx(t=>tasks.create(t,actor,{client_request_id:newId(),agent_session_id:session.session_id,mode:'DISCOVER'}));
 const issue=(bytes=Buffer.from('合成上传'),role:'SOURCE'|'TEMPLATE'='SOURCE')=>tx(t=>uploads.issue(t,actor,task.task_id,{name:'PRIVATE_NAME.txt',bytes:bytes.length,mime:'text/plain',sha256:sha256(bytes),role}));
 const receipt=(id:string)=>tx(t=>uploads.receipt(t,actor,id));
 return {owner,actor,store,tasks,uploads,tx,session,task,issue,receipt};
}
type Intake=Awaited<ReturnType<typeof fixture>>;
function add(f:Intake,request:Body<'06'>){return f.tx(tx=>f.tasks.addSource(tx,f.actor,f.task.task_id,request));}
function paste(f:Intake,text:string,version=f.task.version){return add(f,{role:'SOURCE',text,expected_task_version:version});}
function distinct(original:Schema['Data06']):Body<'06'>{
 const {source_id,sha256}=original.received_source;
 return {role:'SOURCE',source_id,expected_task_version:original.task_version,
  duplicate_relation:{protocol:'P07-SOURCE-EVENT-1',kind:'INDEPENDENT_EVENT',original_source_id:source_id,expected_sha256:sha256,confirm:true}};
}
async function attached(f:Intake){return f.tx(tx=>f.tasks.sources(tx,f.task.task_id));}

describe('G18 / explicit independent source events in PostgreSQL',()=>{
 it('reuses identical text before writing any new bytes, version or measurement',async()=>{
  const f=await fixture(),text='合成报名😀',first=await paste(f,text);
  const again=await paste(f,text,first.task_version);
  expect(again).toEqual({...first,reused_existing:true});
  expect((await attached(f)).length).toBe(1);
  const count=(await db.admin.query('SELECT count(*)::integer n FROM p07.source_files WHERE owner_id=$1',[f.owner])).rows[0];
  expect(count.n).toBe(1);
  const unchanged=await add(f,{source_id:first.received_source.source_id,role:'SOURCE',expected_task_version:first.task_version});
  expect(unchanged).toEqual(again);
 });
 it('serializes competing confirmations and binds the winning occurrence to scope and list_sources without exposing storage',async()=>{
  const f=await fixture(),first=await paste(f,'合成报名😀'),request=distinct(first);
  const races=await Promise.allSettled([add(f,request),add(f,request)]);
  expect(races.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect(races.find(r=>r.status==='rejected')).toMatchObject({reason:{code:'VERSION_CONFLICT'}});
  const rows=await attached(f),[a,b]=rows;
  expect(rows).toHaveLength(2);expect(b!.id).not.toBe(a!.id);expect(b!.object_key).not.toBe(a!.object_key);
  expect(b).toMatchObject({duplicate_of:a!.id,measurement:{text_codepoints:5},content_sha256:a!.content_sha256});
  expect(await f.store.read(b!.object_key)).toEqual(await f.store.read(a!.object_key));
  const view=await f.tx(tx=>f.tasks.view(tx,f.task.task_id));
  expect(view.version).toBe(first.task_version+1);expect(view.source_set_version).toBe(first.source_set_version+1);
  const sets=(await db.admin.query('SELECT * FROM p07.source_sets WHERE task_id=$1 ORDER BY version',[f.task.task_id])).rows;
  expect(sets.at(-2).scope_summary.sources).toHaveLength(1);
  const set=sets.at(-1);expect(set.scope_summary.sources[1].duplicate_relation).toEqual(view.sources[1]!.duplicate_relation);
  expect(set.content_sha256).toBe(contentHash(set.scope_summary.sources));
  expect(set.content_sha256).not.toBe(contentHash(set.scope_summary.sources.map(({duplicate_relation,...rest}:any)=>rest)));
  const tools=new DocumentTools(f.tasks.config,f.store,{} as never,f.session.session_id,rows,new AbortController().signal);
  const result=await tools.call('list_sources',{});expect(result).toMatchObject({sources:[{source_id:a!.id},{source_id:b!.id,duplicate_relation:{kind:'INDEPENDENT_EVENT',original_source_id:a!.id}}]});
  expect(JSON.stringify(result)).not.toContain('object_key');expect(JSON.stringify(result)).not.toContain('合成报名');
  await expect(f.tx(t=>t.query('UPDATE p07.source_files SET duplicate_of=NULL WHERE id=$1',[b!.id]))).rejects.toMatchObject({message:'SOURCE_EVENT_IMMUTABLE'});
 });
 it('preserves separate occurrence on removal, rejects replay with a fresh key and a removed base',async()=>{
  const f=await fixture(),first=await paste(f,'同名不同场次'),second=await add(f,distinct(first));
  const removed=await f.tx(tx=>f.tasks.removeSource(tx,f.actor,f.task.task_id,first.received_source.source_id,second.task_version));
  await expect(add(f,{...distinct(first),expected_task_version:removed.task_version})).rejects.toMatchObject({code:'SOURCE_EVENT_SCOPE_MISMATCH'});
  await expect(add(f,{role:'SOURCE',source_id:first.received_source.source_id,expected_task_version:removed.task_version})).rejects.toMatchObject({code:'UPLOAD_SCOPE_REMOVED'});
  const same=await paste(f,'同名不同场次',removed.task_version);expect(same.received_source).toEqual(second.received_source);expect(same.reused_existing).toBe(true);
  expect((await attached(f)).map(s=>s.id)).toEqual([second.received_source.source_id]);
 });
 it('keeps same-byte files pending until linked, then duplicates by confirmation without a new upload',async()=>{
  const f=await fixture(),bytes=Buffer.from('两个报名'),grant=await f.issue(bytes);
  await expect(f.issue(bytes)).rejects.toMatchObject({code:'UPLOADS_UNRESOLVED'});
  await expect(paste(f,bytes.toString())).rejects.toMatchObject({code:'UPLOADS_UNRESOLVED'});
  await f.uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes));
  const source=await f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}));
  await expect(paste(f,bytes.toString())).rejects.toMatchObject({code:'UPLOADS_UNRESOLVED'});
  const first=await add(f,{role:'SOURCE',source_id:source.source_id,expected_task_version:f.task.version});
  await expect(f.issue(bytes)).rejects.toMatchObject({code:'DUPLICATE_SOURCE'});
  expect((await paste(f,bytes.toString(),first.task_version)).received_source).toEqual(source);
  const second=await add(f,distinct(first));expect(second.received_source.source_id).not.toBe(source.source_id);
  expect((await f.receipt(grant.upload_id))).toMatchObject({linked:true,source_id:source.source_id});
  expect((await attached(f)).map(s=>s.kind)).toEqual(['FILE','FILE']);
  expect((await db.admin.query('SELECT id FROM p07.upload_sessions WHERE task_id=$1',[f.task.task_id])).rowCount).toBe(1);
 });
 it('does not treat a template with the same bytes as a business source',async()=>{
  const f=await fixture(),text='模板样本',first=await paste(f,text),bytes=Buffer.from(text),grant=await f.issue(bytes,'TEMPLATE');
  await f.uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes));
  const source=await f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}));
  await f.tx(t=>f.tasks.standard(t,f.actor,f.task.task_id,{expected_task_version:first.task_version,template_source_id:source.source_id}));
  const version=(await f.tx(t=>f.tasks.view(t,f.task.task_id))).version;
  await expect(add(f,distinct({...first,task_version:version,received_source:source}))).rejects.toMatchObject({code:'SOURCE_EVENT_SCOPE_MISMATCH'});
  await add(f,distinct({...first,task_version:version}));expect((await attached(f)).map(s=>s.role)).toEqual(['SOURCE','SOURCE','TEMPLATE']);
 });
 it('rejects drift in the selected owner, hash, original ID, or stored object without leaving a new scope',async()=>{
  const f=await fixture(),other=await fixture(),first=await paste(f,'原件'),foreign=await paste(other,'原件'),request=distinct(first);
  for(const body of [distinct(foreign),{...request,duplicate_relation:{...request.duplicate_relation!,expected_sha256:'e'.repeat(64)}},
    {...request,duplicate_relation:{...request.duplicate_relation!,original_source_id:newId()}}]){
   await expect(add(f,body)).rejects.toMatchObject({code:'SOURCE_EVENT_SCOPE_MISMATCH'});
  }
  const row=(await attached(f))[0]!;await writeFile(join(f.store.root,row.object_key),'损坏');
  await expect(add(f,request)).rejects.toMatchObject({code:'SOURCE_HASH_MISMATCH'});
  await expect(paste(f,'原件',first.task_version)).rejects.toMatchObject({code:'SOURCE_HASH_MISMATCH'});
  expect(await attached(f)).toHaveLength(1);
 });
 it('charges code points, count and pending reservations once per independent event, never on retry',async()=>{
  const f=await fixture(),text='😀'.repeat(25_000),first=await paste(f,text),second=await add(f,distinct(first));
  expect((await paste(f,text,second.task_version)).reused_existing).toBe(true);
  await expect(add(f,distinct(second))).rejects.toMatchObject({code:'LIMIT_EXCEEDED'});
  const g=await fixture(),original=await paste(g,'合成');for(let i=0;i<9;i++)await g.issue(Buffer.from('其他'+i));
  await expect(add(g,distinct(original))).rejects.toMatchObject({code:'LIMIT_EXCEEDED'});
  expect((await paste(g,'合成',original.task_version)).reused_existing).toBe(true);
 });
 it('rejects expired sessions and damaged frozen source summaries',async()=>{
  const f=await fixture(),first=await paste(f,'合成报名');
  await db.admin.query("UPDATE p07.source_sets SET scope_summary='{}' WHERE task_id=$1 AND version=$2",[f.task.task_id,first.source_set_version]);
  await expect(add(f,distinct(first))).rejects.toMatchObject({code:'SOURCE_SNAPSHOT_MISMATCH'});
  await db.admin.query("UPDATE p07.agent_sessions SET idle_expires_at=now()-interval '1 minute' WHERE id=$1",[f.session.session_id]);
  await expect(add(f,distinct(first))).rejects.toMatchObject({code:'SESSION_EXPIRED'});
 });
});

describe('same-upload receipt and recovery in real PostgreSQL',()=>{
 it('recovers a lost transfer acknowledgement after token expiry and completes only one source under new completion keys',async()=>{
  const f=await fixture(),bytes=Buffer.from('ACK未知 合成'),grant=await f.issue(bytes);
  await f.uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes));
  await db.admin.query("UPDATE p07.upload_sessions SET expires_at=now()-interval '1 second' WHERE id=$1",[grant.upload_id]);
  const receipt=await f.receipt(grant.upload_id);expect(uploadReceiptSchema.safeParse(receipt).success).toBe(true);expect(receipt).toMatchObject({status:'RECEIVED',can_complete:true,source_id:null});expect(JSON.stringify(receipt)).not.toContain('PRIVATE_NAME');expect(JSON.stringify(receipt)).not.toContain('upload_token');
  await expect(f.uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes))).rejects.toThrow();
  const first=await f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)})),second=await f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}));expect(first.source_id).toBe(second.source_id);
  await expect(f.tx(t=>t.query("UPDATE p07.upload_sessions SET status='ISSUED' WHERE id=$1",[grant.upload_id]))).rejects.toMatchObject({message:'UPLOAD_STATE_REVOKED'});
  await expect(f.tx(t=>t.query('UPDATE p07.upload_sessions SET source_id=$2 WHERE id=$1',[grant.upload_id,newId()]))).rejects.toMatchObject({message:'UPLOAD_SOURCE_IMMUTABLE'});
  expect((await db.admin.query('SELECT count(*)::integer n FROM p07.source_files WHERE owner_id=$1',[f.owner])).rows[0].n).toBe(1);
  const current=await f.tx(t=>f.tasks.view(t,f.task.task_id));await f.tx(t=>f.tasks.addSource(t,f.actor,f.task.task_id,{role:'SOURCE',source_id:first.source_id,expected_task_version:current.version}));expect((await f.receipt(grant.upload_id))).toMatchObject({status:'COMPLETED',linked:true});
  const view=await f.tx(t=>f.tasks.view(t,f.task.task_id));await f.tx(t=>f.tasks.removeSource(t,f.actor,f.task.task_id,first.source_id,view.version));expect((await f.receipt(grant.upload_id))).toMatchObject({removed:true,linked:false});
 });
 it('rejects a concurrent second transfer and returns BUSY for receipt/completion without consuming duplicate bytes',async()=>{
  const f=await fixture(),bytes=Buffer.from('controlled transfer'),grant=await f.issue(bytes),stream=new PassThrough();
  let entered!:()=>void,finish!:()=>void;const ready=new Promise<void>(r=>{entered=r;}),hold=new Promise<void>(r=>{finish=r;});
  const staging=f.uploads.stage(grant.upload_id,grant.upload_token,stream,async()=>{entered();await hold;});stream.end(bytes);await ready;
  try{
   expect((await f.receipt(grant.upload_id)).status).toBe('BUSY');
   await expect(f.uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes))).rejects.toMatchObject({code:'UPLOAD_BUSY'});
   await expect(f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}))).rejects.toMatchObject({code:'UPLOAD_BUSY'});
  }finally{finish();await staging;}
  expect((await f.receipt(grant.upload_id)).status).toBe('RECEIVED');
  const completed=await Promise.allSettled([f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)})),f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}))]);
  expect(completed.some(x=>x.status==='fulfilled')).toBe(true);const last=await f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}));expect(last.source_id).toBeTruthy();expect((await db.admin.query('SELECT count(*)::integer n FROM p07.source_files WHERE owner_id=$1',[f.owner])).rows[0].n).toBe(1);
 });
 it('renews the same ID at most three times, checks exact identity, revokes old tokens and cannot revive abandonment',async()=>{
  const f=await fixture(),bytes=Buffer.from('same file'),first=await f.issue(bytes),identity={expected_bytes:bytes.length,expected_sha256:sha256(bytes)};
  await expect(f.tx(t=>f.uploads.resume(t,f.actor,first.upload_id,{...identity,expected_bytes:bytes.length+1}))).rejects.toMatchObject({code:'UPLOAD_IDENTITY_MISMATCH'});
  let grant=first;for(let i=0;i<3;i++){const next=await f.tx(t=>f.uploads.resume(t,f.actor,first.upload_id,identity));expect(next.upload_id).toBe(first.upload_id);expect(next.upload_token).not.toBe(grant.upload_token);grant=next;}
  await expect(f.tx(t=>f.uploads.resume(t,f.actor,first.upload_id,identity))).rejects.toMatchObject({code:'UPLOAD_RESUME_UNAVAILABLE'});
  await expect(f.uploads.stage(first.upload_id,first.upload_token,Readable.from(bytes))).rejects.toMatchObject({code:'UPLOAD_GRANT_EXPIRED'});
  await f.tx(t=>f.uploads.abandon(t,f.actor,first.upload_id,identity));expect((await f.receipt(first.upload_id)).status).toBe('ABANDONED');
  await expect(f.uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes))).rejects.toMatchObject({code:'UPLOAD_GRANT_EXPIRED'});
  await expect(f.tx(t=>t.query("UPDATE p07.upload_sessions SET status='ISSUED' WHERE id=$1",[first.upload_id]))).rejects.toMatchObject({message:'UPLOAD_RECOVERY_REVOKED'});
  await expect(f.tx(t=>t.query('UPDATE p07.upload_sessions SET expected_bytes=expected_bytes+1 WHERE id=$1',[first.upload_id]))).rejects.toMatchObject({message:'UPLOAD_IDENTITY_IMMUTABLE'});
 });
 it('counts expired pending transfers across roles and text without double-counting a completion',async()=>{
  const f=await fixture(),a=await f.tx(t=>f.uploads.issue(t,f.actor,f.task.task_id,{name:'a',bytes:20000000,sha256:'a'.repeat(64),mime:'text/plain',role:'SOURCE'})),b=await f.tx(t=>f.uploads.issue(t,f.actor,f.task.task_id,{name:'b',bytes:20000000,sha256:'b'.repeat(64),mime:'text/plain',role:'SOURCE'}));
  await f.tx(t=>f.uploads.issue(t,f.actor,f.task.task_id,{name:'template',bytes:5000000,sha256:'c'.repeat(64),mime:'text/plain',role:'TEMPLATE'}));
  await db.admin.query("UPDATE p07.upload_sessions SET expires_at=now()-interval '1 second' WHERE task_id=$1",[f.task.task_id]);
  await expect(f.tx(t=>f.uploads.issue(t,f.actor,f.task.task_id,{name:'over',bytes:5000001,sha256:'d'.repeat(64),mime:'text/plain',role:'SOURCE'}))).rejects.toMatchObject({code:'LIMIT_EXCEEDED'});
  await expect(f.issue(Buffer.from('x'),'TEMPLATE')).rejects.toMatchObject({code:'LIMIT_EXCEEDED'});
  await f.tx(t=>f.uploads.abandon(t,f.actor,a.upload_id,{expected_bytes:20000000,expected_sha256:'a'.repeat(64)}));
  const fresh=await f.issue(Buffer.from('new'));expect(fresh.upload_id).not.toBe(a.upload_id);
  await expect(db.app.withOwner(newId(),t=>f.uploads.receipt(t,{...f.actor,owner:newId()},b.upload_id))).rejects.toThrow();
  const countFixture=await fixture();for(let n=0;n<10;n++)await countFixture.issue(Buffer.from('pending'+n));
  await expect(countFixture.tx(t=>countFixture.tasks.addSource(t,countFixture.actor,countFixture.task.task_id,{role:'SOURCE',text:'cannot bypass pending source count',expected_task_version:countFixture.task.version}))).rejects.toMatchObject({code:'LIMIT_EXCEEDED'});
 });
 it('cleans a partial rolled-back intake on exact-ID retry and reports corruption instead of claiming a received file',async()=>{
  const f=await fixture(),bytes=Buffer.from('original bytes'),grant=await f.issue(bytes),key='intake/'+f.session.session_id+'/'+grant.upload_id+'.bin';
  await f.store.write(key,Buffer.from('orphan partial'));
  await f.uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes));expect((await f.store.read(key)).equals(bytes)).toBe(true);
  await writeFile(join(f.store.root,key),'modified');expect((await f.receipt(grant.upload_id)).status).toBe('CORRUPT');
  await expect(f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}))).rejects.toThrow();
  await f.tx(t=>f.uploads.abandon(t,f.actor,grant.upload_id,{expected_bytes:bytes.length,expected_sha256:sha256(bytes)}));await expect(f.store.read(key)).rejects.toThrow();
 });
 it('rejects corrupted completed-source retries without creating another source',async()=>{
  const f=await fixture(),bytes=Buffer.from('completed original'),grant=await f.issue(bytes);await f.uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes));
  const completed=await f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}));
  const row=(await db.admin.query('SELECT object_key FROM p07.source_files WHERE id=$1',[completed.source_id])).rows[0];await writeFile(join(f.store.root,row.object_key),'corrupt');
  expect((await f.receipt(grant.upload_id)).status).toBe('CORRUPT');await expect(f.tx(t=>f.uploads.complete(t,f.actor,grant.upload_id,{observed_hash:sha256(bytes)}))).rejects.toMatchObject({code:'UPLOAD_HASH_MISMATCH'});
  expect((await db.admin.query('SELECT count(*)::integer n FROM p07.source_files WHERE owner_id=$1',[f.owner])).rows[0].n).toBe(1);
 });
 it('requires unresolved file acknowledgement and association before full analysis, and rejects closed-session revival',async()=>{
  const f=await fixture(),bytes=Buffer.from('file scope'),grant=await f.issue(bytes);const text=await f.tx(t=>f.tasks.addSource(t,f.actor,f.task.task_id,{role:'SOURCE',text:'source text',expected_task_version:f.task.version}));
  await f.tx(t=>t.query("INSERT INTO p07.consents(id,owner_id,policy_id,scope,action,effective_at) VALUES($1,$2,'bfe873aa-192a-43f6-8c64-673d04372700','PROCESS_DATA','GRANT',now())",[newId(),f.owner]));
  await expect(f.tx(t=>f.tasks.analyze(t,f.actor,f.task.task_id,{agent_session_id:f.session.session_id,source_set_version:text.source_set_version,goal_version:1}))).rejects.toMatchObject({code:'UPLOADS_UNRESOLVED'});
  const session=await f.tx(t=>f.tasks.readSession(t,f.session.session_id));await f.tx(t=>f.tasks.closeSession(t,f.actor,f.session.session_id,{expected_version:session.version,reason:'synthetic upload cleanup'}));
  const job=(await db.worker.pool.query<Job>("SELECT * FROM p07.claim_job('upload-cleanup',60)")).rows[0]!;
  // Bootstrap rows are older, cleanup has priority 100 and therefore is the selected job.
  expect(job.kind).toBe('CLEANUP');await new RuntimeCleaner(db.worker,f.store,{stop:async()=>{}}).execute(job);
  expect((await f.receipt(grant.upload_id))).toMatchObject({status:'CLOSED',editable:false,source_id:null});
  await expect(f.tx(t=>f.uploads.resume(t,f.actor,grant.upload_id,{expected_bytes:bytes.length,expected_sha256:sha256(bytes)}))).rejects.toThrow();
  await expect(f.store.read('intake/'+f.session.session_id+'/'+grant.upload_id+'.bin')).rejects.toThrow();
 });
});
