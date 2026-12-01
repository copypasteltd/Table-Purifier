import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {join} from 'node:path';
import {rm,mkdir,writeFile} from 'node:fs/promises';
import {releaseEvidence,type EvidenceRelease} from '../../src/domain/release-evidence.js';
import {nativePostgres} from '../helpers/native-postgres.js';
import {executionFixture} from '../helpers/execution-fixture.js';
import {newId,contentHash,sha256} from '../../src/shared/crypto.js';
import {PROJECT_ROOT,loadConfig} from '../../src/shared/config.js';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {LocalStore} from '../../src/storage/local-store.js';
import {TaskService} from '../../src/domain/task-service.js';
import {CommerceService} from '../../src/domain/commerce-service.js';
import {PaymentService} from '../../src/platforms/payments.js';
import {encryptSubject} from '../../src/platforms/auth.js';
import {merchantReference} from '../../src/platforms/http.js';
import {insertRow} from '../../src/db/database.js';
import {get,type Actor,type QuoteRow,type OrderRow} from '../../src/domain/models.js';
import type {PaymentFact,PlatformAdapter} from '../../src/platforms/types.js';
const root=join(PROJECT_ROOT,'runtime/tests/trade-admission-'+newId()),execution=executionFixture(),contracts=new Contracts();
let db:Awaited<ReturnType<typeof nativePostgres>>;
beforeAll(async()=>{db=await nativePostgres();await contracts.initialize();});afterAll(async()=>{await db?.close();await rm(root,{recursive:true,force:true});});
async function fixture(provider:'ALIPAY'|'DOUYIN'='ALIPAY',os:'ANDROID'|'IOS'='ANDROID',files=false){
 const owner=newId(),actor:Actor={owner,identity:newId(),provider,appAlias:'synthetic-trade-'+newId()};await db.admin.query("INSERT INTO p07.accounts(id,status) VALUES($1,'ACTIVE')",[owner]);
 const config=loadConfig({P07_ENV:'test',P07_TOKEN_SECRET:'synthetic-trade-secret-at-least-32-chars',P07_COMMERCE_ENABLED:'true',P07_ALIPAY_ENABLED:'true'},false),store=new LocalStore(join(root,owner),PROJECT_ROOT);await store.initialize();
 const tasks=new TaskService(config,store,{enabled:true,skillReleaseId:'synthetic',skillHash:execution.skill_manifest_sha256,profileId:execution.profile_id,snapshot:async()=>execution});
 let proven=true,createCount=0,refreshCount=0,queryCount=0,queryStatus:PaymentFact['status']='PENDING',afterCreate:(()=>Promise<void>)|null=null,afterQuery:(()=>Promise<void>)|null=null;
 const adapter:PlatformAdapter={provider,appAlias:actor.appAlias,configured:true,exchangeCode:async()=>({subject:'synthetic'}),
  createPayment:async(order,buyer)=>{expect(buyer).toBe('SYNTHETIC_BUYER');createCount++;await afterCreate?.();return {providerReference:'ref-'+order.id,payload:{fixture:'SYNTHETIC_CHECKOUT',order:order.id}};},
  refreshCheckout:(order,payload)=>{refreshCount++;return {...payload,order:order.id};},
  queryPayment:async id=>{queryCount++;const order=(await db.admin.query<OrderRow>('SELECT * FROM p07.orders WHERE id=$1',[id])).rows[0]!;const status=queryStatus;await afterQuery?.();return {provider,appAlias:actor.appAlias,merchantReference:merchantReference(id),providerReference:'ref-'+id,status,amountMinor:order.amount_minor,amountUnit:order.amount_unit,factKey:'query-'+id,paidAt:status==='CONFIRMED'?new Date().toISOString():null};},
  refund:async()=>{throw new Error('No money transferred by fixture');},queryRefund:async()=>{throw new Error('No live refund');},verifyEvent:async()=>{throw new Error('No live callbacks');}};
 const evidenceRoot=join(root,owner,'evidence-project'),fileVerifier=releaseEvidence(evidenceRoot);
 const commerce=new CommerceService(config,tasks,new Map([[provider,adapter]]),async(release,env)=>proven&&(!files||await fileVerifier(release,env))),payments=new PaymentService(config,db.app,commerce,new Map([[provider,adapter]]));
 const tx=<T>(fn:Parameters<typeof db.app.withOwner<T>>[1])=>db.app.withOwner(owner,fn);
 const subjectHash=sha256('SYNTHETIC_BUYER');await db.admin.query('INSERT INTO p07.platform_identities(id,owner_id,provider,app_alias,subject_cipher_ref,subject_hash,verified_at) VALUES($1,$2,$3,$4,$5,$6,now())',[actor.identity,owner,provider,actor.appAlias,encryptSubject(config.P07_IDENTITY_SECRET,'SYNTHETIC_BUYER',provider+'|'+actor.appAlias+'|'+subjectHash),subjectHash]);
 const session=await tx(t=>tasks.session(t,actor,{client_request_id:newId(),skill_release_id:'synthetic'}));await store.prepareSession(session.session_id);
 await db.admin.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2 WHERE id=$1",[session.session_id,{bootstrap_completed:true,host_composition_verified:true,loaded_file_count:9,skill_manifest_sha256:execution.skill_manifest_sha256,context_sha256:execution.skill_context_sha256}]);
 const task=await tx(t=>tasks.create(t,actor,{client_request_id:newId(),agent_session_id:session.session_id,mode:'DISCOVER'}));const source=await tx(t=>tasks.addSource(t,actor,task.task_id,{role:'SOURCE',text:'合成姓名',expected_task_version:task.version}));
 const consent=newId();await tx(t=>insertRow(t,'consents',{id:consent,owner_id:owner,policy_id:'bfe873aa-192a-43f6-8c64-673d04372700',scope:'PROCESS_DATA',action:'GRANT',effective_at:new Date()}));
 await tx(t=>tasks.analyze(t,actor,task.task_id,{agent_session_id:session.session_id,source_set_version:source.source_set_version,goal_version:1}));
 const planId=newId(),proposalId=newId(),planHash=contentHash({test:'trade-admission',owner}),schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'DISCOVERED',purpose:'合成交易门禁',row_kind:'一人一行',fields:[{field_id:'name',label:'姓名',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:''}],identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 await tx(async t=>{const current=(await t.query('SELECT * FROM p07.tasks WHERE id=$1',[task.task_id])).rows[0],set=(await t.query('SELECT * FROM p07.source_sets WHERE id=$1',[current.current_source_set_id])).rows[0];
  await insertRow(t,'execution_plans',{id:planId,owner_id:owner,task_id:task.task_id,session_id:session.session_id,version:1,status:'DRAFT',plan_sha256:planHash,source_set_sha256:set.content_sha256,skill_manifest_sha256:execution.skill_manifest_sha256,source_set_id:set.id,goal_version:1,estimated_records:1,measured_units:1,summary:{strategy_summary:'Synthetic admission fixture',preview_record_count:0,limitations:[]}});
  const proposal:Schema['Proposal']={proposal_id:proposalId,version:1,status:'FULL_DRAFT',source_set_version:set.version,goal_version:1,schema,suggestions:[],coverage:{confirmed_units:1,read_units:1,unreadable_units:0,excluded_units:0,scope_sha256:set.content_sha256,limitations:[]},preview_is_sample:true,preview_records:[],unmapped_important:[],change_preview:null};
  await insertRow(t,'schema_proposals',{id:proposalId,owner_id:owner,task_id:task.task_id,source_set_id:set.id,goal_version:1,version:1,status:'FULL_DRAFT',content:proposal,coverage:proposal.coverage,content_sha256:contentHash(proposal),plan_id:planId});
  await t.query('UPDATE p07.tasks SET current_plan_id=$2 WHERE id=$1',[task.task_id,planId]);await t.query("UPDATE p07.agent_sessions SET status='WAITING_CONFIRMATION' WHERE id=$1",[session.session_id]);});
 const adopted=await tx(t=>tasks.adopt(t,actor,task.task_id,{session_id:session.session_id,expected_proposal_version:1,expected_source_set_version:source.source_set_version,expected_goal_version:1})),current=await tx(t=>tasks.view(t,task.task_id));
 const contract=await tx(t=>tasks.confirm(t,actor,task.task_id,{session_id:session.session_id,plan_id:planId,plan_version:1,plan_hash:planHash,binding_id:adopted.binding_id,policy_consent_id:consent,expected_versions:{task_version:current.version,source_set_version:source.source_set_version,goal_version:1}}));
 const release=newId(),environment:Schema['Environment']={provider,app_alias:actor.appAlias,os,host_version:'synthetic-host',base_sdk:'synthetic-sdk',build_id:'synthetic-build'},unit=provider==='DOUYIN'&&os==='IOS'?'DOUYIN_DIAMOND':'CNY_FEN',price=unit==='DOUYIN_DIAMOND'?{id:'synthetic-diamond',baseMinor:10,unitMinor:2,maxMinor:100}:null;
 await db.admin.query('INSERT INTO p07.capability_releases(id,provider,app_alias,os,sku_id,build_id,capability_version,flags,evidence_index,commercial_enabled,effective_at,settlement_unit,price_policy) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,true,now(),$10,$11)',[release,provider,actor.appAlias,os,'synthetic-sku',environment.build_id,'synthetic-version',{file_input:true,template_input:true,preview:true,export:true,payment:true},{refs:['SYNTHETIC_NOT_REAL_ACCEPTANCE']},unit,price]);
 const evidencePath=join(evidenceRoot,'config/release-evidence','synthetic.json');
 if(files){const flags={file_input:true,template_input:true,preview:true,export:true,payment:true};
  const receipt={protocol:'P07-RELEASE-EVIDENCE-1',kind:'REAL_ENVIRONMENT',capability_version:'synthetic-version',environment,sku_id:'synthetic-sku',settlement_unit:unit,
   price_policy_sha256:contentHash(price??{id:config.P07_PRICE_POLICY,baseMinor:config.P07_PRICE_BASE_MINOR,unitMinor:config.P07_PRICE_UNIT_MINOR,maxMinor:config.P07_PRICE_MAX_MINOR}),flags_sha256:contentHash(flags),verified_at:new Date(Date.now()-1000).toISOString(),valid_until:new Date(Date.now()+600000).toISOString(),reviewed_by:'synthetic-parser-fixture-not-acceptance',
   gates:['SESSION_ISOLATION','WHOLE_RUNTIME_CLEANUP','MODEL_SEVEN_STEPS','FILE_INPUT','TEMPLATE_INPUT','PREVIEW','EXPORT','PLATFORM_PAYMENT','ORIGINAL_REFUND','PRICE_UNIT','CALLBACK_REPLAY'].map(gate_id=>({gate_id,status:'PASS'}))};
  const bytes=JSON.stringify(receipt);await mkdir(join(evidenceRoot,'config/release-evidence'),{recursive:true});await writeFile(evidencePath,bytes);
  await db.admin.query('UPDATE p07.capability_releases SET evidence_index=$2 WHERE id=$1',[release,{refs:['synthetic.json'],files:[{path:'synthetic.json',sha256:sha256(bytes)}]}]);
 }
 const quoteBody={session_id:session.session_id,contract_id:contract.contract_id,confirmed_plan_id:planId,plan_hash:planHash,origin_environment:environment};
 const quoted=await tx(t=>commerce.quote(t,actor,task.task_id,quoteBody));expect(quoted.access_mode).toBe('PAID');contracts.validate('Data11',quoted);
 const quote=await tx(t=>get<QuoteRow>(t,'quotes',quoted.quote_id!));
 return {owner,actor,config,store,tasks,commerce,payments,adapter,tx,session,task,contract,quote,quoteBody,release,environment,planId,planHash,evidencePath,
  order:()=>tx(t=>commerce.createOrder(t,actor,{quote_id:quote.id,contract_hash:contract.contract_hash})),checkout:(id:string)=>payments.checkout(actor,id,{expected_channel:provider}),
  setProven:(v:boolean)=>{proven=v;},onCreate:(fn:()=>Promise<void>)=>{afterCreate=fn;},onQuery:(fn:()=>Promise<void>)=>{afterQuery=fn;},setQuery:(s:PaymentFact['status'])=>{queryStatus=s;},counts:()=>({createCount,refreshCount,queryCount})};
}
describe('current original-environment admission in native PostgreSQL with explicit synthetic payment/evidence',()=>{
 it('uses the production evidence-file verifier at every trade gate; removal blocks a new order and cached checkout',async()=>{
  const first=await fixture('ALIPAY','ANDROID',true);await rm(first.evidencePath);await expect(first.order()).rejects.toMatchObject({code:'COMMERCE_UNAVAILABLE'});expect(first.counts().createCount).toBe(0);
  const f=await fixture('ALIPAY','ANDROID',true),order=await f.order();await f.checkout(order.order_id);await rm(f.evidencePath);
  await expect(f.checkout(order.order_id)).rejects.toMatchObject({code:'COMMERCE_UNAVAILABLE'});const view=await f.order();expect(view.allowed_actions.find(a=>a.action==='CHECKOUT')?.enabled).toBe(false);expect(view.allowed_actions.find(a=>a.action==='QUERY_PAYMENT')?.enabled).toBe(true);
 });
 it('requires the production receipt to approve the actual default price and rejects configuration drift before a fresh quote',async()=>{
  const f=await fixture('ALIPAY','ANDROID',true);f.config.P07_PRICE_BASE_MINOR++;
  expect((await f.tx(t=>f.commerce.quote(t,f.actor,f.task.task_id,f.quoteBody))).access_mode).toBe('UNAVAILABLE');
  await expect(f.order()).rejects.toMatchObject({code:'COMMERCE_UNAVAILABLE'});expect(f.counts().createCount).toBe(0);
 });
 it('treats malformed flag values as unavailable rather than truthy permissions',async()=>{
  const f=await fixture();await db.admin.query('UPDATE p07.capability_releases SET flags=$2 WHERE id=$1',[f.release,{file_input:true,template_input:true,preview:true,export:true,payment:'false'}]);
  const capability=await f.tx(t=>f.commerce.capability(t,f.actor,f.environment));expect(capability.flags.payment).toBe(false);expect(capability.commercial_enabled).toBe(false);await expect(f.order()).rejects.toThrow();
 });
 it('rejects an expired evidence file even if the immutable quote itself is still within its lifetime',async()=>{
  const f=await fixture('ALIPAY','ANDROID',true),order=await f.order();await f.checkout(order.order_id);
  const now=Date.now;Date.now=()=>now()+660000;try{await expect(f.checkout(order.order_id)).rejects.toMatchObject({code:'COMMERCE_UNAVAILABLE'});}finally{Date.now=now;}expect(f.counts().createCount).toBe(1);
 });
 it('changes current checkout hints without blocking original queries, paid production or refund reservations',async()=>{
  const f=await fixture(),order=await f.order();expect(order.allowed_actions.find(a=>a.action==='CHECKOUT')?.enabled).toBe(true);
  await f.checkout(order.order_id);f.setProven(false);f.config.P07_COMMERCE_ENABLED=false;const query=await f.payments.reconcile(f.owner,order.order_id);expect(query.allowed_actions.find(a=>a.action==='CHECKOUT')?.enabled).toBe(false);expect(query.allowed_actions.find(a=>a.action==='QUERY_PAYMENT')?.enabled).toBe(true);
  f.setQuery('CONFIRMED');await f.payments.reconcile(f.owner,order.order_id);const run=await f.tx(t=>f.commerce.createRun(t,f.actor,f.task.task_id,{session_id:f.session.session_id,contract_id:f.contract.contract_id,order_id:order.order_id,confirmed_plan_hash:f.planHash}));expect(run.execution_status).toBe('QUEUED');
 });
 it.each(['flags','evidence','price','release','adapter','account'] as const)('rejects %s drift without creating a new order',async change=>{
  const f=await fixture();
  if(change==='flags')await db.admin.query('UPDATE p07.capability_releases SET flags=$2 WHERE id=$1',[f.release,{file_input:true,template_input:false,preview:true,export:true,payment:true}]);
  if(change==='evidence')await db.admin.query('UPDATE p07.capability_releases SET evidence_index=$2 WHERE id=$1',[f.release,{refs:['different']}]);
  if(change==='price')f.config.P07_PRICE_BASE_MINOR++;
  if(change==='release')await db.admin.query('INSERT INTO p07.capability_releases(id,provider,app_alias,os,sku_id,build_id,capability_version,flags,evidence_index,commercial_enabled,effective_at,settlement_unit,price_policy) SELECT $2,provider,app_alias,os,sku_id,build_id,capability_version,flags,evidence_index,commercial_enabled,clock_timestamp(),settlement_unit,price_policy FROM p07.capability_releases WHERE id=$1',[f.release,newId()]);
  if(change==='adapter')f.adapter.appAlias='other';if(change==='account')await db.admin.query("UPDATE p07.accounts SET status='DELETION_PENDING' WHERE id=$1",[f.owner]);
  await expect(f.order()).rejects.toThrow();expect((await db.admin.query('SELECT count(*)::integer n FROM p07.orders WHERE owner_id=$1',[f.owner])).rows[0].n).toBe(0);expect(f.counts().createCount).toBe(0);
 });

 it.each([['ALIPAY','ANDROID'],['ALIPAY','IOS'],['DOUYIN','ANDROID'],['DOUYIN','IOS']] as const)('binds %s/%s full environment and original unit into immutable quote snapshots',async(provider,os)=>{
  const f=await fixture(provider,os);expect(f.quote.origin_environment).toEqual(f.environment);expect(f.quote.admission_sha256).toBe(contentHash(f.quote.admission_snapshot));
  await expect(f.tx(t=>t.query("UPDATE p07.quotes SET origin_environment='{}' WHERE id=$1",[f.quote.id]))).rejects.toMatchObject({message:'CONTRACT_IMMUTABLE'});
  const order=await f.order();expect(order.amount.amount_unit).toBe(provider==='DOUYIN'&&os==='IOS'?'DOUYIN_DIAMOND':'CNY_FEN');const checkout=await f.checkout(order.order_id);contracts.validate('Data13',checkout);expect(checkout.provider_checkout_payload.fixture).toBe('SYNTHETIC_CHECKOUT');expect(f.counts().createCount).toBe(1);
 });
 it('rejects revoked evidence or current release/payment/SKU changes before a new order without creating one',async()=>{
  const f=await fixture();f.setProven(false);await expect(f.order()).rejects.toMatchObject({code:'COMMERCE_UNAVAILABLE'});f.setProven(true);
  await db.admin.query('UPDATE p07.capability_releases SET commercial_enabled=false WHERE id=$1',[f.release]);await expect(f.order()).rejects.toMatchObject({code:'COMMERCE_UNAVAILABLE'});
  await db.admin.query("UPDATE p07.capability_releases SET commercial_enabled=true,sku_id='changed' WHERE id=$1",[f.release]);await expect(f.order()).rejects.toMatchObject({code:'TRADE_ADMISSION_CHANGED'});
  expect((await db.admin.query('SELECT count(*)::integer n FROM p07.orders WHERE owner_id=$1',[f.owner])).rows[0].n).toBe(0);expect(f.counts().createCount).toBe(0);
 });
 it('blocks cached checkout parameters after evidence revocation and never refreshes or re-creates them',async()=>{
  const f=await fixture(),order=await f.order();await f.checkout(order.order_id);f.setProven(false);await expect(f.checkout(order.order_id)).rejects.toMatchObject({code:'COMMERCE_UNAVAILABLE'});expect(f.counts()).toMatchObject({createCount:1,refreshCount:0});
  f.config.P07_COMMERCE_ENABLED=false;const found=await f.order();expect(found.order_id).toBe(order.order_id);
 });
 it('does not expose a checkout response when evidence expires during an already-sent create, but retains its original reference',async()=>{
  const f=await fixture(),order=await f.order();f.onCreate(async()=>{f.setProven(false);});
  expect((await f.checkout(order.order_id)).provider_checkout_payload).toEqual({query_required:true});const attempt=(await db.admin.query('SELECT * FROM p07.payment_attempts WHERE order_id=$1',[order.order_id])).rows[0];expect(attempt.state).toBe('PENDING');expect(attempt.provider_order_ref).toBe('ref-'+order.order_id);expect(f.counts().createCount).toBe(1);
 });
 it('never blindly retries an unknown create and allows original payment query with new trade gates disabled',async()=>{
  const f=await fixture(),order=await f.order();f.onCreate(async()=>{throw new Error('synthetic lost acknowledgement');});
  expect((await f.checkout(order.order_id)).provider_checkout_payload).toEqual({query_required:true});f.config.P07_COMMERCE_ENABLED=false;f.setProven(false);
  expect((await f.checkout(order.order_id)).provider_checkout_payload).toEqual({query_required:true});expect(f.counts()).toMatchObject({createCount:1,queryCount:1});
 });
 it('preserves verified paid rights and original refund after new-trade evidence is revoked',async()=>{
  const f=await fixture(),order=await f.order();await f.checkout(order.order_id);f.setProven(false);f.config.P07_COMMERCE_ENABLED=false;f.setQuery('CONFIRMED');
  const paid=await f.payments.reconcile(f.owner,order.order_id);expect(paid.payment_status).toBe('CONFIRMED');
  const grant=(await db.admin.query('SELECT * FROM p07.entitlement_grants WHERE order_id=$1',[order.order_id])).rows[0];expect(grant.kind).toBe('PAID');expect(grant.revoked_at).toBeNull();
  const refund=await f.tx(t=>f.commerce.requestRefund(t,f.actor,order.order_id,{reason:'Synthetic original refund',operation_reference:newId()}));expect(refund.refund.order_id).toBe(order.order_id);expect(refund.refund.amount.amount_unit).toBe(order.amount.amount_unit);
 });
 it('does not permit legacy/malformed/different-environment snapshots to become a new checkout',async()=>{
  const f=await fixture();for(const patch of [{origin_environment:null,admission_snapshot:null,admission_sha256:null},{origin_environment:{...f.environment,base_sdk:'other'}},{admission_sha256:'0'.repeat(64)},{sku_id:'different'}])await expect(f.tx(t=>f.commerce.assertTradeAdmission(t,f.actor,{...f.quote,...patch}))).rejects.toThrow();
  const order=await f.order();await db.admin.query("UPDATE p07.agent_sessions SET status='ANALYZING' WHERE id=$1",[f.session.session_id]);await expect(f.checkout(order.order_id)).rejects.toMatchObject({code:'CHECKOUT_UNAVAILABLE'});expect(f.counts().createCount).toBe(0);
 });
 it('rejects an expired quote even when cached platform parameters exist',async()=>{
  const f=await fixture(),order=await f.order();await f.checkout(order.order_id);
  // Quotes are immutable; expiry is observed through the clock, not an UPDATE bypass.
  const original=Date.now;Date.now=()=>f.quote.expires_at.getTime()+1;try{await expect(f.checkout(order.order_id)).rejects.toMatchObject({code:'QUOTE_EXPIRED'});}finally{Date.now=original;}
  expect(f.counts()).toMatchObject({createCount:1,refreshCount:0});
 });
 it('holds the release-scope observation through submission and serializes operator revocation behind it',async()=>{
  const f=await fixture(),order=await f.order();let reached!:()=>void,release!:()=>void;const started=new Promise<void>(r=>{reached=r;}),finish=new Promise<void>(r=>{release=r;});f.onCreate(async()=>{reached();await finish;});
  const checkout=f.checkout(order.order_id);await started;const operator=await db.admin.connect();try{
   await operator.query('BEGIN');await operator.query("SET LOCAL lock_timeout='100ms'");await expect(operator.query('UPDATE p07.capability_releases SET commercial_enabled=false WHERE id=$1',[f.release])).rejects.toMatchObject({code:'55P03'});await operator.query('ROLLBACK');
  }finally{operator.release();release();}
  expect((await checkout).provider_checkout_payload.fixture).toBe('SYNTHETIC_CHECKOUT');await db.admin.query('UPDATE p07.capability_releases SET commercial_enabled=false WHERE id=$1',[f.release]);await expect(f.checkout(order.order_id)).rejects.toMatchObject({code:'COMMERCE_UNAVAILABLE'});
 });
 it('does not apply a negative old query over a newer original checkout submission',async()=>{
  const f=await fixture(),order=await f.order();f.setQuery('CLOSED');let reached!:()=>void,release!:()=>void;const started=new Promise<void>(r=>{reached=r;}),finish=new Promise<void>(r=>{release=r;});f.onQuery(async()=>{reached();await finish;});
  const query=f.payments.reconcile(f.owner,order.order_id);await started;try{await f.checkout(order.order_id);}finally{release();}
  expect((await query).payment_status).toBe('PENDING');expect((await db.admin.query('SELECT payment_status FROM p07.orders WHERE id=$1',[order.order_id])).rows[0].payment_status).toBe('PENDING');
 });
});
