import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {rm,writeFile,symlink,readFile} from 'node:fs/promises';
import {PassThrough,Readable} from 'node:stream';
import {nativePostgres} from '../helpers/native-postgres.js';
import {executionFixture} from '../helpers/execution-fixture.js';
import {PROJECT_ROOT,loadConfig} from '../../src/shared/config.js';
import {newId,sha256} from '../../src/shared/crypto.js';
import {LocalStore} from '../../src/storage/local-store.js';
import {TaskService} from '../../src/domain/task-service.js';
import {UploadService} from '../../src/domain/upload-service.js';
import {RuntimeCleaner} from '../../src/worker/cleanup.js';
import {StorageReclaimer} from '../../src/worker/storage-reclaimer.js';
import type {Actor} from '../../src/domain/models.js';
import type {Job} from '../../src/db/queue.js';
const root=join(PROJECT_ROOT,'runtime/tests/reclamation-'+newId()),runtime=executionFixture();let db:Awaited<ReturnType<typeof nativePostgres>>;
beforeAll(async()=>{db=await nativePostgres();});afterAll(async()=>{await db?.close();await rm(root,{recursive:true,force:true});});
async function fixture(){
 const owner=newId(),actor:Actor={owner,identity:newId(),provider:'ALIPAY',appAlias:'synthetic-reclamation'};await db.admin.query("INSERT INTO p07.accounts(id,status) VALUES($1,'ACTIVE')",[owner]);
 const store=new LocalStore(join(root,owner),PROJECT_ROOT);await store.initialize();const config=loadConfig({P07_ENV:'test',P07_TOKEN_SECRET:'synthetic-reclamation-secret-over-32-characters'},false);
 const tasks=new TaskService(config,store,{enabled:true,skillHash:runtime.skill_manifest_sha256,profileId:runtime.profile_id,skillReleaseId:'synthetic',snapshot:async()=>runtime}),uploads=new UploadService(config,db.app,tasks),tx=<T>(fn:Parameters<typeof db.app.withOwner<T>>[1])=>db.app.withOwner(owner,fn);
 const session=await tx(t=>tasks.session(t,actor,{client_request_id:newId(),skill_release_id:'synthetic'}));await store.prepareSession(session.session_id);await db.admin.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2 WHERE id=$1",[session.session_id,{bootstrap_completed:true,host_composition_verified:true,loaded_file_count:8,skill_manifest_sha256:runtime.skill_manifest_sha256,context_sha256:runtime.skill_context_sha256}]);
 const task=await tx(t=>tasks.create(t,actor,{client_request_id:newId(),agent_session_id:session.session_id,mode:'DISCOVER'}));await db.admin.query("UPDATE p07.jobs SET status='DONE' WHERE owner_id=$1 AND kind='BOOTSTRAP'",[owner]);
 let stops=0,failStop=false;const stop=async()=>{stops++;if(failStop)throw new Error('synthetic stop refusal');},collector=new StorageReclaimer(db.worker,store,{stop}),cleaner=new RuntimeCleaner(db.worker,store,{stop});
 const issue=(bytes=Buffer.from('SYNTHETIC_PRIVATE_BYTES'),role:'SOURCE'|'TEMPLATE'='SOURCE')=>tx(t=>uploads.issue(t,actor,task.task_id,{name:'SYNTHETIC_PRIVATE_FILENAME.txt',bytes:bytes.length,mime:'text/plain',sha256:sha256(bytes),role}));
 const completed=async(bytes=Buffer.from('SYNTHETIC_PRIVATE_BYTES'))=>{const grant=await issue(bytes);await uploads.stage(grant.upload_id,grant.upload_token,Readable.from(bytes));const source=await tx(t=>uploads.complete(t,actor,grant.upload_id,{observed_hash:sha256(bytes)}));const key='intake/'+session.session_id+'/'+grant.upload_id+'.bin',sourceKey='sessions/'+session.session_id+'/inputs/source/'+source.source_id+'.bin';return {bytes,grant,source,key,sourceKey};};
 const close=async()=>{const current=await tx(t=>tasks.readSession(t,session.session_id));await tx(t=>tasks.closeSession(t,actor,session.session_id,{expected_version:current.version,reason:'Synthetic reclamation finish'}));const job=(await db.worker.pool.query<Job>("SELECT * FROM p07.claim_job('reclaim-fixture',60)")).rows[0]!;expect(job.kind).toBe('CLEANUP');expect(job.owner_id).toBe(owner);await cleaner.execute(job);await db.admin.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE id=$1",[job.id]);};
 return {owner,actor,store,config,tasks,uploads,tx,task,session,collector,cleaner,issue,completed,close,stops:()=>stops,setStopFailure:(value:boolean)=>{failStop=value;}};
}
describe('scoped storage reclamation in native PostgreSQL; no model or real platform',()=>{
 it('reclaims only a completed intake copy after exact source readback, leaves source/link/receipt unchanged and is idempotent',async()=>{
  const f=await fixture();try{const c=await f.completed(),current=await f.tx(t=>f.tasks.view(t,f.task.task_id));await f.tx(t=>f.tasks.addSource(t,f.actor,f.task.task_id,{source_id:c.source.source_id,role:'SOURCE',expected_task_version:current.version}));
   expect(await f.collector.intake(f.owner,c.grant.upload_id)).toBe(true);await expect(f.store.read(c.key)).rejects.toMatchObject({code:'ENOENT'});expect(sha256(await f.store.read(c.sourceKey))).toBe(sha256(c.bytes));expect(await f.tx(t=>f.uploads.receipt(t,f.actor,c.grant.upload_id))).toMatchObject({status:'COMPLETED',linked:true});
   expect((await f.tx(t=>f.uploads.complete(t,f.actor,c.grant.upload_id,{observed_hash:sha256(c.bytes)}))).source_id).toBe(c.source.source_id);expect(await f.collector.intake(f.owner,c.grant.upload_id)).toBe(false);const row=(await f.tx(t=>t.query('SELECT * FROM p07.upload_sessions WHERE id=$1',[c.grant.upload_id]))).rows[0];expect(row.received_object_key).toBeNull();expect(row.intake_reclaimed_at).toBeTruthy();
   await expect(f.tx(t=>t.query('UPDATE p07.upload_sessions SET intake_reclaimed_at=NULL WHERE id=$1',[row.id]))).rejects.toMatchObject({message:'INTAKE_RECLAMATION_IMMUTABLE'});await expect(f.tx(t=>t.query('UPDATE p07.upload_sessions SET received_object_key=$2 WHERE id=$1',[row.id,c.key]))).rejects.toMatchObject({message:'INTAKE_RECLAMATION_INVALID'});
   const audit=(await f.tx(t=>t.query("SELECT details FROM p07.audit_events WHERE action='STORAGE_RECLAMATION' AND resource_id=$1",[row.id]))).rows;expect(audit).toHaveLength(1);expect(audit[0].details).toMatchObject({status:'RECLAIMED',source_preserved:true});expect(JSON.stringify(audit)).not.toContain('SYNTHETIC_PRIVATE');
  }finally{await f.close();}
 });
 it.each(['missing','changed'])('retains the intake when completed source is %s and records a content-free failure without blocking other candidates',async mode=>{
  const f=await fixture();try{const c=await f.completed();if(mode==='missing')await f.store.removeObject(c.sourceKey);else await writeFile(join(f.store.root,c.sourceKey),'changed');
   const errors:unknown[]=[];await f.collector.maintain(e=>errors.push(e));expect(errors.length).toBeGreaterThan(0);expect((await f.store.read(c.key)).equals(c.bytes)).toBe(true);const row=(await f.tx(t=>t.query('SELECT intake_reclaimed_at,intake_reclaim_checked_at,intake_reclaim_error_code FROM p07.upload_sessions WHERE id=$1',[c.grant.upload_id]))).rows[0];expect(row.intake_reclaimed_at).toBeNull();expect(row.intake_reclaim_checked_at).toBeTruthy();expect(row.intake_reclaim_error_code).toBeTruthy();expect((await db.worker.pool.query('SELECT * FROM p07.storage_reclamation_candidates(20) WHERE resource_id=$1',[c.grant.upload_id])).rowCount).toBe(0);
  }finally{await f.close();}
 });
 it('never equates expired transfer tokens with abandoned received content and cannot pass an active transfer lock',async()=>{
  const f=await fixture();try{const bytes=Buffer.from('retained until original session closes'),grant=await f.issue(bytes),stream=new PassThrough();let enter!:()=>void,release!:()=>void;const ready=new Promise<void>(r=>{enter=r;}),hold=new Promise<void>(r=>{release=r;});const staging=f.uploads.stage(grant.upload_id,grant.upload_token,stream,async()=>{enter();await hold;});stream.end(bytes);await ready;
   try{expect(await f.collector.intake(f.owner,grant.upload_id)).toBe(false);expect((await f.store.read('intake/'+f.session.session_id+'/'+grant.upload_id+'.bin')).equals(bytes)).toBe(true);}finally{release();await staging;}
   await db.admin.query("UPDATE p07.upload_sessions SET expires_at=now()-interval '1 minute' WHERE id=$1",[grant.upload_id]);expect(await f.collector.intake(f.owner,grant.upload_id)).toBe(false);expect((await f.tx(t=>f.uploads.receipt(t,f.actor,grant.upload_id))).can_complete).toBe(true);expect((await db.worker.pool.query('SELECT * FROM p07.storage_reclamation_candidates(20) WHERE resource_id=$1',[grant.upload_id])).rowCount).toBe(0);
  }finally{await f.close();}
 });
 it('retries deletion after a file was removed but the original database transaction rolled back',async()=>{
  const f=await fixture();try{const c=await f.completed(),remove=f.store.removeIntakeCopy.bind(f.store);let inject=true;f.store.removeIntakeCopy=async(...args)=>{const n=await remove(...args);if(inject){inject=false;throw new Error('synthetic after unlink before commit');}return n;};await expect(f.collector.intake(f.owner,c.grant.upload_id)).rejects.toThrow('synthetic');expect((await f.tx(t=>t.query('SELECT intake_reclaimed_at FROM p07.upload_sessions WHERE id=$1',[c.grant.upload_id]))).rows[0].intake_reclaimed_at).toBeNull();expect(await f.collector.intake(f.owner,c.grant.upload_id)).toBe(true);expect((await f.store.read(c.sourceKey)).equals(c.bytes)).toBe(true);
  }finally{await f.close();}
 });
 it('rejects cross-owner lookup and a forged intake pointer without deleting either object',async()=>{
  const f=await fixture();try{const c=await f.completed();await expect(f.collector.intake(newId(),c.grant.upload_id)).rejects.toMatchObject({code:'RESOURCE_NOT_FOUND'});await f.store.write('staging/'+newId()+'/keep.txt',Buffer.from('independent'));await f.tx(t=>t.query('UPDATE p07.upload_sessions SET received_object_key=$2 WHERE id=$1',[c.grant.upload_id,'intake/'+newId()+'/'+c.grant.upload_id+'.bin']));await expect(f.collector.intake(f.owner,c.grant.upload_id)).rejects.toMatchObject({code:'INTAKE_SCOPE_MISMATCH'});expect((await f.store.read(c.key)).equals(c.bytes)).toBe(true);
  }finally{await f.close();}
 });
 it('requeues only terminal sessions missing cleanup and reaps closed session-owned roots after stopping, preserving other sessions and results',async()=>{
  const f=await fixture();await f.tx(t=>t.query("UPDATE p07.agent_sessions SET status='CANCELED' WHERE id=$1",[f.session.session_id]));expect(await f.collector.session(f.owner,f.session.session_id)).toBe(false);const queued=(await f.tx(t=>t.query("SELECT id FROM p07.jobs WHERE owner_id=$1 AND kind='CLEANUP'",[f.owner]))).rows;expect(queued).toHaveLength(1);await f.close();
  const sibling=newId(),result=newId();await f.store.prepareSession(sibling);await f.store.write('results/'+f.owner+'/'+result+'/standard.json',Buffer.from('PUBLISHED_RESULT_MUST_STAY'));await f.store.write('sessions/'+f.session.session_id+'/late.txt',Buffer.from('late body'));await f.store.write('intake/'+f.session.session_id+'/'+newId()+'.bin',Buffer.from('late input'));await f.store.write('staging/'+f.session.session_id+'/'+newId()+'/probe.txt',Buffer.from('late probe'));
  const stops=f.stops();expect(await f.collector.session(f.owner,f.session.session_id)).toBe(true);expect(f.stops()).toBe(stops+1);await expect(f.store.read('sessions/'+f.session.session_id+'/late.txt')).rejects.toMatchObject({code:'ENOENT'});expect((await f.store.read('results/'+f.owner+'/'+result+'/standard.json')).toString()).toBe('PUBLISHED_RESULT_MUST_STAY');expect(await f.store.read('sessions/'+sibling+'/control/.keep')).toHaveLength(0);expect(await f.collector.session(f.owner,f.session.session_id)).toBe(true);
 });
 it('retains closed-session residues on stop failure, pending jobs or a session advisory lock; skips active runtime',async()=>{
  const f=await fixture();expect(await f.collector.session(f.owner,f.session.session_id)).toBe(false);await f.close();const key='sessions/'+f.session.session_id+'/late.txt';await f.store.write(key,Buffer.from('must retain'));f.setStopFailure(true);await expect(f.collector.session(f.owner,f.session.session_id)).rejects.toThrow('synthetic');expect(await f.store.read(key)).toHaveLength(11);f.setStopFailure(false);
  const held=await db.worker.pool.connect();try{await held.query('SELECT pg_advisory_lock(hashtextextended($1,0))',['p07-session:'+f.session.session_id]);expect(await f.collector.session(f.owner,f.session.session_id)).toBe(false);}finally{await held.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',['p07-session:'+f.session.session_id]);held.release();}
  const job=newId();await f.tx(t=>t.query("INSERT INTO p07.jobs(id,owner_id,kind,status,dedupe_key,payload) VALUES($1::uuid,$2,'ANALYZE','READY',$1::text,$3)",[job,f.owner,{session_id:f.session.session_id}]));await expect(f.collector.session(f.owner,f.session.session_id)).rejects.toMatchObject({code:'SESSION_RECLAMATION_BUSY'});expect(await f.store.read(key)).toHaveLength(11);await db.admin.query("UPDATE p07.jobs SET status='DONE' WHERE id=$1",[job]);expect(await f.collector.session(f.owner,f.session.session_id)).toBe(true);
 });
 it('uses a worker-only bounded candidate inventory and never emits names, object keys or upload tokens',async()=>{
  const f=await fixture();try{const c=await f.completed();await expect(db.app.pool.query('SELECT * FROM p07.storage_reclamation_candidates(20)')).rejects.toMatchObject({code:'42501'});const rows=(await db.worker.pool.query('SELECT * FROM p07.storage_reclamation_candidates(1000)')).rows;expect(rows.filter(r=>r.kind==='UPLOAD_INTAKE').length).toBeLessThanOrEqual(20);expect(rows.filter(r=>r.kind==='SESSION_RESIDUE').length).toBeLessThanOrEqual(20);expect(rows.some(r=>r.resource_id===c.grant.upload_id&&r.owner_id===f.owner)).toBe(true);expect(Object.keys(rows.find(r=>r.resource_id===c.grant.upload_id))).toEqual(['kind','owner_id','resource_id']);expect(JSON.stringify(rows)).not.toContain('SYNTHETIC_PRIVATE');
  }finally{await f.close();}
 });
});
