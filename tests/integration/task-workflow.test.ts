import { afterAll,beforeAll,expect,it } from 'vitest';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { nativePostgres } from '../helpers/native-postgres.js';
import { newId,contentHash } from '../../src/shared/crypto.js';
import { loadConfig,PROJECT_ROOT } from '../../src/shared/config.js';
import { Contracts,type Schema } from '../../src/shared/contracts.js';
import { LocalStore } from '../../src/storage/local-store.js';
import { TaskService } from '../../src/domain/task-service.js';
import { DecisionService } from '../../src/domain/decision-service.js';
import { CorrectionService } from '../../src/domain/correction-service.js';
import { LibraryService } from '../../src/domain/library-service.js';
import { CommerceService } from '../../src/domain/commerce-service.js';
import { insertRow } from '../../src/db/database.js';
import type { Actor,PlanRow,SessionRow } from '../../src/domain/models.js';
import { merchantReference } from '../../src/platforms/http.js';
import { WorkerEngine } from '../../src/worker/engine.js';
import type { AgentRuntime } from '../../src/agent/runner.js';
import {reserveHostBudget,settleHostBudget,settleLostHostBudgets} from '../../src/worker/host-budget.js';
import type { SourceUnit } from '../../src/validation/result.js';
import { sha256 } from '../../src/shared/crypto.js';
import ExcelJS from 'exceljs';
import { ResultService } from '../../src/domain/result-service.js';
import { PrivacyService } from '../../src/domain/privacy-service.js';
import {executionFixture} from '../helpers/execution-fixture.js';
import {observedTools} from '../../src/agent/observations.js';
import {recordToolObservation} from '../../src/worker/observations.js';
import {AppError} from '../../src/shared/errors.js';

let db:Awaited<ReturnType<typeof nativePostgres>>;let tasks:TaskService;let commerce:CommerceService;
const contracts=new Contracts(),owner=newId(),root=join(PROJECT_ROOT,'runtime/tests','workflow-'+newId());
const actor:Actor={owner,identity:newId(),provider:'ALIPAY',appAlias:'synthetic-test'};
const skillHash='a'.repeat(64),execution=executionFixture();
const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'DISCOVERED',purpose:'名称表',row_kind:'一人一行',fields:[{
 field_id:'name',label:'姓名',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:'',text_format:{version:'P07-TEXT-FORMAT-1',pattern:'^[一-龥]{2,6}$',max_codepoints:6}}],identity_keys:[],rules:[],
 locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
