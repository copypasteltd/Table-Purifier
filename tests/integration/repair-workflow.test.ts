import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {rm,writeFile} from 'node:fs/promises';
import {nativePostgres} from '../helpers/native-postgres.js';
import {executionFixture} from '../helpers/execution-fixture.js';
import {newId,contentHash,sha256} from '../../src/shared/crypto.js';
import {loadConfig,PROJECT_ROOT} from '../../src/shared/config.js';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {LocalStore} from '../../src/storage/local-store.js';
import {TaskService} from '../../src/domain/task-service.js';
import {CommerceService} from '../../src/domain/commerce-service.js';
import {insertRow} from '../../src/db/database.js';
import {merchantReference} from '../../src/platforms/http.js';
import {WorkerEngine} from '../../src/worker/engine.js';
import type {AgentInput,AgentRuntime} from '../../src/agent/runner.js';
import type {Actor} from '../../src/domain/models.js';
import type {SourceUnit} from '../../src/validation/result.js';
import type {RepairIntent} from '../../src/worker/repair-intents.js';
import {AppError} from '../../src/shared/errors.js';
import {StorageReclaimer,reclaimUnpublishedResults} from '../../src/worker/storage-reclaimer.js';

const contracts=new Contracts(),root=join(PROJECT_ROOT,'runtime/tests','repair-flow-'+newId()),execution=executionFixture();
let db:Awaited<ReturnType<typeof nativePostgres>>;
beforeAll(async()=>{db=await nativePostgres();await contracts.initialize();});
afterAll(async()=>{await db?.close();await rm(root,{recursive:true,force:true});});
async function fixture(){
 const owner=newId(),actor:Actor={owner,identity:newId(),provider:'ALIPAY',appAlias:'synthetic-repair-'+newId()};
 await db.admin.query("INSERT INTO p07.accounts(id,status) VALUES($1,'ACTIVE')",[owner]);
 const store=new LocalStore(join(root,owner),PROJECT_ROOT);await store.initialize();
 const config=loadConfig({P07_ENV:'test',P07_TOKEN_SECRET:'test-only-secret-32-characters-long',P07_COMMERCE_ENABLED:'true',P07_ALIPAY_ENABLED:'true'},false);
 const tasks=new TaskService(config,store,{enabled:true,skillReleaseId:'synthetic-test-only',skillHash:execution.skill_manifest_sha256,profileId:execution.profile_id,snapshot:async()=>execution});
 const commerce=new CommerceService(config,tasks,new Map([['ALIPAY',{configured:true,appAlias:actor.appAlias} as never]]),async()=>true);
 const tx=<T>(fn:Parameters<typeof db.app.withOwner<T>>[1])=>db.app.withOwner(owner,fn);
 const session=await tx(t=>tasks.session(t,actor,{client_request_id:newId(),skill_release_id:'synthetic-test-only'}));await store.prepareSession(session.session_id);
 const receipt={bootstrap_completed:true as const,host_composition_verified:true as const,loaded_file_count:9,skill_manifest_sha256:execution.skill_manifest_sha256,context_sha256:execution.skill_context_sha256};
 await db.admin.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2 WHERE id=$1",[session.session_id,receipt]);
 const task=await tx(t=>tasks.create(t,actor,{client_request_id:newId(),agent_session_id:session.session_id,mode:'DISCOVER'}));
 const source=await tx(t=>tasks.addSource(t,actor,task.task_id,{role:'SOURCE',text:' 张三 ',expected_task_version:task.version}));
 const sourceRow=await tx(async t=>(await tasks.sources(t,task.task_id))[0]!);
 const unit:SourceUnit={unit_id:newId(),source_id:sourceRow.id,ordinal:0,kind:'TEXT_SPAN',text:' 张三 ',sha256:sha256(' 张三 '),readability:'READABLE',confidence:null,limitations:[],locator:{version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:0,span:[0,4],bbox:null,path:null}};
 const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'DISCOVERED',purpose:'Synthetic bounded repair',row_kind:'one person per row',fields:[{field_id:'name',label:'Name',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:''}],identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const consent=newId();await tx(t=>insertRow(t,'consents',{id:consent,owner_id:owner,policy_id:'bfe873aa-192a-43f6-8c64-673d04372700',scope:'PROCESS_DATA',action:'GRANT',effective_at:new Date()}));
 await tx(t=>tasks.analyze(t,actor,task.task_id,{agent_session_id:session.session_id,source_set_version:source.source_set_version,goal_version:1}));
 const plan=newId(),proposal=newId(),planHash=contentHash({schema,purpose:'synthetic repair fixture'}),planKey='sessions/'+session.session_id+'/control/plan-fixture.json';
 await store.write(planKey,Buffer.from(JSON.stringify({protocol:'P07-SAVED-PLAN-1',analysis:{},units:[unit]})));
 await tx(async t=>{const current=(await t.query('SELECT * FROM p07.tasks WHERE id=$1',[task.task_id])).rows[0],set=(await t.query('SELECT * FROM p07.source_sets WHERE id=$1',[current.current_source_set_id])).rows[0];
  await insertRow(t,'execution_plans',{id:plan,owner_id:owner,task_id:task.task_id,session_id:session.session_id,version:1,status:'DRAFT',plan_sha256:planHash,source_set_sha256:set.content_sha256,skill_manifest_sha256:execution.skill_manifest_sha256,source_set_id:set.id,goal_version:1,content_ref:planKey,estimated_records:1,measured_units:1,summary:{strategy_summary:'Synthetic repair fixture',preview_record_count:0,limitations:[]}});
  const body:Schema['Proposal']={proposal_id:proposal,version:1,status:'FULL_DRAFT',source_set_version:set.version,goal_version:1,schema,suggestions:[],coverage:{confirmed_units:1,read_units:1,unreadable_units:0,excluded_units:0,scope_sha256:set.content_sha256,limitations:[]},preview_is_sample:true,preview_records:[],unmapped_important:[],change_preview:null};
  await insertRow(t,'schema_proposals',{id:proposal,owner_id:owner,task_id:task.task_id,source_set_id:set.id,goal_version:1,version:1,status:'FULL_DRAFT',content:body,coverage:body.coverage,content_sha256:contentHash(body),plan_id:plan});
  await t.query('UPDATE p07.tasks SET current_plan_id=$2 WHERE id=$1',[task.task_id,plan]);await t.query("UPDATE p07.agent_sessions SET status='WAITING_CONFIRMATION' WHERE id=$1",[session.session_id]);
 });
 const binding=await tx(t=>tasks.adopt(t,actor,task.task_id,{session_id:session.session_id,expected_proposal_version:1,expected_source_set_version:source.source_set_version,expected_goal_version:1})),current=await tx(t=>tasks.view(t,task.task_id));
 const contract=await tx(t=>tasks.confirm(t,actor,task.task_id,{session_id:session.session_id,plan_id:plan,plan_version:1,plan_hash:planHash,binding_id:binding.binding_id,policy_consent_id:consent,expected_versions:{task_version:current.version,source_set_version:source.source_set_version,goal_version:1}}));
 await db.admin.query("INSERT INTO p07.capability_releases(id,provider,app_alias,os,sku_id,build_id,capability_version,flags,evidence_index,commercial_enabled,effective_at) VALUES($1,'ALIPAY',$2,'ANDROID','synthetic-repair-sku','synthetic-build',$3,$4,$5,true,now())",[newId(),actor.appAlias,'fixture-'+newId(),{file_input:true,template_input:true,preview:true,export:true,payment:true},{refs:['SYNTHETIC_NOT_RELEASE_ACCEPTANCE']}]);
 const quote=await tx(t=>commerce.quote(t,actor,task.task_id,{session_id:session.session_id,contract_id:contract.contract_id,confirmed_plan_id:plan,plan_hash:planHash,origin_environment:{provider:'ALIPAY',app_alias:actor.appAlias,os:'ANDROID',host_version:'synthetic',base_sdk:'synthetic',build_id:'synthetic-build'}}));
 const order=await tx(t=>commerce.createOrder(t,actor,{quote_id:quote.quote_id!,contract_hash:contract.contract_hash}));
 await tx(async t=>{const row=(await t.query('SELECT * FROM p07.orders WHERE id=$1',[order.order_id])).rows[0];await commerce.applyPayment(t,actor,row,{provider:'ALIPAY',appAlias:actor.appAlias,merchantReference:merchantReference(order.order_id),providerReference:'synthetic-'+order.order_id,status:'CONFIRMED',amountMinor:order.amount.amount_minor,amountUnit:order.amount.amount_unit,factKey:'synthetic-'+order.order_id,paidAt:new Date().toISOString()});});
 const run=await tx(t=>commerce.createRun(t,actor,task.task_id,{session_id:session.session_id,contract_id:contract.contract_id,order_id:order.order_id,confirmed_plan_hash:planHash}));
 await db.admin.query("UPDATE p07.jobs SET status='DONE' WHERE owner_id=$1 AND kind IN('BOOTSTRAP','ANALYZE')",[owner]);
 const thread=newId(),record=newId(),evidence=newId();const candidate={protocol:'P07-CANDIDATE-1',schema_sha256:contentHash(schema),records:[{record_id:record,ordinal:0,disposition:'ACCEPTED',fields:[{field_id:'name',raw_text:' 张三 ',typed_value:'张三',status:'EXTRACTED',unit:null,evidence_ids:[evidence],transform_chain:[]}],issue_ids:[],exclusion_reason:null}],issues:[],evidence:[{evidence_id:evidence,unit_id:unit.unit_id,excerpt:' 张三 ',locator:unit.locator}],coverage:[{unit_id:unit.unit_id,disposition:'READ',reason:null}],limitations:[]};
 const calls:{phase:string;budget:number;input:AgentInput}[]=[],errors:unknown[]=[];let mode='success';
 const runtime:AgentRuntime={enabled:true,profileId:execution.profile_id,snapshot:async()=>execution,skill:{manifestHash:execution.skill_manifest_sha256} as never,stop:async()=>{},run:async input=>{
  calls.push({phase:input.phase,budget:input.budgetMs!,input});expect(input.threadId).toBe(input.phase==='BATCH'?null:thread);expect(input.budgetMs).toBeGreaterThan(0);expect(input.budgetMs).toBeLessThanOrEqual(900000);
  await store.write('sessions/'+session.session_id+'/session/codex/sessions/2026/12/02/rollout-'+thread+'.jsonl',Buffer.from(JSON.stringify({type:'session_meta',payload:{id:thread}})+'\n'));await input.onThread!(thread);
  const data=structuredClone(candidate);
  if(input.phase==='REPAIR'){
   expect((input.control.repair as {feedback:{attempt:number}}).feedback.attempt).toBe(1);
   if(mode==='drop')data.records=[];else if(mode==='change-fact')data.records[0]!.fields[0]!.typed_value='王五';
   else if(mode!=='no-fix')Object.assign(data.records[0]!.fields[0]!,{status:'NORMALIZED',transform_chain:[{rule_id:'TRIM',version:'P07-NORMALIZE-1',input_field_ids:['name'],description:''}]});
  }
  return {threadId:thread,units:[unit],receipt,isolationReceipt:{synthetic:true},usage:{input_tokens:1,cached_input_tokens:0,cache_write_input_tokens:0,output_tokens:1,reasoning_output_tokens:0},data};
 }};
 const engine=new WorkerEngine(db.worker,config,contracts,store,runtime,commerce,e=>{errors.push(e);});
 return {owner,actor,tx,store,session,task,run,contract,binding,order,thread,candidate,engine,calls,errors,setMode:(m:string)=>{mode=m;},
  async claim(kind:string){const job=await engine.claim('synthetic-repair-worker');expect(job?.kind).toBe(kind);expect(job?.owner_id).toBe(owner);return job!;},
  async intent(){return (await db.worker.withOwner(owner,t=>t.query<RepairIntent>('SELECT * FROM p07.repair_intents WHERE run_id=$1',[run.run_id]))).rows[0]!;},
  async cleanup(){const job=await this.claim('CLEANUP');await engine.process(job,new AbortController().signal);expect((await tx(t=>tasks.readSession(t,session.session_id))).status).toBe('CLOSED');await db.admin.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE owner_id=$1 AND status='READY'",[owner]);}
 };
}

describe('paid bounded repair with native PostgreSQL and explicit model/payment fixtures',()=>{
 it('persists one immutable feedback, conserves rows/facts, shares remaining budget, revalidates and atomically publishes',async()=>{
  const f=await fixture(),batch=await f.claim('BATCH');await f.engine.process(batch,new AbortController().signal);expect(f.errors).toEqual([]);expect(f.calls.map(c=>c.phase)).toEqual(['BATCH']);
  const intent=await f.intent();expect(intent.status).toBe('PENDING');expect((await db.admin.query('SELECT count(*)::integer n FROM p07.result_versions WHERE run_id=$1',[f.run.run_id])).rows[0].n).toBe(0);
  const feedback=JSON.parse((await f.store.read(intent.feedback_ref!)).toString('utf8'));expect(JSON.stringify(feedback)).not.toContain('张三');expect(feedback.targets[0].record_id).toBe(f.candidate.records[0]!.record_id);
  await expect(db.worker.withOwner(f.owner,t=>t.query('UPDATE p07.repair_intents SET original_sha256=$2 WHERE id=$1',[intent.id,'c'.repeat(64)]))).rejects.toMatchObject({message:'REPAIR_INTENT_IMMUTABLE'});
  await expect(f.tx(t=>t.query('SELECT id FROM p07.repair_intents'))).rejects.toMatchObject({code:'42501'});
  expect((await db.worker.withOwner(newId(),t=>t.query('SELECT id FROM p07.repair_intents WHERE id=$1',[intent.id]))).rowCount).toBe(0);
  await expect(db.worker.withOwner(f.owner,t=>t.query('DELETE FROM p07.repair_intents WHERE id=$1',[intent.id]))).rejects.toMatchObject({code:'42501'});
  await expect(db.worker.withOwner(f.owner,t=>t.query("UPDATE p07.repair_intents SET status='SUCCEEDED' WHERE id=$1",[intent.id]))).rejects.toMatchObject({message:'REPAIR_INTENT_TERMINAL'});
  const repair=await f.claim('REPAIR');await f.engine.process(repair,new AbortController().signal);expect(f.errors).toEqual([]);expect(f.calls.map(c=>c.phase)).toEqual(['BATCH','REPAIR']);expect(f.calls[1]!.budget).toBeLessThan(f.calls[0]!.budget);
  expect((await f.intent()).status).toBe('SUCCEEDED');const result=(await db.admin.query('SELECT * FROM p07.result_versions WHERE run_id=$1',[f.run.run_id])).rows[0];expect(result.quality_status).toBe('PASSED');
  expect((await db.admin.query('SELECT count(*)::integer n FROM p07.records WHERE result_id=$1',[result.id])).rows[0].n).toBe(1);
  expect((await db.admin.query('SELECT content_sha256 FROM p07.schema_bindings WHERE id=$1',[f.binding.binding_id])).rows[0].content_sha256).toBe(contentHash((f.calls[1]!.input.control.schema)));
  const budget=(await db.admin.query("SELECT sum(CASE WHEN kind IN('RESERVE','CONSUME') THEN compute_ms ELSE -compute_ms END)::bigint n FROM p07.run_budget_events WHERE contract_id=$1",[f.contract.contract_id])).rows[0].n;expect(budget).toBeGreaterThan(0);expect(budget).toBeLessThanOrEqual(900000);
  expect((await db.admin.query("SELECT count(*)::integer n FROM p07.jobs WHERE run_id=$1 AND kind='REPAIR'",[f.run.run_id])).rows[0].n).toBe(1);
  await f.cleanup();const purged=await f.intent();expect(purged.status).toBe('SUCCEEDED');expect(purged.feedback_ref).toBeNull();expect(purged.original_ref).toBeNull();expect(purged.purged_at).not.toBeNull();await expect(f.store.read(intent.original_ref!)).rejects.toThrow();
  await expect(db.worker.withOwner(f.owner,t=>t.query("UPDATE p07.repair_intents SET status='PENDING' WHERE id=$1",[intent.id]))).rejects.toMatchObject({message:'REPAIR_INTENT_TERMINAL'});
 });
 it.each(['drop','change-fact','no-fix'])('refuses %s repair, does not loop, and routes undelivered payment to original-order failure/refund',async mode=>{
  const f=await fixture();f.setMode(mode);await f.engine.process(await f.claim('BATCH'),new AbortController().signal);expect(f.errors).toEqual([]);
  await f.engine.process(await f.claim('REPAIR'),new AbortController().signal);expect(f.calls).toHaveLength(2);expect(f.errors).toHaveLength(1);expect(f.errors[0]).toMatchObject({code:mode==='no-fix'?'REPAIR_NOT_ACCEPTED':'REPAIR_SCOPE_CHANGED'});
  expect((await f.intent()).status).toBe('FAILED');expect((await db.admin.query('SELECT count(*)::integer n FROM p07.result_versions WHERE run_id=$1',[f.run.run_id])).rows[0].n).toBe(0);
  expect((await db.admin.query('SELECT refund_reserved_minor FROM p07.orders WHERE id=$1',[f.order.order_id])).rows[0].refund_reserved_minor).toBe(f.order.amount.amount_minor);
  expect((await db.admin.query("SELECT count(*)::integer n FROM p07.jobs WHERE run_id=$1 AND kind='REPAIR'",[f.run.run_id])).rows[0].n).toBe(1);await f.cleanup();
 });
 it('rechecks original paid rights before repair and never calls a model after reconciliation revokes them',async()=>{
  const f=await fixture();await f.engine.process(await f.claim('BATCH'),new AbortController().signal);await db.admin.query('UPDATE p07.orders SET reconciliation_required=true WHERE id=$1',[f.order.order_id]);
  await f.engine.process(await f.claim('REPAIR'),new AbortController().signal);expect(f.calls).toHaveLength(1);expect(f.errors[0]).toMatchObject({code:'PAYMENT_REQUIRED'});expect((await f.intent()).status).toBe('FAILED');await f.cleanup();
 });
 it('replays a completed repair checkpoint after transient publication failure without a third model call',async()=>{
  const f=await fixture();await f.engine.process(await f.claim('BATCH'),new AbortController().signal);const prepare=f.engine.publisher.prepare.bind(f.engine.publisher);let injected=false;
  f.engine.publisher.prepare=async(...args)=>{if(!injected){injected=true;throw new AppError('SYNTHETIC_REPAIR_IO',503,'Synthetic publication failure.',{},true);}return prepare(...args);};
  const repair=await f.claim('REPAIR');await f.engine.process(repair,new AbortController().signal);expect(f.calls).toHaveLength(2);expect(f.errors[0]).toMatchObject({code:'SYNTHETIC_REPAIR_IO'});
  await db.admin.query('UPDATE p07.jobs SET available_at=now() WHERE id=$1',[repair.id]);await f.engine.process(await f.claim('REPAIR'),new AbortController().signal);expect(f.calls).toHaveLength(2);expect(f.errors).toHaveLength(1);expect((await f.intent()).status).toBe('SUCCEEDED');await f.cleanup();
 });
 it('reclaims closed-runtime residues while rereading all nine published files byte-identically',async()=>{
  const f=await fixture();await f.engine.process(await f.claim('BATCH'),new AbortController().signal);await f.engine.process(await f.claim('REPAIR'),new AbortController().signal);expect(f.errors).toEqual([]);
  const files=(await f.tx(t=>t.query('SELECT a.object_key,a.sha256 FROM p07.artifacts a JOIN p07.artifact_sets s ON s.id=a.artifact_set_id WHERE s.run_id=$1 ORDER BY a.name',[f.run.run_id]))).rows;expect(files).toHaveLength(9);await f.cleanup();await f.store.write('sessions/'+f.session.session_id+'/late.txt',Buffer.from('synthetic late runtime residue'));
  const reclaimer=new StorageReclaimer(db.worker,f.store,{stop:async()=>{}});expect(await reclaimer.session(f.owner,f.session.session_id)).toBe(true);for(const file of files)expect(sha256(await f.store.read(file.object_key))).toBe(file.sha256);await expect(f.store.read('sessions/'+f.session.session_id+'/late.txt')).rejects.toMatchObject({code:'ENOENT'});
 });
 it('retains an active publication reservation, discards only an unreferenced terminal half-package and remains safe on repeated cleanup',async()=>{
  const f=await fixture(),resultId=newId(),artifactSetId=newId(),reservation={resultId,artifactSetId,resultVersion:1,createdAt:new Date().toISOString()},key='results/'+f.owner+'/'+resultId+'/result.json';
  await db.admin.query('UPDATE p07.runs SET publication_reservation=$2 WHERE id=$1',[f.run.run_id,reservation]);await f.store.write(key,Buffer.from('synthetic half-package'));
  await expect(db.worker.withOwner(f.owner,t=>reclaimUnpublishedResults(t,f.store,f.owner,f.task.task_id))).rejects.toMatchObject({code:'SESSION_RECLAMATION_BUSY'});expect((await f.store.read(key)).toString()).toBe('synthetic half-package');
  const current=await f.tx(t=>f.engine.commerce.tasks.readSession(t,f.session.session_id));await f.tx(t=>f.engine.commerce.tasks.closeSession(t,f.actor,f.session.session_id,{expected_version:current.version,reason:'Synthetic canceled publication'}));await db.admin.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE owner_id=$1 AND kind='BATCH'",[f.owner]);await f.cleanup();await expect(f.store.read(key)).rejects.toMatchObject({code:'ENOENT'});
  await f.store.write(key,Buffer.from('synthetic late half-package'));const reclaimer=new StorageReclaimer(db.worker,f.store,{stop:async()=>{}});expect(await reclaimer.session(f.owner,f.session.session_id)).toBe(true);await expect(f.store.read(key)).rejects.toMatchObject({code:'ENOENT'});expect(await reclaimer.session(f.owner,f.session.session_id)).toBe(true);
 });
 it('refuses repair before model execution when the original cumulative budget is exhausted',async()=>{
  const f=await fixture();await f.engine.process(await f.claim('BATCH'),new AbortController().signal);expect(f.errors).toEqual([]);
  const spent=(await db.admin.query("SELECT sum(CASE WHEN kind IN('RESERVE','CONSUME') THEN compute_ms ELSE -compute_ms END)::bigint n FROM p07.run_budget_events WHERE contract_id=$1",[f.contract.contract_id])).rows[0].n;
  await db.worker.withOwner(f.owner,t=>insertRow(t,'run_budget_events',{id:newId(),owner_id:f.owner,contract_id:f.contract.contract_id,run_id:f.run.run_id,kind:'CONSUME',event_key:'synthetic-budget-exhausted:'+newId(),compute_ms:900000-spent,usage:{synthetic:true}}));
  await f.engine.process(await f.claim('REPAIR'),new AbortController().signal);expect(f.calls).toHaveLength(1);expect(f.errors[0]).toMatchObject({code:'COMPUTE_BUDGET_EXCEEDED'});expect((await f.intent()).status).toBe('FAILED');await f.cleanup();
 });
 it('rejects damaged persisted feedback before a repair model call and does not create another intent',async()=>{
  const f=await fixture();await f.engine.process(await f.claim('BATCH'),new AbortController().signal);const intent=await f.intent();
  await writeFile(join(f.store.root,intent.feedback_ref!),'{}');await f.engine.process(await f.claim('REPAIR'),new AbortController().signal);
  expect(f.calls).toHaveLength(1);expect(f.errors[0]).toMatchObject({code:'REPAIR_INPUT_CHANGED'});expect((await f.intent()).status).toBe('FAILED');await f.cleanup();
 });

 it.each(['reconciliation','expired-grant'])('rechecks %s at final publication after a valid repair was prepared',async reason=>{
  const f=await fixture();await f.engine.process(await f.claim('BATCH'),new AbortController().signal);const prepare=f.engine.publisher.prepare.bind(f.engine.publisher);
  f.engine.publisher.prepare=async(...args)=>{const result=await prepare(...args);
   if(reason==='reconciliation')await db.admin.query('UPDATE p07.orders SET reconciliation_required=true WHERE id=$1',[f.order.order_id]);
   else await db.admin.query("UPDATE p07.entitlement_grants SET expires_at=now()-interval '1 second' WHERE contract_id=$1",[f.contract.contract_id]);
   return result;
  };
  await f.engine.process(await f.claim('REPAIR'),new AbortController().signal);expect(f.calls).toHaveLength(2);expect(f.errors[0]).toMatchObject({code:'PAYMENT_REQUIRED'});
  expect((await f.intent()).status).toBe('FAILED');expect((await db.admin.query('SELECT count(*)::integer n FROM p07.result_versions WHERE run_id=$1',[f.run.run_id])).rows[0].n).toBe(0);await f.cleanup();
 });

});
