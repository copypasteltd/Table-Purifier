import {afterEach,describe,expect,it} from 'vitest';
import {link,mkdir,rm,symlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {LocalStore} from '../../src/storage/local-store.js';
import {PROJECT_ROOT} from '../../src/shared/config.js';
import {newId} from '../../src/shared/crypto.js';
import type {AgentOutput} from '../../src/agent/runner.js';
import {Checkpoints,checkpointInventory,type CheckpointScope} from '../../src/worker/checkpoints.js';
const roots:string[]=[];afterEach(async()=>{for(const root of roots.splice(0))await rm(root,{recursive:true,force:true});});
async function fixture(){
 const root=join(PROJECT_ROOT,'runtime/tests','checkpoint-'+newId());roots.push(root);
 const store=new LocalStore(root,PROJECT_ROOT);await store.initialize();const session=newId();await store.prepareSession(session);
 const thread=newId(),key='sessions/'+session+'/session/codex/sessions/2026/12/01/rollout-'+thread+'.jsonl';
 await store.write(key,Buffer.from(JSON.stringify({type:'session_meta',payload:{id:thread}})+'\n'+JSON.stringify({type:'synthetic',payload:'任务正文😀'})+'\n'));
 await store.write('sessions/'+session+'/work/clean.py',Buffer.from('print("synthetic")'));
 const source=await store.write('sessions/'+session+'/inputs/source/'+newId()+'.txt',Buffer.from('合成资料'));
 const scope:CheckpointScope={owner_id:newId(),session_id:session,task_id:newId(),job_id:newId(),operation_id:newId(),run_id:newId(),phase:'BATCH',task_epoch:2,goal_version:1,source_set_sha256:'a'.repeat(64),binding_sha256:'b'.repeat(64),contract_sha256:'c'.repeat(64),control_sha256:'d'.repeat(64),runtime_sha256:'e'.repeat(64)};
 const output:AgentOutput={threadId:thread,data:{protocol:'SYNTHETIC_NO_MODEL',text:'候选'},units:[],usage:{input_tokens:1,cached_input_tokens:0,cache_write_input_tokens:0,output_tokens:1,reasoning_output_tokens:0},receipt:{bootstrap_completed:true,host_composition_verified:true,loaded_file_count:7,skill_manifest_sha256:'f'.repeat(64),context_sha256:'1'.repeat(64)},isolationReceipt:{synthetic:true}};
 const cp=new Checkpoints(store),turn={id:newId(),attempt_id:newId(),ordinal:1,fence:3};
 const saved=await cp.capture(scope,turn,output,42.2,1000,[source]);
 const expected={owner_id:scope.owner_id,session_id:session,thread_id:thread,runtime_sha256:scope.runtime_sha256,fence:4,job_id:scope.job_id,scope};
 return {root,store,session,key,source,thread,scope,output,cp,turn,saved,expected};
}
describe('private completed-turn dual checkpoints',()=>{
 it('seals and independently rereads exact files, original thread and source scope with bounded elapsed time',async()=>{
  const f=await fixture();const restored=await f.cp.verify(f.saved.ref,f.expected);
  expect(restored.output).toEqual(f.output);expect(restored.checkpoint.elapsed_ms).toBe(43);expect(restored.checkpoint.budget_reserved_ms).toBe(1000);
  expect(restored.checkpoint.files.some(x=>x.path==='work/clean.py')).toBe(true);expect(restored.checkpoint.thread_files).toEqual([f.key.split('/').slice(2).join('/')]);
  expect(JSON.stringify(f.saved.ref)).not.toContain('候选');
 });
 it('rejects wrong owner, thread, runtime, old job fence and changed input before reuse',async()=>{
  const f=await fixture();for(const patch of [{owner_id:newId()},{thread_id:newId()},{runtime_sha256:'0'.repeat(64)},{fence:2}])await expect(f.cp.verify(f.saved.ref,{...f.expected,...patch})).rejects.toMatchObject({code:'CHECKPOINT_SCOPE_MISMATCH'});
  await expect(f.cp.verify(f.saved.ref,{...f.expected,scope:{...f.scope,task_epoch:3}})).rejects.toMatchObject({code:'CHECKPOINT_INPUT_CHANGED'});
  // A distinct subsequent job has its own fence coordinate; it still verifies files and thread.
  await expect(f.cp.verify(f.saved.ref,{...f.expected,scope:undefined,job_id:newId(),fence:1})).resolves.toBeDefined();
 });
 it.each(['changed','missing','extra'] as const)('rejects %s work files rather than recreating or calling a model',async kind=>{
  const f=await fixture(),path=join(f.root,'sessions',f.session,'work','clean.py');
  if(kind==='changed')await writeFile(path,'changed');else if(kind==='missing')await rm(path);else await writeFile(join(f.root,'sessions',f.session,'work','extra.py'),'extra');
  await expect(f.cp.verify(f.saved.ref,f.expected)).rejects.toMatchObject({code:'CHECKPOINT_FILES_CHANGED'});
 });
 it('rejects replaced thread history, wrong first metadata and missing thread inventory',async()=>{
  const f=await fixture();await writeFile(join(f.root,f.key),JSON.stringify({type:'session_meta',payload:{id:newId()}})+'\n');
  await expect(f.cp.verify(f.saved.ref,f.expected)).rejects.toThrow();
  await expect(f.cp.capture(f.scope,f.turn,f.output,1,1000,[f.source])).rejects.toMatchObject({code:'CHECKPOINT_THREAD_MISSING'});
 });
 it('does not accept manifest, source or completion tampering',async()=>{
  const f=await fixture();const path=join(f.root,f.saved.ref.manifest_ref),original=await f.store.read(f.saved.ref.manifest_ref);
  await writeFile(path,Buffer.from('{}'));await expect(f.cp.verify(f.saved.ref,f.expected)).rejects.toMatchObject({code:'CHECKPOINT_MANIFEST_CHANGED'});await writeFile(path,original);
  const sourceBytes=await f.store.read(f.source.key);await writeFile(join(f.root,f.source.key),'changed');await expect(f.cp.verify(f.saved.ref,f.expected)).rejects.toMatchObject({code:'CHECKPOINT_SOURCE_CHANGED'});await writeFile(join(f.root,f.source.key),sourceBytes);
  await writeFile(join(f.root,f.saved.checkpoint.completion.key),'{}');await expect(f.cp.verify(f.saved.ref,f.expected)).rejects.toMatchObject({code:'CHECKPOINT_COMPLETION_CHANGED'});
 });
 it('never traverses a symlink/junction or admits hard-linked workspace data',async()=>{
  const f=await fixture(),external=join(f.root,'outside');await mkdir(external);await writeFile(join(external,'private.txt'),'outside');
  const target=join(f.root,'sessions',f.session,'work','linked');await symlink(external,target,process.platform==='win32'?'junction':'dir');
  await expect(checkpointInventory(f.store,f.session)).rejects.toMatchObject({code:'CHECKPOINT_PATH_UNSAFE'});await rm(target);
  const hard=join(f.root,'sessions',f.session,'work','hard.txt');await link(join(external,'private.txt'),hard);await expect(checkpointInventory(f.store,f.session)).rejects.toMatchObject({code:'CHECKPOINT_BUDGET_EXCEEDED'});await rm(hard);
  expect(await f.store.read(f.source.key)).toEqual(Buffer.from('合成资料'));
 });
 it('requires all three bounded inventory roots and rejects unsafe names/depth',async()=>{
  const f=await fixture();const long=join(f.root,'sessions',f.session,'work',...Array.from({length:19},(_,i)=>'d'+i));await mkdir(long,{recursive:true});
  await expect(checkpointInventory(f.store,f.session)).rejects.toMatchObject({code:'CHECKPOINT_BUDGET_EXCEEDED'});
 });
 it('does not checkpoint across sessions or restore a destroyed runtime',async()=>{
  const f=await fixture();const foreign=await f.store.write('sessions/'+newId()+'/inputs/source/'+newId()+'.txt',Buffer.from('other'));
  await expect(f.cp.capture(f.scope,f.turn,f.output,1,1000,[foreign])).rejects.toMatchObject({code:'CHECKPOINT_SCOPE_MISMATCH'});
  await f.store.destroySession(f.session);await expect(f.cp.verify(f.saved.ref,f.expected)).rejects.toThrow();
 });
});