beforeAll(async()=>{db=await nativePostgres();await contracts.initialize();const store=new LocalStore(root,PROJECT_ROOT);await store.initialize();
 const config=loadConfig({P07_ENV:'test',P07_TOKEN_SECRET:'test-only-secret-32-characters-long',P07_COMMERCE_ENABLED:'true',P07_ALIPAY_ENABLED:'true'},false);
 tasks=new TaskService(config,store,{enabled:true,skillReleaseId:'synthetic-test-only',skillHash,profileId:'synthetic-test-only',snapshot:async()=>execution});
 // Explicit synthetic verifier tests business gates, and is never installed by the application composition root.
 commerce=new CommerceService(config,tasks,new Map([['ALIPAY',{configured:true,appAlias:actor.appAlias} as never]]),async()=>true);
 await db.admin.query("INSERT INTO p07.accounts(id,status) VALUES($1,'ACTIVE')",[owner]);
});
afterAll(async()=>{await db?.close();await rm(root,{recursive:true,force:true});});
const tx=<T>(fn:Parameters<typeof db.app.withOwner<T>>[1])=>db.app.withOwner(owner,fn);
it('enforces the entire unpaid analysis → confirmation → quote → verified payment → queued batch sequence in real PostgreSQL',async()=>{
 const init=await tx(t=>tasks.session(t,actor,{client_request_id:newId(),skill_release_id:'synthetic-test-only'}));contracts.validate('Data54',init);
 // Explicit fixture: does not invoke or claim a real model/bootstrap. Only trusted-host persistence behavior is tested here.
 await expect(tx(t=>tasks.create(t,actor,{mode:'DISCOVER',client_request_id:newId(),agent_session_id:init.session_id})))
  .rejects.toMatchObject({code:'SESSION_NOT_READY'});
 await db.admin.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2 WHERE id=$1",[init.session_id,
  {bootstrap_completed:true,host_composition_verified:true,loaded_file_count:9,skill_manifest_sha256:skillHash,context_sha256:execution.skill_context_sha256}]);
 await tasks.store.prepareSession(init.session_id);
 const task=await tx(t=>tasks.create(t,actor,{mode:'DISCOVER',client_request_id:newId(),agent_session_id:init.session_id,optional_goal:'整理姓名'}));contracts.validate('Data03',task);
 await expect(tx(t=>tasks.standard(t,actor,task.task_id,{expected_task_version:task.version,fields_schema:{...schema,fields:[{...schema.fields[0]!,text_format:{version:'P07-TEXT-FORMAT-1',pattern:'^(a+)+$',max_codepoints:32}}]}}))).rejects.toMatchObject({code:'TEXT_FORMAT_UNSUPPORTED'});
 expect((await tx(t=>tasks.view(t,task.task_id))).version).toBe(task.version);
 const source=await tx(t=>tasks.addSource(t,actor,task.task_id,{role:'SOURCE',text:'张三\n李四',expected_task_version:task.version}));contracts.validate('Data06',source);
 await expect(tx(t=>tasks.addSource(t,actor,task.task_id,{role:'SOURCE',text:'王五',expected_task_version:task.version})))
  .rejects.toMatchObject({code:'VERSION_CONFLICT'});
 const consent=newId();await tx(async t=>{await insertRow(t,'consents',{id:consent,owner_id:owner,policy_id:'bfe873aa-192a-43f6-8c64-673d04372700',
  scope:'PROCESS_DATA',action:'GRANT',effective_at:new Date()});});
 const analyzed=await tx(t=>tasks.analyze(t,actor,task.task_id,{agent_session_id:init.session_id,source_set_version:source.source_set_version,goal_version:task.goal_version}));
 contracts.validate('Data09',analyzed);
 const planId=newId(),proposalId=newId();
 const sourceRow=await tx(async t=>(await tasks.sources(t,task.task_id))[0]!);
 const unit:SourceUnit={unit_id:newId(),source_id:sourceRow.id,ordinal:0,kind:'TEXT_SPAN',text:'张三\n李四',sha256:sha256('张三\n李四'),
  readability:'READABLE',confidence:null,limitations:[],locator:{version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:0,span:[0,5],bbox:null,path:null}};
 const planRef=`sessions/${init.session_id}/control/synthetic-plan.json`;
 await tasks.store.write(planRef,Buffer.from(JSON.stringify({protocol:'P07-SAVED-PLAN-1',analysis:{},units:[unit]})));
 await tx(async t=>{
  const current=(await t.query('SELECT current_source_set_id FROM p07.tasks WHERE id=$1',[task.task_id])).rows[0];
  const set=(await t.query('SELECT * FROM p07.source_sets WHERE id=$1',[current.current_source_set_id])).rows[0];
  await insertRow(t,'execution_plans',{id:planId,owner_id:owner,task_id:task.task_id,session_id:init.session_id,version:1,status:'DRAFT',
   plan_sha256:contentHash({schema,strategy:'整理姓名'}),source_set_sha256:set.content_sha256,skill_manifest_sha256:skillHash,
   source_set_id:set.id,goal_version:1,content_ref:planRef,estimated_records:2,measured_units:1,summary:{strategy_summary:'逐人整理姓名',preview_record_count:0,limitations:[]}});
  const proposal:Schema['Proposal']={proposal_id:proposalId,version:1,status:'FULL_DRAFT',source_set_version:set.version,goal_version:1,schema,
   suggestions:[],coverage:{confirmed_units:1,read_units:1,unreadable_units:0,excluded_units:0,scope_sha256:set.content_sha256,limitations:[]},
   preview_is_sample:true,preview_records:[],unmapped_important:[],change_preview:null};
  await insertRow(t,'schema_proposals',{id:proposalId,owner_id:owner,task_id:task.task_id,source_set_id:set.id,goal_version:1,version:1,status:'FULL_DRAFT',
   content:proposal,coverage:proposal.coverage,content_sha256:contentHash(proposal),plan_id:planId});
  await t.query('UPDATE p07.tasks SET current_plan_id=$2 WHERE id=$1',[task.task_id,planId]);
  await t.query("UPDATE p07.agent_sessions SET status='WAITING_CONFIRMATION' WHERE id=$1",[init.session_id]);
 });
 const adopted=await tx(t=>tasks.adopt(t,actor,task.task_id,{session_id:init.session_id,expected_proposal_version:1,
  expected_source_set_version:source.source_set_version,expected_goal_version:1}));contracts.validate('Data20',adopted);
 const adoptedSchema=await tx(t=>t.query('SELECT content FROM p07.schema_bindings WHERE id=$1',[adopted.binding_id]));expect(adoptedSchema.rows[0].content.fields[0].text_format).toEqual(schema.fields[0]!.text_format);
 const current=await tx(t=>tasks.view(t,task.task_id));
 const plan=(await db.admin.query<PlanRow>('SELECT * FROM p07.execution_plans WHERE id=$1',[planId])).rows[0]!;
 const confirmed=await tx(t=>tasks.confirm(t,actor,task.task_id,{session_id:init.session_id,plan_id:planId,plan_version:1,plan_hash:plan.plan_sha256,
  binding_id:adopted.binding_id,policy_consent_id:consent,expected_versions:{task_version:current.version,source_set_version:current.source_set_version,goal_version:1}}));
 contracts.validate('Data10',confirmed);
 const frozenContract=(await db.admin.query('SELECT runtime_snapshot,budget_snapshot FROM p07.processing_contracts WHERE id=$1',[confirmed.contract_id])).rows[0];
 expect(frozenContract.runtime_snapshot).toEqual(execution);expect(frozenContract.budget_snapshot.compute_seconds_max).toBe(900);
 await expect(tx(t=>t.query("UPDATE p07.processing_contracts SET runtime_snapshot='{}' WHERE id=$1",[confirmed.contract_id]))).rejects.toMatchObject({message:'CONTRACT_IMMUTABLE'});
 await expect(tx(t=>t.query("UPDATE p07.agent_sessions SET versions='{}' WHERE id=$1",[init.session_id]))).rejects.toMatchObject({message:'SESSION_RUNTIME_IMMUTABLE'});
 // Live config is deliberately changed after confirmation. Original snapshot is authoritative.
 tasks.config.P07_AGENT_BATCH_MS=1000;
 const environment:Schema['Environment']={provider:'ALIPAY',app_alias:actor.appAlias,os:'ANDROID',host_version:'test',base_sdk:'test',build_id:'test-only'};
 const quoteBody={session_id:init.session_id,contract_id:confirmed.contract_id,confirmed_plan_id:planId,plan_hash:plan.plan_sha256,origin_environment:environment};
 const unavailable=await tx(t=>commerce.quote(t,actor,task.task_id,quoteBody));expect(unavailable.access_mode).toBe('UNAVAILABLE');contracts.validate('Data11',unavailable);
 await db.admin.query(`INSERT INTO p07.capability_releases(id,provider,app_alias,os,sku_id,build_id,capability_version,flags,evidence_index,commercial_enabled,effective_at)
  VALUES($1,'ALIPAY',$2,'ANDROID','synthetic-sku','test-only','synthetic-release',$3,$4,true,now())`,[newId(),actor.appAlias,
   {file_input:true,template_input:true,preview:true,export:true,payment:true},{refs:['SYNTHETIC_TEST_NOT_RELEASE_EVIDENCE']}]);
 const quote=await tx(t=>commerce.quote(t,actor,task.task_id,quoteBody));expect(quote.access_mode).toBe('PAID');contracts.validate('Data11',quote);
 const order=await tx(t=>commerce.createOrder(t,actor,{quote_id:quote.quote_id!,contract_hash:confirmed.contract_hash}));contracts.validate('Data12',order);
 const runBody={session_id:init.session_id,contract_id:confirmed.contract_id,order_id:order.order_id,confirmed_plan_hash:plan.plan_sha256};
 await expect(tx(t=>commerce.createRun(t,actor,task.task_id,runBody))).rejects.toMatchObject({code:'PAYMENT_REQUIRED'});
 // The payment transport itself is not under test; a verified adapter fact is explicitly injected.
 await tx(async t=>{const row=(await t.query('SELECT * FROM p07.orders WHERE id=$1',[order.order_id])).rows[0];
  await commerce.applyPayment(t,actor,row,{provider:'ALIPAY',appAlias:actor.appAlias,merchantReference:merchantReference(order.order_id),providerReference:'fixture-payment',
   status:'CONFIRMED',amountMinor:order.amount.amount_minor,amountUnit:order.amount.amount_unit,factKey:'fixture-payment',paidAt:new Date().toISOString()});});
 const run=await tx(t=>commerce.createRun(t,actor,task.task_id,runBody));contracts.validate('Data16',run);expect(run.execution_status).toBe('QUEUED');expect(run.compute_limit_ms).toBe(900000);
 expect((await tx(t=>commerce.createRun(t,actor,task.task_id,runBody))).run_id).toBe(run.run_id);
 const status=(await db.admin.query<SessionRow>('SELECT * FROM p07.agent_sessions WHERE id=$1',[init.session_id])).rows[0]!;expect(status.status).toBe('BATCH_QUEUED');
 // Explicit synthetic Agent output; this tests real validation, publication and whole-environment cleanup only.
 const evidenceId=newId(),recordId=newId(),originalThread=newId();let stopped=0,modelCalls=0;
 const runtime:AgentRuntime={enabled:true,profileId:'synthetic-test-only',snapshot:async()=>execution,skill:{manifestHash:skillHash} as never,stop:async()=>{stopped++;},
  run:async input=>{modelCalls++;expect(input.executionSnapshot).toEqual(execution);expect(input.budgetMs).toBe(900000);
   await input.onProgress!('READING');
   const recorder=observedTools({definitions:[],call:async()=>({units:[unit]})},input.onToolObservation!,'synthetic-turn-key');
   await recorder.call('read_source',{source_id:unit.source_id});await recorder.settle();
   await tasks.store.write('sessions/'+input.sessionId+'/session/codex/sessions/2026/12/01/rollout-'+originalThread+'.jsonl',Buffer.from(JSON.stringify({type:'session_meta',payload:{id:originalThread}})+'\n'));
   await tasks.store.write('sessions/'+input.sessionId+'/work/clean.py',Buffer.from('print("synthetic")'));
   return {threadId:originalThread,units:[unit],receipt:status.preload_receipt!,isolationReceipt:{synthetic:true},
   usage:{input_tokens:1,cached_input_tokens:0,cache_write_input_tokens:0,output_tokens:1,reasoning_output_tokens:0},data:{
    protocol:'P07-CANDIDATE-1',schema_sha256:contentHash(schema),records:[{record_id:recordId,ordinal:0,disposition:'ACCEPTED',
     fields:[{field_id:'name',raw_text:'张三',typed_value:'张三',status:'EXTRACTED',evidence_ids:[evidenceId],unit:null,transform_chain:[]}],issue_ids:[],exclusion_reason:null}],
    issues:[],evidence:[{evidence_id:evidenceId,unit_id:unit.unit_id,excerpt:'张三',locator:unit.locator}],
    coverage:[{unit_id:unit.unit_id,disposition:'READ',reason:null}],limitations:[]}};}};
 const errors:unknown[]=[];
 const engine=new WorkerEngine(db.worker,tasks.config,contracts,tasks.store,runtime,commerce,error=>{errors.push(error);});
 const prepare=engine.publisher.prepare.bind(engine.publisher);let injected=false;
 engine.publisher.prepare=async(...args)=>{if(!injected){injected=true;throw new AppError('SYNTHETIC_IO_INTERRUPTION',503,'Synthetic controlled interruption after checkpoint.',{},true);}return prepare(...args);};
 await db.admin.query("UPDATE p07.jobs SET status='DONE' WHERE kind IN('BOOTSTRAP','ANALYZE') AND owner_id=$1",[owner]);
 const batch=await engine.claim('synthetic-worker');expect(batch?.kind).toBe('BATCH');
 await engine.process(batch!,new AbortController().signal);
 expect(modelCalls).toBe(1);expect(errors).toHaveLength(1);expect(errors[0]).toMatchObject({code:'SYNTHETIC_IO_INTERRUPTION'});
 expect((await db.admin.query('SELECT status FROM p07.jobs WHERE id=$1',[batch!.id])).rows[0].status).toBe('READY');
 const beforeRecovery=(await db.admin.query("SELECT e.kind,e.compute_ms FROM p07.run_budget_events e JOIN p07.stage_attempts a ON a.id=e.attempt_id WHERE e.run_id=$1 AND a.stage='AGENT_BATCH' ORDER BY e.kind",[run.run_id])).rows;
 expect(beforeRecovery.map(e=>e.kind)).toEqual(['CONSUME','RELEASE','RESERVE']);
 expect((await db.admin.query('SELECT count(*)::integer n FROM p07.agent_checkpoints WHERE session_id=$1',[init.session_id])).rows[0].n).toBe(1);
 await db.admin.query('UPDATE p07.jobs SET available_at=now() WHERE id=$1',[batch!.id]);
 const recoveredEngine=new WorkerEngine(db.worker,tasks.config,contracts,tasks.store,runtime,commerce,error=>{errors.push(error);});
 const recoveredJob=await recoveredEngine.claim('synthetic-recovery-worker');expect(recoveredJob!.id).toBe(batch!.id);expect(recoveredJob!.fence).toBeGreaterThan(batch!.fence);
 await recoveredEngine.process(recoveredJob!,new AbortController().signal);
 expect(errors).toHaveLength(1);expect(modelCalls).toBe(1);
 expect((await db.admin.query("SELECT e.kind,e.compute_ms FROM p07.run_budget_events e JOIN p07.stage_attempts a ON a.id=e.attempt_id WHERE e.run_id=$1 AND a.stage='AGENT_BATCH' ORDER BY e.kind",[run.run_id])).rows).toEqual(beforeRecovery);
 expect((await db.admin.query('SELECT count(*)::integer n FROM p07.agent_turns WHERE job_id=$1',[batch!.id])).rows[0].n).toBe(1);
 const hostStages=(await db.admin.query("SELECT a.attempt_no,a.status,count(e.id)::integer events FROM p07.stage_attempts a JOIN p07.run_budget_events e ON e.attempt_id=a.id WHERE a.run_id=$1 AND a.stage='HOST_FINALIZE' GROUP BY a.id ORDER BY a.attempt_no",[run.run_id])).rows;
 expect(hostStages).toEqual([{attempt_no:1,status:'FAILED',events:3},{attempt_no:2,status:'SUCCEEDED',events:3}]);
 const consumed=(await db.admin.query("SELECT coalesce(sum(CASE WHEN kind IN('RESERVE','CONSUME') THEN compute_ms ELSE -compute_ms END),0)::bigint n FROM p07.run_budget_events WHERE run_id=$1",[run.run_id])).rows[0].n;
 expect(consumed).toBeGreaterThan(0);expect(consumed).toBeLessThanOrEqual(900000);
 const delivered=await tx(async t=>(await t.query('SELECT * FROM p07.result_versions WHERE run_id=$1',[run.run_id])).rows[0]);
 const jobState=(await db.admin.query('SELECT status,last_error_code FROM p07.jobs WHERE id=$1',[batch!.id])).rows[0];
 expect(jobState).toMatchObject({status:'DONE'});expect(delivered).toBeDefined();
 const turn=(await db.admin.query('SELECT id FROM p07.agent_turns WHERE job_id=$1 ORDER BY ordinal DESC LIMIT 1',[batch!.id])).rows[0];
 const progress=await tx(async t=>(await t.query('SELECT sequence,kind,private_event_ref FROM p07.agent_events WHERE turn_id=$1 ORDER BY sequence',[turn.id])).rows);
 expect(progress.map(e=>e.sequence)).toEqual([0,1,2,3,4]);expect(progress.map(e=>e.kind)).toEqual(['TURN_STARTED','READING','TOOL_STARTED','TOOL_SUCCEEDED','TURN_COMPLETED']);
 expect(progress.every(e=>e.private_event_ref===null)).toBe(true);
 const invocation=await tx(async t=>(await t.query('SELECT status,arguments_sha256,result_sha256,usage,result_ref FROM p07.agent_tool_invocations WHERE turn_id=$1',[turn.id])).rows[0]);
 expect(invocation.status).toBe('SUCCEEDED');expect(invocation.arguments_sha256).toMatch(/^[a-f0-9]{64}$/);expect(invocation.result_sha256).toMatch(/^[a-f0-9]{64}$/);expect(invocation.result_ref).toBeNull();
 const audit=await tx(async t=>(await t.query('SELECT action,details FROM p07.audit_events WHERE resource_id=$1 ORDER BY created_at',[init.session_id])).rows);
 expect(audit.map(e=>e.action)).toEqual(['AGENT_TURN_STARTED','AGENT_TURN_COMPLETED']);
 expect(JSON.stringify({audit,invocation,progress})).not.toContain('张三');
 await expect(db.worker.withOwner(owner,t=>recordToolObservation(t,owner,turn.id,{protocol:'P07-TOOL-OBSERVATION-1',call_key:newId(),tool_name:'read_source',arguments_sha256:'a'.repeat(64),status:'RUNNING',result_sha256:null,argument_bytes:2,result_bytes:0,elapsed_ms:0}))).rejects.toMatchObject({code:'AGENT_TURN_REVOKED'});
 const artifactSet=await tx(async t=>(await t.query('SELECT * FROM p07.artifact_sets WHERE result_id=$1',[delivered.id])).rows[0]);
 expect(artifactSet.status).toBe('READY');
 const files=await tx(async t=>(await t.query('SELECT * FROM p07.artifacts WHERE artifact_set_id=$1',[artifactSet.id])).rows);
 expect(files).toHaveLength(9);
 const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await tasks.store.read(files.find(f=>f.name==='result.xlsx').object_key) as never);
 // The fixture plan predicts two rows but returns one: preserve it for review, never silently certify completeness.
 expect(workbook.getWorksheet('通过验收')!.getRow(2).getCell(1).value).toBeNull();
 expect(workbook.getWorksheet('待确认')!.getRow(2).getCell(1).value).toBe('张三');
  const publishedRow=workbook.getWorksheet('_states')!.getRow(2).getCell(1).value;
  const lineage=await tx(async t=>(await t.query('SELECT record_id,source_unit_id,relation_kind FROM p07.record_lineage WHERE record_id=$1',[publishedRow])).rows);
  expect(lineage).toEqual([{record_id:publishedRow,source_unit_id:unit.unit_id,relation_kind:'SOURCE_TO_RECORD'}]);
  const scopeUse=await tx(async t=>(await t.query('SELECT details FROM p07.coverage_entries WHERE run_id=$1',[run.run_id])).rows[0]);
  expect(scopeUse.details).toMatchObject({protocol:'P07-COVERAGE-USAGE-1',usage:'USED',semantic_completeness:'NOT_CERTIFIED',record_ids:[publishedRow]});
 const cleanup=await engine.claim('synthetic-worker');expect(cleanup?.kind).toBe('CLEANUP');
 await engine.process(cleanup!,new AbortController().signal);
 expect((await db.admin.query('SELECT count(*)::integer n FROM p07.agent_checkpoints WHERE session_id=$1',[init.session_id])).rows[0].n).toBe(0);
 const closed=await tx(t=>tasks.readSession(t,init.session_id));expect(closed).toMatchObject({status:'CLOSED',cleanup_status:'SUCCEEDED',result_files_preserved:true});
 await expect(tasks.store.read(planRef)).rejects.toThrow();
 expect(stopped).toBeGreaterThan(0);
 expect((await tx(t=>tasks.view(t,task.task_id))).goal).toBeNull();
 const sourceAfter=await tx(async t=>(await t.query('SELECT * FROM p07.source_files WHERE id=$1',[sourceRow.id])).rows[0]);
 expect(sourceAfter).toMatchObject({status:'DELETED',display_name:'原始资料已清理'});
 for(const file of files)expect((await tasks.store.inspect(file.object_key)).sha256).toBe(file.sha256);
 expect((await tx(async t=>(await t.query('SELECT count(*)::integer n FROM p07.field_values')).rows[0])).n).toBe(1);
 expect((await tx(async t=>(await t.query("SELECT count(*)::integer n FROM p07.outbox_events WHERE sent_at IS NOT NULL")).rows[0])).n).toBe(1);
 const results=new ResultService(tasks.config,tasks.store);
 const persistentStandard=files.find(f=>f.name==='standard.json')!,persistentResult=files.find(f=>f.name==='result.json')!;
 expect(JSON.parse((await tasks.store.read(persistentStandard.object_key)).toString()).fields[0].text_format).toEqual(schema.fields[0]!.text_format);
 expect(JSON.parse((await tasks.store.read(persistentResult.object_key)).toString()).schema.fields[0].text_format).toEqual(schema.fields[0]!.text_format);
 const formatLibrary=new LibraryService(contracts,tasks.store,tasks,commerce,results),saveConsent=newId();
 await tx(t=>insertRow(t,'consents',{id:saveConsent,owner_id:owner,policy_id:'bfe873aa-192a-43f6-8c64-673d04372700',scope:'SAVE_PRIVATE_TEMPLATE',action:'GRANT',effective_at:new Date()}));
 const saved=await tx(t=>formatLibrary.save(t,actor,{binding_id:adopted.binding_id,name:'合成格式规范',policy_consent_id:saveConsent}));expect(saved.schema.fields[0]!.text_format).toEqual(schema.fields[0]!.text_format);
 const changedSchema=structuredClone(saved.schema);changedSchema.fields[0]!.text_format={version:'P07-TEXT-FORMAT-1',pattern:'^[一-龥]{2,8}$',max_codepoints:8};
 const nextTemplate=await tx(t=>formatLibrary.update(t,actor,saved.template_id,{expected_template_version:saved.version,name:'合成格式规范新版',schema:changedSchema,policy_consent_id:saveConsent}));expect(nextTemplate.schema.fields[0]!.text_format).toEqual(changedSchema.fields[0]!.text_format);
 const firstTemplate=await tx(t=>t.query('SELECT content FROM p07.private_template_versions WHERE template_id=$1 AND version=1',[saved.template_id]));expect(firstTemplate.rows[0].content.fields[0].text_format).toEqual(schema.fields[0]!.text_format);
 const page=await tx(t=>results.records(t,actor,run.run_id,{result_version:1}));contracts.validate('Data21',page);expect(page.records[0]!.fields[0]!.typed_value).toBe('张三');
 const all=await tx(t=>results.artifacts(t,run.run_id));contracts.validate('Data28',all);
 const excel=all.artifacts.find(f=>f.name==='result.xlsx')!;const link=await tx(t=>results.downloadLink(t,actor,excel.artifact_id));contracts.validate('Data29',link);
 const url=new URL(link.signed_url),grant=url.pathname.split('/').at(-1)!,token=url.searchParams.get('token')!;
 expect(results.downloadOwner(grant,token)).toBe(owner);expect((await tx(t=>results.download(t,grant,token))).sha256).toBe(excel.sha256);
 const publishedEvidence=(await tx(async t=>(await t.query('SELECT id FROM p07.evidence WHERE run_id=$1',[run.run_id])).rows[0])).id;
 const preserved=await tx(t=>results.evidence(t,publishedEvidence));contracts.validate('Data23',preserved);expect(preserved).toMatchObject({excerpt:'张三',authorized_page_url:null});
 // Rework has a second real preload gate before new user decisions. Model execution remains an explicit fixture.
 const decisions=new DecisionService(tasks,results,commerce),input:Schema['Request24']={expected_result_version:1,decisions:[{issue_id:newId(),record_id:page.records[0]!.record_id,field_id:'name',action:'USER_VALUE',user_value:'确认姓名'}],scope:{target_record_ids:[page.records[0]!.record_id]}};
 await expect(tx(t=>decisions.preview(t,actor,run.run_id,input))).rejects.toMatchObject({code:'REWORK_SESSION_REQUIRED'});
 const prepared=await tx(t=>decisions.prepare(t,actor,run.run_id,{client_request_id:newId(),skill_release_id:'synthetic-test-only'}));
 expect((await tx(t=>decisions.prepare(t,actor,run.run_id,{client_request_id:newId(),skill_release_id:'synthetic-test-only'}))).session_id).toBe(prepared.session_id);
 await expect(tx(t=>decisions.preview(t,actor,run.run_id,input))).rejects.toMatchObject({code:'REWORK_SESSION_REQUIRED'});
 const fixtureReady=async(sessionId:string)=>{await tasks.store.prepareSession(sessionId);await db.admin.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2 WHERE id=$1",[sessionId,status.preload_receipt]);};
 await fixtureReady(prepared.session_id);
 await expect(tx(t=>tasks.create(t,actor,{mode:'PROVIDED',client_request_id:newId(),agent_session_id:prepared.session_id}))).rejects.toMatchObject({code:'DECISIONS_NOT_CONFIRMED'});
 // Add an explicit synthetic issue for the decision-path fixture, without claiming new model validation.
 await tx(t=>insertRow(t,'issues',{id:input.decisions[0]!.issue_id,owner_id:owner,result_id:delivered.id,record_id:page.records[0]!.record_id,field_id:'name',code:'SYNTHETIC_REVIEW',severity:'WARNING',status:'OPEN',allowed_decisions:JSON.stringify(['USER_VALUE','KEEP_UNRESOLVED']),details:{message:'Synthetic decision fixture',evidence_ids:[]}}));
 const preview=await tx(t=>decisions.preview(t,actor,run.run_id,input)),submitted=await tx(t=>decisions.submit(t,actor,run.run_id,{preview_id:preview.preview_id,preview_hash:preview.preview_hash,expected_result_version:1}));
 expect(submitted.new_session_id).toBe(prepared.session_id);
 expect((await tx(t=>decisions.submit(t,actor,run.run_id,{preview_id:preview.preview_id,preview_hash:preview.preview_hash,expected_result_version:1}))).revision_intent_id).toBe(submitted.revision_intent_id);
 const rework=await tx(t=>tasks.create(t,actor,{mode:'PROVIDED',client_request_id:newId(),agent_session_id:prepared.session_id}));expect(rework.sources).toHaveLength(2);
 const closeFixture=async(sessionId:string)=>{const s=await tx(t=>tasks.readSession(t,sessionId));await tx(t=>tasks.closeSession(t,actor,sessionId,{expected_version:s.version,reason:'Fixture cleanup'}));
  await db.admin.query("UPDATE p07.jobs SET status='DONE' WHERE payload->>'session_id'=$1 AND kind<>'CLEANUP'",[sessionId]);const job=await engine.claim('synthetic-worker');expect(job?.kind).toBe('CLEANUP');await engine.process(job!,new AbortController().signal);};
 await closeFixture(prepared.session_id);
 const purgedPreview=await tx(async t=>(await t.query('SELECT decisions FROM p07.decision_previews WHERE id=$1',[preview.preview_id])).rows[0]);expect(purgedPreview.decisions).toEqual([]);
 // A reviewed platform correction uses the original confirmed payment, a new session and a shared cumulative budget.
 const corrections=new CorrectionService(tasks,results,commerce),correctionSession=await tx(t=>corrections.prepare(t,actor,run.run_id,{client_request_id:newId(),skill_release_id:'synthetic-test-only'}));await fixtureReady(correctionSession.session_id);
 const correctionTask=await tx(t=>tasks.create(t,actor,{mode:'PROVIDED',client_request_id:newId(),agent_session_id:correctionSession.session_id}));
 const originalAgain=await tx(t=>tasks.addSource(t,actor,correctionTask.task_id,{role:'SOURCE',text:'张三\n李四',expected_task_version:correctionTask.version}));
 await expect(tx(t=>tasks.addSource(t,actor,correctionTask.task_id,{role:'SOURCE',source_id:originalAgain.received_source.source_id,expected_task_version:originalAgain.task_version,
  duplicate_relation:{protocol:'P07-SOURCE-EVENT-1',kind:'INDEPENDENT_EVENT',original_source_id:originalAgain.received_source.source_id,expected_sha256:originalAgain.received_source.sha256,confirm:true}}))).rejects.toMatchObject({code:'CORRECTION_REQUIRES_ORIGINALS'});
 await tx(t=>tasks.analyze(t,actor,correctionTask.task_id,{agent_session_id:correctionSession.session_id,source_set_version:originalAgain.source_set_version,goal_version:1}));
 const correctionPlan=newId(),correctionProposal=newId();
 await tx(async t=>{const current=(await t.query('SELECT * FROM p07.tasks WHERE id=$1',[correctionTask.task_id])).rows[0],set=(await t.query('SELECT * FROM p07.source_sets WHERE id=$1',[current.current_source_set_id])).rows[0];
  await insertRow(t,'execution_plans',{id:correctionPlan,owner_id:owner,task_id:correctionTask.task_id,session_id:correctionSession.session_id,version:1,status:'DRAFT',
   plan_sha256:contentHash({schema,correction:true}),source_set_sha256:set.content_sha256,skill_manifest_sha256:skillHash,source_set_id:set.id,goal_version:1,estimated_records:1,measured_units:3,summary:{strategy_summary:'Synthetic correction fixture',preview_record_count:0,limitations:[]}});
  const content={proposal_id:correctionProposal,version:1,status:'FULL_DRAFT',source_set_version:set.version,goal_version:1,schema,suggestions:[],coverage:{confirmed_units:3,read_units:3,unreadable_units:0,excluded_units:0,scope_sha256:set.content_sha256,limitations:[]},preview_is_sample:true,preview_records:[],unmapped_important:[],change_preview:null};
  await insertRow(t,'schema_proposals',{id:correctionProposal,owner_id:owner,task_id:correctionTask.task_id,source_set_id:set.id,goal_version:1,version:1,status:'FULL_DRAFT',content,coverage:content.coverage,content_sha256:contentHash(content),plan_id:correctionPlan});
  await t.query('UPDATE p07.tasks SET current_plan_id=$2 WHERE id=$1',[correctionTask.task_id,correctionPlan]);await t.query("UPDATE p07.agent_sessions SET status='WAITING_CONFIRMATION' WHERE id=$1",[correctionSession.session_id]);});
 const correctionAdopt=await tx(t=>tasks.adopt(t,actor,correctionTask.task_id,{session_id:correctionSession.session_id,expected_proposal_version:1,expected_source_set_version:originalAgain.source_set_version,expected_goal_version:1}));
 const correctionCurrent=await tx(t=>tasks.view(t,correctionTask.task_id)),correctionHash=contentHash({schema,correction:true});
 const correctionContract=await tx(t=>tasks.confirm(t,actor,correctionTask.task_id,{session_id:correctionSession.session_id,plan_id:correctionPlan,plan_version:1,plan_hash:correctionHash,binding_id:correctionAdopt.binding_id,policy_consent_id:consent,expected_versions:{task_version:correctionCurrent.version,source_set_version:originalAgain.source_set_version,goal_version:1}}));
 const correctionQuote=await tx(t=>commerce.quote(t,actor,correctionTask.task_id,{session_id:correctionSession.session_id,contract_id:correctionContract.contract_id,confirmed_plan_id:correctionPlan,plan_hash:correctionHash,origin_environment:environment}));
 await expect(tx(t=>commerce.createOrder(t,actor,{quote_id:correctionQuote.quote_id!,contract_hash:correctionContract.contract_hash}))).rejects.toMatchObject({code:'ORIGINAL_PAID_CORRECTION_REQUIRED'});
 const library=new LibraryService(contracts,tasks.store,tasks,commerce,results),ticket=await tx(t=>library.ticket(t,actor,{task_id:correctionTask.task_id,expected_task_version:correctionCurrent.version,category:'平台纠错',note:'Synthetic review fixture',content_access_opt_in:true}));
 const authorization=await tx(t=>corrections.approve(t,{owner_id:owner,ticket_id:ticket.ticket_id,parent_run_id:run.run_id,contract_id:correctionContract.contract_id,plan_hash:correctionHash,reason_code:'EXTRACTION_ERROR',review_receipt_ref:'TEST_ONLY_REVIEW_RECEIPT'},'a'.repeat(64)));
 const correctionBody={session_id:correctionSession.session_id,contract_id:correctionContract.contract_id,plan_hash:correctionHash,quote_id:correctionQuote.quote_id!};
 const child=await tx(t=>corrections.start(t,actor,authorization.authorization_id,correctionBody));expect(child.parent_run_id).toBe(run.run_id);expect(child.execution_status).toBe('QUEUED');
 expect((await tx(t=>corrections.start(t,actor,authorization.authorization_id,correctionBody))).run_id).toBe(child.run_id);
 const correctedGrant=await tx(async t=>(await t.query('SELECT * FROM p07.entitlement_grants WHERE contract_id=$1',[correctionContract.contract_id])).rows[0]);expect(correctedGrant).toMatchObject({kind:'PAID',order_id:order.order_id,revision_consumed:0,revision_reserved:0});
 expect((await tx(async t=>(await t.query('SELECT count(*)::integer n FROM p07.orders')).rows[0])).n).toBe(1);
 expect((await tx(async t=>(await t.query('SELECT budget_contract_id FROM p07.processing_contracts WHERE id=$1',[correctionContract.contract_id])).rows[0])).budget_contract_id).toBe(confirmed.contract_id);
 await closeFixture(correctionSession.session_id);
 // Owner-confirmed deletion is distinct from normal environment cleanup; it revokes links before deleting preserved content.
 const privacy=new PrivacyService(tasks.config),deletion=await tx(t=>privacy.request(t,actor,{resource_scope:{kind:'TASK_CONTENT',resource_ids:[task.task_id]},confirmation:true}));
 contracts.validate('Data37',deletion);expect(deletion.status).toBe('ACCESS_REVOKED');
 await expect(tx(t=>results.download(t,grant,token))).rejects.toThrow();
 const deletionJob=await engine.claim('synthetic-worker');expect(deletionJob?.kind).toBe('DELETION');await engine.process(deletionJob!,new AbortController().signal);
 const deleted=await tx(t=>privacy.read(t,deletion.deletion_request_id));expect(deleted.status).toBe('COMPLETED');
 for(const file of files)await expect(tasks.store.read(file.object_key)).rejects.toThrow();
 expect((await tx(async t=>(await t.query('SELECT count(*)::integer n FROM p07.field_values')).rows[0])).n).toBe(0);
  expect((await tx(async t=>(await t.query('SELECT count(*)::integer n FROM p07.record_lineage')).rows[0])).n).toBe(0);
  const purgedCoverage=await tx(async t=>(await t.query('SELECT reason,details FROM p07.coverage_entries WHERE run_id=$1',[run.run_id])).rows[0]);
  expect(purgedCoverage).toEqual({reason:null,details:{}});
});

