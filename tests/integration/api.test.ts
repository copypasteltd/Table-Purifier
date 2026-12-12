import { afterAll,beforeAll,expect,it } from 'vitest';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { nativePostgres } from '../helpers/native-postgres.js';
import { createApplication,type Application } from '../../src/application.js';
import { WorkerEngine } from '../../src/worker/engine.js';
import { buildServer } from '../../src/api/server.js';
import { loadConfig,PROJECT_ROOT } from '../../src/shared/config.js';
import { newId,sha256 } from '../../src/shared/crypto.js';
import {intentDigest,requestRecoverySchema} from '../../src/shared/request-recovery.js';
import { loadFullSkill } from '../../src/agent/skill.js';
import type { AgentRuntime } from '../../src/agent/runner.js';
import {executionFixture} from '../helpers/execution-fixture.js';
import {progressEnvelopeSchema,publicErrorEnvelopeSchema} from '../../src/shared/progress.js';

let db:Awaited<ReturnType<typeof nativePostgres>>,app:Awaited<ReturnType<typeof buildServer>>;
const owner=newId(),identity=newId(),other=newId(),token='a'.repeat(64),otherToken='b'.repeat(64),root=join(PROJECT_ROOT,'runtime/tests/api-'+newId());
let skill:Awaited<ReturnType<typeof loadFullSkill>>;
let services:Application;
beforeAll(async()=>{
 db=await nativePostgres();skill=await loadFullSkill(join(PROJECT_ROOT,'agent'),64000);
 const config=loadConfig({P07_ENV:'test',P07_TOKEN_SECRET:'api-test-only-secret-longer-than-32',P07_STORAGE_ROOT:root},false);
 const fixture:AgentRuntime={enabled:true,profileId:'SYNTHETIC_NOT_NATIVE',skill,snapshot:async()=>executionFixture({profile_id:'SYNTHETIC_NOT_NATIVE',skill_manifest_sha256:skill.manifestHash,skill_context_sha256:skill.contextHash}),run:async()=>{throw new Error('No model invoked by API contract tests');},stop:async()=>{}};
 services=await createApplication(config,db.app,{runtime:fixture,platforms:new Map()});app=await buildServer(services);
 for(const[o,i,t]of [[owner,identity,token],[other,newId(),otherToken]]){
  await db.admin.query("INSERT INTO p07.accounts(id,status) VALUES($1,'ACTIVE')",[o]);
  await db.admin.query("INSERT INTO p07.platform_identities(id,owner_id,provider,app_alias,subject_cipher_ref,subject_hash,verified_at) VALUES($1,$2,'ALIPAY','test','fixture',$3,now())",[i,o,sha256(o!)]);
  await db.admin.query("INSERT INTO p07.sessions(id,owner_id,identity_id,token_hash,expires_at) VALUES($1,$2,$3,$4,now()+interval '1 hour')",[newId(),o,i,sha256(t!)]);
 }
});
afterAll(async()=>{await app?.close();await db?.close();await rm(root,{recursive:true,force:true});});
const headers=(key=newId())=>({authorization:'Bearer '+token,'idempotency-key':key});
it('registers the 56 contracts, keeps uploads behind actual READY, validates envelopes/idempotency and isolates owners',async()=>{
 const live=await app.inject('/health/live');expect(live.statusCode).toBe(200);expect(live.json()).toEqual({status:'alive'});
 expect(live.headers['strict-transport-security']).toBeUndefined();
 expect(live.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
 expect((await app.inject('/health/ready')).statusCode).toBe(200);
 expect((await app.inject('/v1/p07/tasks')).statusCode).toBe(401);
 const request={client_request_id:newId(),skill_release_id:skill.releaseId},key=newId();
 const created=await app.inject({method:'POST',url:'/v1/p07/agent-sessions',headers:headers(key),payload:request});
 expect(created.statusCode,created.body).toBe(200);const sessionId=created.json().data.session_id;
 expect(created.json().data.status).toBe('INITIALIZING');
 const repeat=await app.inject({method:'POST',url:'/v1/p07/agent-sessions',headers:headers(key),payload:request});expect(repeat.json().data).toEqual(created.json().data);
 const different=await app.inject({method:'POST',url:'/v1/p07/agent-sessions',headers:headers(key),payload:{...request,client_request_id:newId()}});expect(different.statusCode).toBe(409);
 const taskBody={client_request_id:newId(),agent_session_id:sessionId,mode:'DISCOVER',optional_goal:'把资料整理为名册'};
 const early=await app.inject({method:'POST',url:'/v1/p07/tasks',headers:headers(),payload:taskBody});expect(early.statusCode).toBe(409);
 expect((await app.inject({url:'/v1/p07/agent-sessions/'+sessionId,headers:{authorization:'Bearer '+otherToken}})).statusCode).toBe(404);
 expect((await app.inject({method:'POST',url:'/v1/p07/agent-sessions',headers:headers(),payload:{...request,customer_text:'不得在初始化提交'}})).statusCode).toBe(400);
 // Explicit bootstrap fixture; not a real model or native isolation claim.
 await db.admin.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2 WHERE id=$1",[sessionId,
  {bootstrap_completed:true,host_composition_verified:true,loaded_file_count:skill.fileCount,skill_manifest_sha256:skill.manifestHash,context_sha256:skill.contextHash}]);
 const task=await app.inject({method:'POST',url:'/v1/p07/tasks',headers:headers(),payload:taskBody});expect(task.statusCode,task.body).toBe(201);
 const t=task.json().data;
 const text=await app.inject({method:'POST',url:`/v1/p07/tasks/${t.task_id}/sources`,headers:headers(),payload:{role:'SOURCE',text:'张三\n李四',expected_task_version:t.version}});expect(text.statusCode,text.body).toBe(200);
 const conflict=await app.inject({method:'POST',url:'/v1/p07/tasks/'+t.task_id+'/sources',headers:headers(),payload:{role:'SOURCE',text:'SYNTHETIC_PRIVATE_TEXT',expected_task_version:t.version}});
 expect(conflict.statusCode).toBe(409);expect(conflict.json().error.code).toBe('VERSION_CONFLICT');expect(conflict.json().error.current_versions).toEqual({task_version:text.json().data.task_version});expect(conflict.body).not.toContain('SYNTHETIC_PRIVATE_TEXT');expect(publicErrorEnvelopeSchema.safeParse(conflict.json()).success).toBe(true);
 const progressTurn=newId(),progressJob=(await db.admin.query("SELECT id,fence FROM p07.jobs WHERE owner_id=$1 AND payload->>'session_id'=$2 AND kind='BOOTSTRAP'",[owner,sessionId])).rows[0];
 await db.admin.query("INSERT INTO p07.agent_turns(id,owner_id,session_id,ordinal,job_id,attempt_id,fence,input_sha256,status) VALUES($1,$2,$3,1,$4,$5,$6,$7,'COMPLETED')",[progressTurn,owner,sessionId,progressJob.id,newId(),progressJob.fence,'a'.repeat(64)]);
 await db.admin.query("INSERT INTO p07.agent_events(id,owner_id,turn_id,sequence,kind,public_summary_code) VALUES($1,$2,$3,3,'PRIVATE_RAW_BODY','PRIVATE_RAW_BODY')",[newId(),owner,progressTurn]);
 for(let n=0;n<3;n++)await db.admin.query("INSERT INTO p07.agent_events(id,owner_id,turn_id,sequence,kind,public_summary_code,private_event_ref) VALUES($1,$2,$3,$4,'READING','READING','PRIVATE_PATH_MUST_NOT_LEAK')",[newId(),owner,progressTurn,n]);
 const events=await app.inject({url:'/transport/v1/agent-sessions/'+sessionId+'/events?limit=2',headers:headers()});expect(events.statusCode).toBe(200);expect(progressEnvelopeSchema.safeParse(events.json()).success).toBe(true);expect(events.json().data.items.map((e:{sequence:number})=>e.sequence)).toEqual([0,1]);expect(events.json().data.next).toEqual({after_turn_ordinal:1,after_sequence:1});expect(events.body).not.toContain('PRIVATE_PATH_MUST_NOT_LEAK');
 const more=await app.inject({url:'/transport/v1/agent-sessions/'+sessionId+'/events?after_turn_ordinal=1&after_sequence=1',headers:headers()});expect(more.json().data.items).toHaveLength(1);expect(more.json().data.next).toBeNull();
 expect((await app.inject({url:'/transport/v1/agent-sessions/'+sessionId+'/events',headers:{authorization:'Bearer '+otherToken}})).statusCode).toBe(404);
 expect((await app.inject({url:'/transport/v1/agent-sessions/'+sessionId+'/events?limit=1000',headers:headers()})).statusCode).toBe(400);
 const file=Buffer.from('读取数据'),permit=await app.inject({method:'POST',url:`/v1/p07/tasks/${t.task_id}/upload-sessions`,headers:headers(),payload:{role:'SOURCE',name:'data.txt',bytes:file.length,mime:'text/plain',sha256:sha256(file)}});
 expect(permit.statusCode,permit.body).toBe(201);const grant=permit.json().data,boundary='p07-upload-boundary';
 const multipart=(extra:boolean)=>Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="data.txt"\r\nContent-Type: text/plain\r\n\r\n`),file,
  Buffer.from(extra?`\r\n--${boundary}\r\nContent-Disposition: form-data; name="extra"\r\n\r\nrejected\r\n--${boundary}--\r\n`:`\r\n--${boundary}--\r\n`)]);
 const stage=(extra:boolean)=>app.inject({method:'POST',url:'/transport/v1/uploads/'+grant.upload_id,headers:{authorization:'Bearer '+grant.upload_token,'content-type':'multipart/form-data; boundary='+boundary},payload:multipart(extra)});
 expect((await stage(true)).statusCode).toBe(413);
 expect((await db.admin.query('SELECT status FROM p07.upload_sessions WHERE id=$1',[grant.upload_id])).rows[0].status).toBe('ISSUED');
 expect((await stage(false)).statusCode).toBe(200);
 const beforeConsent=await app.inject({method:'POST',url:`/v1/p07/tasks/${t.task_id}/preflight`,headers:headers(),payload:{agent_session_id:sessionId,source_set_version:text.json().data.source_set_version,goal_version:t.goal_version}});
 expect(beforeConsent.statusCode).toBe(403);expect(beforeConsent.json().error.code).toBe('CONSENT_REQUIRED');
 const policy=await app.inject('/v1/p07/privacy/policies?environment=ALIPAY_ANDROID');expect(policy.statusCode,policy.body).toBe(200);
 const consent=await app.inject({method:'POST',url:'/v1/p07/privacy/consents',headers:headers(),payload:{policy_version:policy.json().data.policy_version,scopes:['PROCESS_DATA'],action:'GRANT'}});expect(consent.statusCode,consent.body).toBe(200);
 const unresolved=await app.inject({method:'POST',url:'/v1/p07/tasks/'+t.task_id+'/preflight',headers:headers(),payload:{agent_session_id:sessionId,source_set_version:text.json().data.source_set_version,goal_version:t.goal_version}});expect(unresolved.statusCode).toBe(409);expect(unresolved.json().error.code).toBe('UPLOADS_UNRESOLVED');
 const complete=await app.inject({method:'POST',url:'/v1/p07/uploads/'+grant.upload_id+'/complete',headers:headers(),payload:{observed_hash:sha256(file)}});expect(complete.statusCode,complete.body).toBe(200);
 const currentTask=await app.inject({url:'/v1/p07/tasks/'+t.task_id,headers:headers()});const linked=await app.inject({method:'POST',url:'/v1/p07/tasks/'+t.task_id+'/sources',headers:headers(),payload:{role:'SOURCE',source_id:complete.json().data.source_id,expected_task_version:currentTask.json().data.version}});expect(linked.statusCode,linked.body).toBe(200);
 const analyze=await app.inject({method:'POST',url:`/v1/p07/tasks/${t.task_id}/preflight`,headers:headers(),payload:{agent_session_id:sessionId,source_set_version:linked.json().data.source_set_version,goal_version:t.goal_version}});expect(analyze.statusCode,analyze.body).toBe(202);
 const list=await app.inject({url:'/v1/p07/tasks?limit=1',headers:headers()});expect(list.statusCode,list.body).toBe(200);expect(list.json().data.items).toHaveLength(1);
 expect((await app.inject({url:'/v1/p07/tasks?limit=0',headers:headers()})).statusCode).toBe(400);
 expect((await app.inject({url:'/v1/p07/tasks?unknown=1',headers:headers()})).statusCode).toBe(400);
 const foreign=await app.inject({url:'/v1/p07/tasks/'+t.task_id,headers:{authorization:'Bearer '+otherToken}});expect(foreign.statusCode).toBe(404);
 const capability=await app.inject('/v1/p07/capabilities?provider=DOUYIN&app_alias=test&os=IOS&host_version=1&base_sdk=1&build_id=unreleased');
 expect(capability.statusCode,capability.body).toBe(200);expect(capability.json().data.commercial_enabled).toBe(false);
});
it('recovers only safe original-request references and fences an explicitly canceled late write',async()=>{
 const path='/v1/p07/privacy/consents',payload={policy_version:services.config.P07_POLICY_VERSION,scopes:['PROCESS_DATA'],action:'GRANT'},key=newId(),digest=intentDigest('POST',path,payload,key);
 const lookup=(k:string,d=digest,authorization=token)=>app.inject({url:'/transport/v1/request-recovery/'+k+'?method=POST&path='+encodeURIComponent(path)+'&intent_sha256='+d,headers:{authorization:'Bearer '+authorization}});
 expect((await lookup(key)).json().data.status).toBe('NOT_OBSERVED');
 const original=await app.inject({method:'POST',url:path,headers:headers(key),payload});expect(original.statusCode,original.body).toBe(200);
 const recovered=await lookup(key);expect(recovered.statusCode,recovered.body).toBe(200);expect(requestRecoverySchema.safeParse(recovered.json().data).success).toBe(true);
 expect(recovered.json().data).toMatchObject({status:'COMMITTED',replay_allowed:false,references:{consent_id:original.json().data.consent_id}});expect(recovered.body).not.toContain('PROCESS_DATA');expect(recovered.body).not.toContain('session_token');
 const committedCancel=await app.inject({method:'POST',url:'/transport/v1/request-recovery/'+key+'/cancel',headers:headers(),payload:{method:'POST',path,intent_sha256:digest,confirm:true}});expect(committedCancel.json().data.status).toBe('COMMITTED');expect(committedCancel.json().data.references).toEqual(recovered.json().data.references);
 expect((await lookup(key,digest,otherToken)).json().data.status).toBe('NOT_OBSERVED');expect((await lookup(key,'0'.repeat(64))).statusCode).toBe(409);
 await db.admin.query('UPDATE p07.idempotency_records SET response_body=NULL WHERE owner_id=$1 AND key_hash=$2',[owner,sha256(key)]);
 expect((await lookup(key)).json().data.status).toBe('RETIRED');
 const cancelKey=newId(),cancelDigest=intentDigest('POST',path,payload,cancelKey),cancel={method:'POST',path,intent_sha256:cancelDigest,confirm:true};
 const canceled=await app.inject({method:'POST',url:'/transport/v1/request-recovery/'+cancelKey+'/cancel',headers:headers(),payload:cancel});expect(canceled.statusCode,canceled.body).toBe(200);expect(canceled.json().data.status).toBe('CANCELED');
 const n=Number((await db.admin.query('SELECT count(*) n FROM p07.consents WHERE owner_id=$1',[owner])).rows[0].n);
 const late=await app.inject({method:'POST',url:path,headers:headers(cancelKey),payload});expect(late.statusCode,late.body).toBe(409);expect(late.json().error.code).toBe('REQUEST_CANCELED');
 expect(Number((await db.admin.query('SELECT count(*) n FROM p07.consents WHERE owner_id=$1',[owner])).rows[0].n)).toBe(n);
 await expect(db.app.withOwner(owner,t=>t.query('UPDATE p07.idempotency_records SET recovery_sha256=$2 WHERE key_hash=$1',[sha256(cancelKey),'f'.repeat(64)]))).rejects.toMatchObject({message:'RECOVERY_RECEIPT_IMMUTABLE'});
 const op=services.contracts.operations.find(o=>o.method==='POST'&&o.path===path)!;const busyKey=newId(),busyDigest=intentDigest('POST',path,payload,busyKey),lock=await db.admin.connect();
 try{await lock.query('BEGIN');await lock.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[owner+op.operationId+':'+op.path+sha256(busyKey)]);
  expect((await lookup(busyKey,busyDigest)).json().data.status).toBe('BUSY');
  const busyCancel=await app.inject({method:'POST',url:'/transport/v1/request-recovery/'+busyKey+'/cancel',headers:headers(),payload:{...cancel,intent_sha256:busyDigest}});expect(busyCancel.json().data.status).toBe('BUSY');
 }finally{await lock.query('ROLLBACK');lock.release();}
 const legacyKey=newId();await db.app.withOwner(owner,t=>t.query("INSERT INTO p07.idempotency_records(id,owner_id,route_id,key_hash,request_sha256,response_body,state,expires_at) VALUES($1,$2,$3,$4,$5,'{}','COMPLETED',now()+interval '1 hour')",[newId(),owner,op.operationId+':'+op.path,sha256(legacyKey),'c'.repeat(64)]));
 expect((await lookup(legacyKey)).json().data.status).toBe('LEGACY_UNAVAILABLE');
 const context=await app.inject({url:'/transport/v1/auth/context',headers:headers()});expect(context.json().data).toMatchObject({account_id:owner,provider:'ALIPAY',app_alias:'test',process_consent_id:original.json().data.consent_id});
 expect((await app.inject({url:'/transport/v1/request-recovery/'+newId()+'?method=POST&path='+encodeURIComponent('/transport/v1/operator/corrections')+'&intent_sha256='+digest,headers:headers()})).statusCode).toBe(400);
});

it('finds a committed new session without returning its original body or rerunning bootstrap',async()=>{
 const path='/v1/p07/agent-sessions',body={client_request_id:newId(),skill_release_id:skill.releaseId},key=newId(),digest=intentDigest('POST',path,body,key);
 const original=await app.inject({method:'POST',url:path,headers:headers(key),payload:body});expect(original.statusCode,original.body).toBe(200);
 const before=(await db.admin.query('SELECT count(*)::integer n FROM p07.jobs WHERE owner_id=$1',[owner])).rows[0].n;
 const recovered=await app.inject({url:'/transport/v1/request-recovery/'+key+'?method=POST&path='+encodeURIComponent(path)+'&intent_sha256='+digest,headers:headers()});
 expect(recovered.json().data).toMatchObject({status:'COMMITTED',references:{session_id:original.json().data.session_id,operation_id:original.json().data.operation_id}});
 expect(recovered.body).not.toContain('skill_release_id');expect((await db.admin.query('SELECT count(*)::integer n FROM p07.jobs WHERE owner_id=$1',[owner])).rows[0].n).toBe(before);
});

it('queries same-upload receipts, renews with an idempotent original grant and purges its recoverable token on cleanup',async()=>{
 const response=await app.inject({url:'/v1/p07/tasks?limit=20',headers:headers()}),taskId=response.json().data.items[0].task_id;
 // Explicit editable fixture, no live model execution claim.
 await db.admin.query("UPDATE p07.agent_sessions SET status='WAITING_CONFIRMATION' WHERE task_id=$1",[taskId]);
 const bytes=Buffer.from('原许可续传 fixture'),issued=await app.inject({method:'POST',url:'/v1/p07/tasks/'+taskId+'/upload-sessions',headers:headers(),payload:{name:'PRIVATE_ORIGINAL.txt',bytes:bytes.length,mime:'text/plain',sha256:sha256(bytes),role:'SOURCE'}});expect(issued.statusCode,issued.body).toBe(201);
 const grant=issued.json().data,id=grant.upload_id,path='/transport/v1/uploads/'+id+'/resume',body={expected_bytes:bytes.length,expected_sha256:sha256(bytes)},key=newId();
 const receipt=await app.inject({url:'/transport/v1/uploads/'+id+'/receipt',headers:headers()});expect(receipt.statusCode,receipt.body).toBe(200);expect(receipt.json().data).toMatchObject({status:'ISSUED',can_resume:true});expect(receipt.body).not.toContain('PRIVATE_ORIGINAL');expect(receipt.body).not.toContain(grant.upload_token);
 expect((await app.inject({url:'/transport/v1/uploads/'+id+'/receipt',headers:{authorization:'Bearer '+otherToken}})).statusCode).toBe(404);
 const first=await app.inject({method:'POST',url:path,headers:headers(key),payload:body}),same=await app.inject({method:'POST',url:path,headers:headers(key),payload:body});expect(first.statusCode,first.body).toBe(200);expect(same.json().data).toEqual(first.json().data);expect(first.json().data.upload_id).toBe(id);expect(first.json().data.upload_token).not.toBe(grant.upload_token);
 try{await db.admin.query("UPDATE p07.accounts SET status='DELETION_PENDING' WHERE id=$1",[owner]);
  const replay=await app.inject({method:'POST',url:path,headers:headers(key),payload:body});expect(replay.statusCode,replay.body).toBe(403);expect(replay.json().error.code).toBe('ACCOUNT_UNAVAILABLE');
 }finally{await db.admin.query("UPDATE p07.accounts SET status='ACTIVE' WHERE id=$1",[owner]);}
 const recovery=await app.inject({url:'/transport/v1/request-recovery/'+key+'?method=POST&path='+encodeURIComponent(path)+'&intent_sha256='+intentDigest('POST',path,body,key),headers:headers()});expect(recovery.json().data).toMatchObject({status:'COMMITTED',references:{upload_id:id}});expect(recovery.body).not.toContain('upload_token');
 const linked=(await db.admin.query('SELECT session_id FROM p07.idempotency_records WHERE owner_id=$1 AND key_hash=$2',[owner,sha256(key)])).rows[0];expect(linked.session_id).not.toBeNull();
 const abandon=await app.inject({method:'POST',url:'/transport/v1/uploads/'+id+'/abandon',headers:headers(),payload:body});expect(abandon.statusCode,abandon.body).toBe(200);expect((await app.inject({url:'/transport/v1/uploads/'+id+'/receipt',headers:headers()})).json().data.status).toBe('ABANDONED');
 const listed=await app.inject({url:'/transport/v1/tasks/'+taskId+'/uploads',headers:headers()});expect(listed.statusCode,listed.body).toBe(200);expect(listed.json().data.complete).toBe(true);expect(listed.json().data.items.some((row:{upload_id:string})=>row.upload_id===id)).toBe(false);
});

it('requires API06 explicit confirmation, replays the new occurrence and recovers only its ID',async()=>{
 const auth=(key=newId())=>({...headers(key),authorization:'Bearer '+otherToken});
 const created=await app.inject({method:'POST',url:'/v1/p07/agent-sessions',headers:auth(),payload:{client_request_id:newId(),skill_release_id:skill.releaseId}});
 expect(created.statusCode,created.body).toBe(200);const session=created.json().data.session_id;
 // This test supplies the preload receipt rather than running a worker. Retire exactly its own synthetic bootstrap.
 const consumed=await db.admin.query("UPDATE p07.jobs SET status='DONE' WHERE kind='BOOTSTRAP' AND owner_id=$1 AND payload->>'session_id'=$2 AND status='READY'",[other,session]);
 expect(consumed.rowCount).toBe(1);
 await db.admin.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2 WHERE id=$1",[session,
  {bootstrap_completed:true,host_composition_verified:true,loaded_file_count:skill.fileCount,skill_manifest_sha256:skill.manifestHash,context_sha256:skill.contextHash}]);
 const task=(await app.inject({method:'POST',url:'/v1/p07/tasks',headers:auth(),payload:{agent_session_id:session,mode:'DISCOVER',client_request_id:newId()}})).json().data;
 const path='/v1/p07/tasks/'+task.task_id+'/sources';
 const post=(payload:object,key=newId())=>app.inject({method:'POST',url:path,headers:auth(key),payload});
 const text='合成报名：两场活动',original=(await post({role:'SOURCE',text,expected_task_version:task.version})).json().data;
 const source=original.received_source,relation={protocol:'P07-SOURCE-EVENT-1',kind:'INDEPENDENT_EVENT',original_source_id:source.source_id,expected_sha256:source.sha256,confirm:true};
 const body={role:'SOURCE',source_id:source.source_id,expected_task_version:original.task_version,duplicate_relation:relation};
 for(const invalid of [{...body,source_id:undefined,text},{...body,duplicate_relation:{...relation,confirm:false}},
   {...body,duplicate_relation:{...relation,confirm:undefined}},{...body,duplicate_relation:{...relation,extra:true}}])expect((await post(invalid)).statusCode).toBe(400);
 const key=newId(),[a,b]=await Promise.all([post(body,key),post(body,key)]);expect(a.statusCode,a.body).toBe(200);expect(b.json().data).toEqual(a.json().data);
 const second=a.json().data.received_source;expect(second.source_id).not.toBe(source.source_id);expect(second.duplicate_relation).toEqual({protocol:relation.protocol,kind:relation.kind,original_source_id:source.source_id});
 expect((await post({...body,expected_task_version:original.task_version+1},key)).json().error.code).toBe('IDEMPOTENCY_CONFLICT');
 const receipt=await app.inject({url:'/transport/v1/request-recovery/'+key+'?method=POST&path='+encodeURIComponent(path)+'&intent_sha256='+intentDigest('POST',path,body,key),headers:auth()});
 expect(receipt.json().data).toMatchObject({status:'COMMITTED',references:{task_id:task.task_id,source_id:second.source_id,session_id:session}});
 expect(receipt.body).not.toContain(text);expect(receipt.body).not.toContain(source.sha256);
 const view=await app.inject({url:'/v1/p07/tasks/'+task.task_id,headers:auth()});expect(view.json().data.sources).toEqual([source,second]);
});
it('reports a migration hash mismatch as unready without disclosing database details',async()=>{
 const saved=(await db.admin.query('SELECT name,sha256 FROM p07_meta.migrations ORDER BY name LIMIT 1')).rows[0];
 try{await db.admin.query('UPDATE p07_meta.migrations SET sha256=$2 WHERE name=$1',[saved.name,'0'.repeat(64)]);
  const response=await app.inject('/health/ready');expect(response.statusCode).toBe(503);expect(response.json()).toEqual({status:'unavailable'});
 }finally{await db.admin.query('UPDATE p07_meta.migrations SET sha256=$2 WHERE name=$1',[saved.name,saved.sha256]);}
 expect((await app.inject('/health/ready')).statusCode).toBe(200);
});
it('retries an owner-scoped deletion and keeps only the current receipt login after actual file and SQL purging',async()=>{
 const secondToken='c'.repeat(64),secondId=newId();
 await db.admin.query("INSERT INTO p07.sessions(id,owner_id,identity_id,token_hash,expires_at) VALUES($1,$2,$3,$4,now()+interval '1 hour')",[secondId,owner,identity,sha256(secondToken)]);
 const response=await app.inject({method:'POST',url:'/v1/p07/data-deletion-requests',headers:headers(),payload:{resource_scope:{kind:'ACCOUNT',resource_ids:[]},confirmation:true}});
 expect(response.statusCode,response.body).toBe(202);const deletion=response.json().data,id=deletion.deletion_request_id;
 expect((await app.inject({url:'/v1/p07/data-deletion-requests/'+id,headers:{authorization:'Bearer '+secondToken}})).statusCode).toBe(401);
 // An exhausted native-cleanup state is an explicit fixture, not a real Linux failure claim.
 await db.admin.query("UPDATE p07.agent_sessions SET cleanup_status='FAILED' WHERE owner_id=$1",[owner]);
 await db.admin.query("UPDATE p07.runtime_cleanup_jobs SET status='FAILED' WHERE owner_id=$1",[owner]);
 await db.admin.query("UPDATE p07.jobs SET status='DEAD',attempts=100 WHERE owner_id=$1 AND kind='CLEANUP'",[owner]);
 await db.admin.query("UPDATE p07.jobs SET status='DONE' WHERE owner_id=$1 AND kind IN('BOOTSTRAP','ANALYZE','ADJUST')",[owner]);
 const failures:unknown[]=[],engine=new WorkerEngine(db.worker,services.config,services.contracts,services.store,services.runtime,services.commerce,e=>failures.push(e));
 const failedJob=await engine.claim('api-deletion-test');expect(failedJob?.kind).toBe('DELETION');await engine.process(failedJob!,new AbortController().signal);
 expect((await services.db.withOwner(owner,tx=>services.privacy.read(tx,id))).status).toBe('PARTIAL_FAILED');
 const path='/transport/v1/data-deletion-requests/'+id+'/retry';
 expect((await app.inject({method:'POST',url:path,headers:{...headers(),authorization:'Bearer '+otherToken},payload:{}})).statusCode).toBe(404);
 const retry=await app.inject({method:'POST',url:path,headers:headers(),payload:{}});expect(retry.statusCode,retry.body).toBe(200);expect(retry.json().data.status).toBe('ACCESS_REVOKED');
 for(let i=0;i<10;i++){const current=await services.db.withOwner(owner,tx=>services.privacy.read(tx,id));if(current.status==='COMPLETED')break;
  const job=await engine.claim('api-deletion-test');if(!job)break;await engine.process(job,new AbortController().signal);}
 expect(failures).toEqual([]);
 const receipt=await app.inject({url:'/v1/p07/data-deletion-requests/'+id,headers:headers()});expect(receipt.statusCode,receipt.body).toBe(200);expect(receipt.json().data.status).toBe('COMPLETED');
 expect((await db.admin.query('SELECT status FROM p07.accounts WHERE id=$1',[owner])).rows[0].status).toBe('CLOSED');
 expect((await app.inject({url:'/v1/p07/tasks',headers:headers()})).statusCode).toBe(403);
 expect((await app.inject({method:'POST',url:'/v1/p07/agent-sessions',headers:headers(),payload:{client_request_id:newId(),skill_release_id:skill.releaseId}})).statusCode).toBe(403);
 expect((await db.admin.query('SELECT subject_cipher_ref FROM p07.platform_identities WHERE id=$1',[identity])).rows[0].subject_cipher_ref).toBe('PURGED');
});