it('verifies completed bootstrap/analysis/adjustment checkpoints before resuming the exact original thread',async()=>{
 const init=await tx(t=>tasks.session(t,actor,{client_request_id:newId(),skill_release_id:'synthetic-test-only'}));
 const thread=newId(),calls:string[]=[],errors:unknown[]=[];const eventUnits:SourceUnit[]=[];
 const receipt={bootstrap_completed:true as const,host_composition_verified:true as const,loaded_file_count:9,skill_manifest_sha256:skillHash,context_sha256:execution.skill_context_sha256};
 const runtime:AgentRuntime={enabled:true,profileId:'synthetic-test-only',skill:{manifestHash:skillHash} as never,snapshot:async()=>execution,stop:async()=>{},run:async input=>{
  expect(input.threadId).toBe(calls.length?thread:null);if(input.threadId)await expect(input.onThread!(newId())).rejects.toMatchObject({code:'CHECKPOINT_THREAD_MISMATCH'});calls.push(input.phase);
  await tasks.store.prepareSession(input.sessionId);await input.onThread!(thread);
  await tasks.store.write('sessions/'+input.sessionId+'/session/codex/sessions/2026/12/01/rollout-'+thread+'.jsonl',Buffer.from(JSON.stringify({type:'session_meta',payload:{id:thread}})+'\n'));
  await tasks.store.write('sessions/'+input.sessionId+'/work/step-'+calls.length+'.txt',Buffer.from(input.phase));
  if(input.phase!=='BOOTSTRAP'){
   expect(input.sources).toHaveLength(2);
   expect(input.control.independent_events).toMatchObject({sources:[{source_id:input.sources[0]!.id,duplicate_relation:null},
    {source_id:input.sources[1]!.id,duplicate_relation:{original_source_id:input.sources[0]!.id,kind:'INDEPENDENT_EVENT'}}]});
   if(!eventUnits.length)for(const source of input.sources)eventUnits.push({unit_id:newId(),source_id:source.id,ordinal:0,kind:'TEXT_SPAN',text:'合成姓名',sha256:sha256('合成姓名'),readability:'READABLE',confidence:null,limitations:[],locator:{version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:0,span:[0,4],bbox:null,path:null}});
  }
  return {threadId:thread,units:eventUnits,receipt,isolationReceipt:{synthetic:true},usage:{input_tokens:1,cached_input_tokens:0,cache_write_input_tokens:0,output_tokens:1,reasoning_output_tokens:0},
   data:input.phase==='BOOTSTRAP'?{protocol:'P07-BOOTSTRAP-1',ready:true}:{protocol:'P07-ANALYSIS-1',schema,suggestions:[],preview_records:[],evidence:[],unmapped_important:[],strategy_summary:'Explicit synthetic full-scope analysis.',estimated_records:2,limitations:[],coverage:eventUnits.map(u=>({unit_id:u.unit_id,disposition:'READ',reason:null}))}};
 }};
 const engine=new WorkerEngine(db.worker,tasks.config,contracts,tasks.store,runtime,commerce,e=>{errors.push(e);});
 const bootstrap=await engine.claim('checkpoint-bootstrap');expect(bootstrap?.kind).toBe('BOOTSTRAP');await engine.process(bootstrap!,new AbortController().signal);expect(errors).toEqual([]);
 expect((await tx(t=>tasks.readSession(t,init.session_id))).status).toBe('READY_FOR_INPUT');
 const task=await tx(t=>tasks.create(t,actor,{mode:'DISCOVER',agent_session_id:init.session_id,client_request_id:newId()}));
 await tx(t=>insertRow(t,'consents',{id:newId(),owner_id:owner,policy_id:'bfe873aa-192a-43f6-8c64-673d04372700',scope:'PROCESS_DATA',action:'GRANT',effective_at:new Date()}));
 const source=await tx(t=>tasks.addSource(t,actor,task.task_id,{role:'SOURCE',text:'合成姓名',expected_task_version:task.version}));
 const separate=await tx(t=>tasks.addSource(t,actor,task.task_id,{role:'SOURCE',source_id:source.received_source.source_id,expected_task_version:source.task_version,
  duplicate_relation:{protocol:'P07-SOURCE-EVENT-1',kind:'INDEPENDENT_EVENT',original_source_id:source.received_source.source_id,expected_sha256:source.received_source.sha256,confirm:true}}));
 await expect(tx(t=>tasks.analyze(t,actor,task.task_id,{agent_session_id:init.session_id,source_set_version:source.source_set_version,goal_version:task.goal_version}))).rejects.toMatchObject({code:'VERSION_CONFLICT'});
 await tx(t=>tasks.analyze(t,actor,task.task_id,{agent_session_id:init.session_id,source_set_version:separate.source_set_version,goal_version:task.goal_version}));
 const analyze=await engine.claim('checkpoint-analysis');expect(analyze?.kind).toBe('ANALYZE');await engine.process(analyze!,new AbortController().signal);expect(errors).toEqual([]);
 const proposal=await tx(t=>tasks.proposal(t,task.task_id));
 expect(proposal.coverage).toMatchObject({confirmed_units:2,read_units:2});
 await tx(t=>tasks.revise(t,actor,task.task_id,{expected_proposal_version:proposal.version,instruction:'保留字段，复核全部资料。'}));
 const adjust=await engine.claim('checkpoint-adjust');expect(adjust?.kind).toBe('ADJUST');await engine.process(adjust!,new AbortController().signal);expect(errors).toEqual([]);
 expect(calls).toEqual(['BOOTSTRAP','ANALYZE','ADJUST']);
 expect((await db.admin.query('SELECT count(*)::integer n FROM p07.agent_checkpoints WHERE session_id=$1',[init.session_id])).rows[0].n).toBe(3);
 const session=await tx(t=>tasks.readSession(t,init.session_id));await tx(t=>tasks.closeSession(t,actor,init.session_id,{expected_version:session.version,reason:'Synthetic checkpoint lifecycle cleanup'}));
 const cleanup=await engine.claim('checkpoint-cleanup');expect(cleanup?.kind).toBe('CLEANUP');await engine.process(cleanup!,new AbortController().signal);
 const purged=(await db.admin.query('SELECT id,status,duplicate_of,measurement FROM p07.source_files WHERE session_id=$1',[init.session_id])).rows;
 expect(purged).toHaveLength(2);expect(purged.every(row=>row.status==='DELETED'&&Object.keys(row.measurement).length===0)).toBe(true);
 expect(purged.find(row=>row.id===separate.received_source.source_id).duplicate_of).toBe(source.received_source.source_id);
 expect((await db.admin.query('SELECT count(*)::integer n FROM p07.agent_checkpoints WHERE session_id=$1',[init.session_id])).rows[0].n).toBe(0);
});

it('blocks incomplete-thread replay even if diagnostic reporting throws, then reliably cleans that session',async()=>{
 const init=await tx(t=>tasks.session(t,actor,{client_request_id:newId(),skill_release_id:'synthetic-test-only'}));
 await tasks.store.prepareSession(init.session_id);const thread=newId();let calls=0,reports=0;
 await db.admin.query('UPDATE p07.agent_sessions SET codex_thread_id=$2 WHERE id=$1',[init.session_id,thread]);
 const runtime:AgentRuntime={enabled:true,profileId:'synthetic-test-only',skill:{manifestHash:skillHash} as never,snapshot:async()=>execution,stop:async()=>{},run:async()=>{calls++;throw new Error('must not execute');}};
 const engine=new WorkerEngine(db.worker,tasks.config,contracts,tasks.store,runtime,commerce,()=>{reports++;throw new Error('synthetic logger unavailable');});
 const job=await engine.claim('checkpoint-missing');expect(job?.kind).toBe('BOOTSTRAP');await engine.process(job!,new AbortController().signal);
 expect(calls).toBe(0);expect(reports).toBe(1);
 expect((await db.admin.query('SELECT status,last_error_code FROM p07.jobs WHERE id=$1',[job!.id])).rows[0]).toEqual({status:'DEAD',last_error_code:'CHECKPOINT_UNAVAILABLE'});
 const cleanup=await engine.claim('checkpoint-missing-cleanup');expect(cleanup?.kind).toBe('CLEANUP');await engine.process(cleanup!,new AbortController().signal);
 expect((await tx(t=>tasks.readSession(t,init.session_id))).status).toBe('CLOSED');
});

it('keeps Host recovery budget idempotent, rejects exhaustion and conservatively settles a fenced lost stage',async()=>{
 const run=(await db.admin.query('SELECT id,contract_id FROM p07.runs WHERE owner_id=$1 AND parent_run_id IS NULL LIMIT 1',[owner])).rows[0];
 const id=newId(),lease='synthetic-host-budget',job={id,owner_id:owner,run_id:run.id,operation_id:null,kind:'BATCH',payload:{},fence:1,lease_owner:lease,attempts:11};
 await db.admin.query("INSERT INTO p07.jobs(id,owner_id,run_id,kind,status,dedupe_key,fence,lease_owner,lease_until,attempts) VALUES($1,$2,$3,'BATCH','LEASED',$5,1,$4,now()+interval '60 seconds',11)",[id,owner,run.id,lease,'synthetic-budget:'+id]);
 const rollback=new Error('SYNTHETIC_ROLLBACK');
 await expect(db.worker.withOwner(owner,async t=>{
  const budget=await reserveHostBudget(t,job,run.contract_id,run.id,performance.now()-900001);
  await expect(settleHostBudget(t,job,budget,true)).rejects.toMatchObject({code:'COMPUTE_BUDGET_EXCEEDED'});
  await settleHostBudget(t,job,budget,false);await settleHostBudget(t,job,budget,false);
  const rows=(await t.query('SELECT kind,compute_ms FROM p07.run_budget_events WHERE attempt_id=$1 ORDER BY kind',[budget.id])).rows;
  expect(rows).toEqual([{kind:'CONSUME',compute_ms:budget.limit},{kind:'RELEASE',compute_ms:budget.limit},{kind:'RESERVE',compute_ms:budget.limit}]);throw rollback;
 })).rejects.toBe(rollback);
 await expect(db.worker.withOwner(owner,async t=>{
  const budget=await reserveHostBudget(t,job,run.contract_id,run.id,performance.now()-10);
  await t.query('UPDATE p07.jobs SET fence=2 WHERE id=$1',[id]);const next={...job,fence:2};
  await settleLostHostBudgets(t,next,budget.contract,run.id);await settleLostHostBudgets(t,next,budget.contract,run.id);
  const stage=(await t.query('SELECT status FROM p07.stage_attempts WHERE id=$1',[budget.id])).rows[0];expect(stage.status).toBe('LOST');
  const events=(await t.query('SELECT kind,compute_ms,estimated FROM p07.run_budget_events WHERE attempt_id=$1 ORDER BY kind',[budget.id])).rows;
  expect(events).toHaveLength(3);expect(events[0]).toMatchObject({kind:'CONSUME',estimated:true});expect(events[0]!.compute_ms).toBeGreaterThanOrEqual(0);expect(events[0]!.compute_ms).toBeLessThanOrEqual(budget.limit);throw rollback;
 })).rejects.toBe(rollback);
 await expect(db.worker.withOwner(owner,async t=>{
  const budget=await reserveHostBudget(t,job,run.contract_id,run.id,performance.now());
  await expect(reserveHostBudget(t,{...job,attempts:12},run.contract_id,run.id,performance.now())).rejects.toMatchObject({code:'COMPUTE_BUDGET_EXCEEDED'});
  await expect(reserveHostBudget(t,{...job,run_id:newId()},run.contract_id,run.id,performance.now())).rejects.toMatchObject({code:'CHECKPOINT_BUDGET_MISMATCH'});
  await expect(settleLostHostBudgets(t,job,budget.contract,run.id)).rejects.toMatchObject({code:'CHECKPOINT_BUDGET_MISMATCH'});throw rollback;
 })).rejects.toBe(rollback);
 await db.admin.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE id=$1",[id]);
});
