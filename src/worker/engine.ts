import {scheduleOriginalRefundQuery} from '../platforms/refund-polling.js';
import {scheduleOriginalPaymentQuery} from '../platforms/payment-polling.js';
import {approvedIssueReview} from '../domain/issue-review-service.js';
import {checkSourceSnapshot,sourceSnapshot} from '../domain/source-events.js';
import {assertIndependentEvents,assertEventReadings} from '../validation/source-events.js';
import { setTimeout as delay } from 'node:timers/promises';
import type { Database,Transaction } from '../db/database.js';
import { one,insertRow } from '../db/database.js';
import { assertFence,cleanup,enqueue,type Job } from '../db/queue.js';
import type { Config } from '../shared/config.js';
import type { Contracts,Schema } from '../shared/contracts.js';
import { contentHash,newId,sha256 } from '../shared/crypto.js';
import { AppError,invariant } from '../shared/errors.js';
import { assertPaidPermit } from '../shared/lifecycle.js';
import {RepairFiles,type RepairIntent} from './repair-intents.js';
import {assertRepairConservation,inspectCandidate,repairFeedback,type RepairFeedback} from '../validation/repair.js';
import type { AgentOutput,AgentRuntime } from '../agent/runner.js';
import {schemaChange} from '../validation/schema-change.js';
import {loadSchemaRevision,type SchemaRevision} from '../validation/schema-revision.js';
import { validateAnalysis } from '../agent/protocol.js';
import type { SourceUnit } from '../validation/result.js';
import { validateResult } from '../validation/result.js';
import { freshCandidate } from '../validation/identities.js';
import { assertConfirmedDecisions,type ConfirmedDecision } from '../validation/decisions.js';
import type { Scalar } from '../validation/schema.js';
import type { LocalStore } from '../storage/local-store.js';
import { BUDGET,get,type BindingRow,type ContractRow,type PlanRow,type RunRow,type SessionRow,type SourceRow,type SourceSetRow,type TaskRow } from '../domain/models.js';
import type { CommerceService } from '../domain/commerce-service.js';
import {expireIdleSession,settleUnfulfilledOrder} from '../domain/order-expiry.js';
import { Publisher } from './publication.js';
import {StorageReclaimer} from './storage-reclaimer.js';
import { RuntimeCleaner } from './cleanup.js';
import type { PaymentService } from '../platforms/payments.js';
import { DeletionWorker } from './deletion.js';
import {assertSameExecution,frozenComputeLimit,readExecutionSnapshot,type ExecutionSnapshot} from '../shared/execution.js';
import {appendProgress,recordToolObservation} from './observations.js';
import {Checkpoints,type Checkpoint,type CheckpointRef,type CheckpointScope} from './checkpoints.js';
import {assertHostBudget,reserveHostBudget,settleHostBudget,settleLostHostBudgets,type HostBudget} from './host-budget.js';

interface Context {session:SessionRow;task:TaskRow|null;sources:SourceRow[];set:SourceSetRow|null;run:RunRow|null;
 contract:ContractRow|null;plan:PlanRow|null;binding:BindingRow|null;executionSnapshot:ExecutionSnapshot;attemptId:string;turnId:string;turnOrdinal:number;hostBudget?:HostBudget;repair?:RepairIntent;checkpoint?:Checkpoint;checkpointRef?:CheckpointRef;control:Record<string,unknown>;computeMs?:number;revision?:SchemaRevision;
 permit?:{kind:'PAID';payment_status:'CONFIRMED';order_id:string;contract_id:string;plan_sha256:string;amount_minor:number;amount_unit:string;revoked:boolean};}
interface SavedPlan {protocol:'P07-SAVED-PLAN-1';analysis:unknown;units:SourceUnit[];}

export class WorkerEngine {
 readonly publisher:Publisher;readonly cleaner:RuntimeCleaner;readonly checkpoints:Checkpoints;readonly repairs:RepairFiles;
 constructor(readonly db:Database,readonly config:Config,readonly contracts:Contracts,readonly store:LocalStore,
  readonly runtime:AgentRuntime,readonly commerce:CommerceService,private readonly reportError?:(error:unknown)=>void,
  private readonly payments?:PaymentService){this.publisher=new Publisher(db,store);this.cleaner=new RuntimeCleaner(db,store,runtime);this.checkpoints=new Checkpoints(store);this.repairs=new RepairFiles(store);}
 private report(error:unknown):void{try{this.reportError?.(error);}catch{/* Diagnostics cannot block durable failure handling. */}}
 async claim(worker:string):Promise<Job|null>{return (await this.db.pool.query<Job>('SELECT * FROM p07.claim_job($1,60)',[worker])).rows[0]??null;}
 private async locked<T>(tx:Transaction,job:Job,action:(session:SessionRow,task:TaskRow|null)=>Promise<T>):Promise<T>{
  const initial=await get<SessionRow>(tx,'agent_sessions',job.payload.session_id!);
  const task=initial.task_id?await get<TaskRow>(tx,'tasks',initial.task_id,true):null;
  const session=await get<SessionRow>(tx,'agent_sessions',initial.id,true);await assertFence(tx,job);return action(session,task);
 }
 async process(job:Job,shutdown:AbortSignal):Promise<void>{
  if(['PAYMENT_QUERY','REFUND','REFUND_QUERY','DELETION'].includes(job.kind)){
   try{if(job.kind==='DELETION')await new DeletionWorker(this.db,this.store).execute(job);
    else{invariant(this.payments,'PAYMENT_NOT_CONFIGURED','资金处理服务尚未配置。',503);await this.payments.process(job);}}
   catch(error){if(error instanceof AppError&&error.code==='WORKER_FENCE_LOST')return;this.report(error);await this.db.withOwner(job.owner_id,async tx=>{await assertFence(tx,job);
    if(job.kind==='DELETION'&&job.attempts>=3){
     await tx.query("UPDATE p07.deletion_requests SET status='PARTIAL_FAILED',remaining_categories='[\"REQUESTED_CONTENT\"]' WHERE id=$1",[job.payload.deletion_id]);
     await tx.query("UPDATE p07.operations SET status='FAILED',error_code='DELETION_PURGE_FAILED',finished_at=now() WHERE id=$1",[job.operation_id]);
    }
    await tx.query("UPDATE p07.jobs SET status=CASE WHEN attempts<3 THEN 'READY' ELSE 'DEAD' END,available_at=now()+interval '30 seconds',lease_owner=NULL,lease_until=NULL,last_error_code=$2 WHERE id=$1",
     [job.id,error instanceof AppError?error.code:'PAYMENT_QUERY_FAILED']);});}return;
  }
  const sessionId=job.payload.session_id;invariant(sessionId,'JOB_SCOPE_MISSING','处理任务缺少会话。',503);
  const lock=await this.db.pool.connect();const key='p07-session:'+sessionId;let acquired=false;
  const controller=new AbortController();let heartbeat:ReturnType<typeof setInterval>|undefined;let beating=false;
  const signal=AbortSignal.any([shutdown,controller.signal]);
  try{
   acquired=(await lock.query<{ok:boolean}>('SELECT pg_try_advisory_lock(hashtextextended($1,0)) ok',[key])).rows[0]!.ok;
   if(!acquired){await this.db.withOwner(job.owner_id,async tx=>{await assertFence(tx,job);await tx.query("UPDATE p07.jobs SET status='READY',lease_owner=NULL,lease_until=NULL,available_at=now()+interval '2 seconds',attempts=greatest(attempts-1,0) WHERE id=$1",[job.id]);});return;}
   heartbeat=setInterval(()=>{if(beating)return;beating=true;
    void this.heartbeat(job).then(ok=>{if(!ok)controller.abort();}).catch(()=>controller.abort()).finally(()=>{beating=false;});},10_000);
   if(job.kind==='CLEANUP'){await this.cleaner.execute(job);await this.refundUndelivered(job);}
   else{
    const recoveryStarted=performance.now();
    const context=await this.begin(job);
     if(!context)return;
    if(context){
     const started=performance.now();let output:AgentOutput|undefined;
     try{
      if(context.run&&context.checkpoint)context.hostBudget=await this.db.withOwner(job.owner_id,tx=>reserveHostBudget(tx,job,context.contract!.id,context.run!.id,recoveryStarted));
      let saved:SavedPlan|null=null;
      if(context.plan?.content_ref)saved=JSON.parse((await this.store.read(context.plan.content_ref)).toString('utf8')) as SavedPlan;
      const loadedRepair=context.repair?await this.repairs.load(context.repair,{owner_id:job.owner_id,session_id:sessionId,run_id:context.run!.id,
        binding_sha256:context.binding!.content_sha256,contract_sha256:context.contract!.contract_sha256,runtime_sha256:contentHash(context.executionSnapshot)}):null;
       const control={...context.control,previous_analysis:saved?.analysis??null,...(loadedRepair?{repair:loadedRepair.control}:{}),
       ...(context.revision?{adjustment:{...(context.revision.request as object),requested_schema:context.revision.requested_schema}}:{}),
       ...(context.permit?{paid_permit:context.permit,schema:context.binding!.content,schema_sha256:context.binding!.content_sha256,
        confirmed_plan:context.plan!.summary}:{}),};
      if(context.checkpointRef){
        const recovered=await this.checkpoints.verify(context.checkpointRef,{owner_id:job.owner_id,session_id:sessionId,thread_id:context.session.codex_thread_id,
         runtime_sha256:contentHash(context.executionSnapshot),fence:job.fence,job_id:job.id,scope:this.checkpointScope(job,context,control)});
        output=recovered.output;context.checkpoint=recovered.checkpoint;
       }else output=await this.runtime.run({sessionId,phase:job.kind as 'BOOTSTRAP'|'ANALYZE'|'ADJUST'|'BATCH'|'REPAIR',threadId:context.session.codex_thread_id,
       sources:context.sources,control,units:saved?.units??[],signal,budgetMs:context.computeMs,executionSnapshot:context.executionSnapshot,
       onProgress:async code=>{await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async session=>{
        invariant(session.cleanup_status==='NOT_REQUESTED'&&!['CLOSED','CANCELED','FAILED','RELEASING_RUNTIME'].includes(session.status),'SESSION_REVOKED','会话授权已撤销。',409);
        await appendProgress(tx,job.owner_id,context.turnId,code);
       }));},
       onToolObservation:async event=>{await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async session=>{
        invariant(session.cleanup_status==='NOT_REQUESTED'&&!['CLOSED','CANCELED','FAILED','RELEASING_RUNTIME'].includes(session.status),'SESSION_REVOKED','会话授权已撤销。',409);
        await recordToolObservation(tx,job.owner_id,context.turnId,event);
       }));},
       onThread:async threadId=>{await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async session=>{
        invariant(!['CLOSED','CANCELED','RELEASING_RUNTIME'].includes(session.status),'SESSION_REVOKED','会话授权已撤销。',409);
        invariant(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(threadId)&&(!session.codex_thread_id||session.codex_thread_id===threadId)
         &&(!context.session.codex_thread_id||context.session.codex_thread_id===threadId),'CHECKPOINT_THREAD_MISMATCH','本任务续作不能改绑其他线程。',503);
        await tx.query('UPDATE p07.agent_sessions SET codex_thread_id=$2 WHERE id=$1',[sessionId,threadId]);}));}});
      if(!context.checkpoint){
       await this.db.withOwner(job.owner_id,tx=>assertFence(tx,job));await this.runtime.stop(sessionId);
       const hostStarted=performance.now();await this.saveCheckpoint(job,context,control,output,hostStarted-started,hostStarted);
      }
      if(context.hostBudget)assertHostBudget(context.hostBudget);
       if(job.kind==='BOOTSTRAP')await this.bootstrap(job,context,output);
      else if(job.kind==='ANALYZE'||job.kind==='ADJUST')await this.analysis(job,context,output);
      else if(job.kind==='BATCH'||job.kind==='REPAIR'){
       const sourceIds=new Set(context.sources.filter(s=>s.role==='SOURCE').map(s=>s.id));
       const units=output.units.filter(u=>sourceIds.has(u.source_id));
       invariant(saved&&contentHash(saved.units.filter(u=>sourceIds.has(u.source_id)).map(u=>({id:u.unit_id,source_id:u.source_id,hash:u.sha256})))===contentHash(units.map(u=>({id:u.unit_id,source_id:u.source_id,hash:u.sha256}))),
        'SOURCE_ANALYSIS_CHANGED','批量处理的资料计量与确认时不同。',422);
       const decisions=(context.control.confirmed_decisions??[]) as ConfirmedDecision[];
       assertConfirmedDecisions(this.contracts,output.data,decisions,units);
       const approved=new Map<string,Scalar>(decisions.filter(d=>d.action==='USER_VALUE').map(d=>[d.record_id+':'+d.field_id,d.user_value!]));
       if(loadedRepair)assertRepairConservation(this.contracts,loadedRepair.original,output.data,loadedRepair.feedback);
        const report=inspectCandidate(this.contracts,context.binding!.content,units,output.data,approved,context.plan!.estimated_records);
        if(loadedRepair)invariant(report.quality==='PASSED','REPAIR_NOT_ACCEPTED','修复未通过再次独立验收，不能继续自动修复或交付。',422);
        const feedback=job.kind==='BATCH'?repairFeedback(this.contracts,output.data,report,{session_id:sessionId,run_id:context.run!.id,
         source_turn_id:context.turnId,source_checkpoint_id:context.checkpoint!.id,binding_sha256:context.binding!.content_sha256,
         contract_sha256:context.contract!.contract_sha256,runtime_sha256:contentHash(context.executionSnapshot)}):null;
        if(feedback){await this.scheduleRepair(job,context,feedback,output.data);return;}
        const resumed=await this.publisher.resume(context.session,context.run!);
        if(resumed){await this.publisher.publish(job,context.session,context.run!,context.contract!,context.binding!,context.sources,resumed,
          async tx=>{await settleHostBudget(tx,job,context.hostBudget!,true);await this.completeRepair(tx,context);});
         await this.finishTurn(job,context,context.checkpoint!.elapsed_ms);await this.done(job);return;}
        const remapped=freshCandidate(this.contracts,output.data,approved);
       const validated=validateResult(this.contracts,context.binding!.content,units,remapped.candidate,remapped.userValues,context.plan!.estimated_records);
       assertIndependentEvents(context.sources,validated);
       const receipt=await this.publisher.prepare(job,context.session,context.run!,context.contract!,context.plan!,context.binding!,validated,context.attemptId,context.executionSnapshot.model);
       await this.publisher.publish(job,context.session,context.run!,context.contract!,context.binding!,context.sources,receipt,async tx=>{invariant(context.hostBudget,'COMPUTE_BUDGET_EXCEEDED','缺少原Host发布预算。',429);
         await settleHostBudget(tx,job,context.hostBudget,true);await this.completeRepair(tx,context);});
      }else invariant(false,'JOB_KIND_UNSUPPORTED','处理任务类型不受支持。',503);
      await this.finishTurn(job,context,context.checkpoint?.elapsed_ms??performance.now()-started,output.usage);
     }catch(error){await this.finishTurn(job,context,context.checkpoint?.elapsed_ms??performance.now()-started,output?.usage,true).catch(()=>undefined);throw error;}
    }
   }
   await this.done(job);
  }catch(error){this.report(error);await this.failed(job,error).catch(e=>this.report(e));}
  finally{if(heartbeat)clearInterval(heartbeat);controller.abort();
   if(acquired){await this.runtime.stop(sessionId).catch(()=>undefined);await lock.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[key]).catch(()=>undefined);}lock.release();}
 }
 private async heartbeat(job:Job):Promise<boolean>{return this.db.withOwner(job.owner_id,async tx=>{
  const alive=await tx.query(`UPDATE p07.jobs SET lease_until=clock_timestamp()+interval '60 seconds'
   WHERE id=$1 AND lease_owner=$2 AND fence=$3 AND status='LEASED' AND lease_until>clock_timestamp() RETURNING id`,[job.id,job.lease_owner,job.fence]);
  if(!alive.rowCount)return false;
  if(job.kind==='CLEANUP')return true;
  const session=await get<SessionRow>(tx,'agent_sessions',job.payload.session_id!);
  if(session.run_id&&!await one(tx,`SELECT g.id FROM p07.runs r JOIN p07.entitlement_grants g ON g.id=r.grant_id JOIN p07.orders o ON o.id=g.order_id
   WHERE r.id=$1 AND g.revoked_at IS NULL AND NOT o.reconciliation_required AND o.payment_status='CONFIRMED' AND o.refunded_minor+o.refund_reserved_minor=0`,[session.run_id]))return false;
  return !['CANCELED','FAILED','INITIALIZATION_FAILED','CLOSED'].includes(session.status)&&session.cleanup_status==='NOT_REQUESTED';
 });}
 private async begin(job:Job):Promise<Context|null>{
  // Stop stale descendants before a new fenced turn, including recovery after a crashed worker.
  await this.db.withOwner(job.owner_id,tx=>assertFence(tx,job));
  await this.runtime.stop(job.payload.session_id!);
  const actualRuntime=await this.runtime.snapshot();
  const prior=await this.db.withOwner(job.owner_id,async tx=>{
   const session=await get<SessionRow>(tx,'agent_sessions',job.payload.session_id!);
   const jobState=await one<{status:string}>(tx,'SELECT status FROM p07.jobs WHERE id=$1',[job.id]);
   const operation=job.operation_id?await one<{status:string}>(tx,'SELECT status FROM p07.operations WHERE id=$1',[job.operation_id]):null;
   const refs=(await tx.query<CheckpointRef>('SELECT c.id,c.manifest_ref,c.manifest_sha256,c.input_sha256,c.turn_id,c.fence,c.task_epoch,c.binding_sha256 FROM p07.agent_checkpoints c JOIN p07.agent_turns t ON t.id=c.turn_id AND t.owner_id=c.owner_id WHERE c.session_id=$1 ORDER BY t.ordinal DESC,c.created_at DESC LIMIT 1',[session.id])).rows;
   return {session,ref:refs[0]??null,finished:jobState?.status==='DONE'||operation?.status==='SUCCEEDED'};
  });
  if(prior.finished){await this.db.withOwner(job.owner_id,async tx=>{await assertFence(tx,job);await tx.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE id=$1",[job.id]);});return null;}
  if(['CLOSED','RELEASING_RUNTIME','CANCELED','FAILED','INITIALIZATION_FAILED'].includes(prior.session.status)){
   await this.db.withOwner(job.owner_id,async tx=>{await assertFence(tx,job);await tx.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE id=$1",[job.id]);});return null;
  }
  const revision=job.kind==='ADJUST'?await loadSchemaRevision(this.store,this.contracts,job,prior.session.id):undefined;
  let previous:Checkpoint|undefined;
  if(prior.session.codex_thread_id){
   invariant(prior.ref,'CHECKPOINT_UNAVAILABLE','原线程缺少可靠文件检查点，不能自动重跑或恢复。',503);
   previous=(await this.checkpoints.verify(prior.ref,{owner_id:job.owner_id,session_id:prior.session.id,thread_id:prior.session.codex_thread_id,
    runtime_sha256:contentHash(actualRuntime),fence:job.fence,job_id:job.id})).checkpoint;
  }else invariant(!prior.ref,'CHECKPOINT_SCOPE_MISMATCH','检查点与原线程状态不一致。',503);
  return this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async(session,task)=>{
   if(['CLOSED','RELEASING_RUNTIME','CANCELED','FAILED','INITIALIZATION_FAILED'].includes(session.status))return null;
   invariant(session.skill_manifest_sha256===this.runtime.skill.manifestHash,'SKILL_RELEASE_CHANGED','会话绑定的完整技能版本当前不可用。',503);
   const executionSnapshot=assertSameExecution(session.versions.runtime,actualRuntime);
   invariant(session.codex_thread_id===prior.session.codex_thread_id,'CHECKPOINT_SCOPE_MISMATCH','检查点核对期间线程状态变化。',503);
   const replay=previous?.scope.job_id===job.id?previous:undefined;
   const previousTurn=await one<{id:string;status:string;attempt_id:string;fence:number}>(tx,'SELECT id,status,attempt_id,fence FROM p07.agent_turns WHERE job_id=$1 ORDER BY ordinal DESC LIMIT 1 FOR UPDATE',[job.id]);
   if(replay)invariant(previousTurn?.id===replay.turn_id&&previousTurn.status==='COMPLETED'&&previousTurn.attempt_id===replay.attempt_id&&previousTurn.fence===replay.fence,
    'CHECKPOINT_SCOPE_MISMATCH','检查点缺少匹配的原作业已完成turn。',503);
   invariant(!previousTurn||replay,'CHECKPOINT_UNAVAILABLE','本作业存在未封存执行，不能盲目重新调用模型。',503);
   const batch=job.kind==='BATCH'||job.kind==='REPAIR';
   invariant(job.kind==='BOOTSTRAP'?session.status==='INITIALIZING':batch?['BATCH_QUEUED','BATCH_RUNNING','PERSISTING_RESULTS'].includes(session.status):session.status==='ANALYZING',
    'JOB_PHASE_INVALID','任务阶段已改变。',409);
   const set=task?.current_source_set_id?await get<SourceSetRow>(tx,'source_sets',task.current_source_set_id):null;
   const sources=set?(await tx.query<SourceRow>(`SELECT s.* FROM p07.source_set_items i JOIN p07.source_files s ON s.id=i.source_id AND s.owner_id=i.owner_id
    WHERE i.source_set_id=$1 AND i.included AND i.role=s.role AND i.source_sha256=s.content_sha256 ORDER BY i.ordinal`,[set.id])).rows:[];
   if(task&&set)checkSourceSnapshot(set,sources,task.id,session.id);
   const run=batch?await get<RunRow>(tx,'runs',job.run_id!,true):null;
   const contract=run?await get<ContractRow>(tx,'processing_contracts',run.contract_id):null;
   const plan=contract?await get<PlanRow>(tx,'execution_plans',contract.confirmed_plan_id):task&&set?
    await one<PlanRow>(tx,'SELECT * FROM p07.execution_plans WHERE task_id=$1 AND source_set_id=$2 ORDER BY version DESC LIMIT 1',[task.id,set.id])??null:null;
   if(revision){const base=await one<{content_sha256:string;plan_id:string}>(tx,'SELECT content_sha256,plan_id FROM p07.schema_proposals WHERE id=$1 AND task_id=$2',[revision.base_proposal.proposal_id,task?.id]);invariant(base?.content_sha256===revision.base_content_sha256&&base.plan_id===plan?.id&&task?.goal===revision.after_goal&&task.goal_version===revision.after_goal_version&&set?.id===revision.source_set_id&&set.content_sha256===revision.source_set_sha256,'ADJUSTMENT_RECEIPT_MISMATCH','原调整与任务、目标或资料版本不符。',409);}
   const binding=contract?await get<BindingRow>(tx,'schema_bindings',contract.schema_binding_id):null;
    let repair:RepairIntent|undefined;
    if(job.kind==='REPAIR'){
     repair=await one<RepairIntent>(tx,'SELECT * FROM p07.repair_intents WHERE repair_job_id=$1 FOR UPDATE',[job.id]);
     invariant(repair&&run&&contract&&binding&&repair.run_id===run.id&&repair.session_id===session.id&&!repair.purged_at
      &&['PENDING','RUNNING'].includes(repair.status)&&repair.binding_sha256===binding.content_sha256&&repair.contract_sha256===contract.contract_sha256
      &&repair.runtime_sha256===contentHash(executionSnapshot)&&!!previous&&(replay||previous.id===repair.source_checkpoint_id),
      'REPAIR_SCOPE_CHANGED','修复缺少匹配原候选、原合同与检查点的可信意图。',503);
     await tx.query("UPDATE p07.repair_intents SET status='RUNNING' WHERE id=$1 AND status='PENDING'",[repair.id]);repair.status='RUNNING';
    }
   const attemptId=replay?.attempt_id??newId(),turnId=replay?.turn_id??newId();let permit:Context['permit'],computeMs:number|undefined;
   if(run&&contract&&plan){
    invariant(set&&contract.source_set_id===set.id&&plan.source_set_id===set.id&&plan.source_set_sha256===set.content_sha256,
     'SOURCE_SNAPSHOT_MISMATCH','实付方案与当前来源范围不符。',409);
    const budgetRoot=contract.budget_contract_id??contract.id;
    const rootContract=await get<ContractRow>(tx,'processing_contracts',budgetRoot,true);
    assertSameExecution(contract.runtime_snapshot,executionSnapshot);
    assertSameExecution(rootContract.runtime_snapshot,executionSnapshot);
    const computeLimit=Math.min(frozenComputeLimit(rootContract),frozenComputeLimit(contract));
    const paid=await one<{order_id:string;payment_status:'CONFIRMED';amount_minor:number;amount_unit:string;kind:'PAID';revoked_at:Date|null}>(tx,
     `SELECT o.id order_id,o.payment_status,o.amount_minor,o.amount_unit,g.kind,g.revoked_at FROM p07.entitlement_grants g
      JOIN p07.orders o ON o.id=g.order_id AND o.owner_id=g.owner_id WHERE g.id=$1 AND NOT o.reconciliation_required AND o.refunded_minor+o.refund_reserved_minor=0
      AND(g.expires_at IS NULL OR g.expires_at>now()) FOR UPDATE OF o,g`,[run.grant_id]);
    permit=paid?{kind:paid.kind,payment_status:paid.payment_status,order_id:paid.order_id,contract_id:contract.id,plan_sha256:plan.plan_sha256,
     amount_minor:paid.amount_minor,amount_unit:paid.amount_unit,revoked:!!paid.revoked_at}:undefined;
    assertPaidPermit(permit??null,contract.id,plan.plan_sha256);
    invariant(!run.cancel_requested_at&&['QUEUED','RUNNING'].includes(run.execution_status)&&task?.epoch===run.epoch,'RUN_REVOKED','本次生产已停止。',409);
    if(replay)await settleLostHostBudgets(tx,job,budgetRoot,run.id);
    const budget=await one<{spent:number}>(tx,`SELECT coalesce(sum(CASE WHEN kind IN('RESERVE','CONSUME') THEN compute_ms ELSE -compute_ms END),0)::bigint spent
     FROM p07.run_budget_events WHERE contract_id=$1`,[budgetRoot]);
    if(replay){
      const entries=(await tx.query<{kind:string;compute_ms:number}>("SELECT kind,compute_ms FROM p07.run_budget_events WHERE contract_id=$1 AND run_id=$2 AND attempt_id=$3",[budgetRoot,run.id,replay.attempt_id])).rows;
      const kinds=new Map(entries.map(e=>[e.kind,e.compute_ms]));
      invariant(entries.length===3&&kinds.size===3&&kinds.get('RESERVE')===replay.budget_reserved_ms&&kinds.get('RELEASE')===replay.budget_reserved_ms
       &&kinds.get('CONSUME')===Math.min(replay.elapsed_ms,replay.budget_reserved_ms)&&replay.budget_reserved_ms<=computeLimit&&(budget?.spent??0)<=computeLimit,
       'CHECKPOINT_BUDGET_MISMATCH','检查点与原预算预留或结算不符，禁止重置。',503);
     }
     computeMs=replay?replay.budget_reserved_ms:Math.max(0,computeLimit-(budget?.spent??0));
    invariant(replay||session.status==='PERSISTING_RESULTS'||(budget?.spent??0)<computeLimit,'COMPUTE_BUDGET_EXCEEDED','本合同的处理预算已耗尽。',429);
    if(session.status==='BATCH_QUEUED')await tx.query("UPDATE p07.agent_sessions SET status='BATCH_RUNNING' WHERE id=$1",[session.id]);
    await tx.query("UPDATE p07.runs SET execution_status='RUNNING',current_stage=$2,version=version+1 WHERE id=$1",[run.id,job.kind==='REPAIR'?'AGENT_REPAIR':'AGENT_BATCH']);
    if(!replay)await insertRow(tx,'stage_attempts',{id:attemptId,owner_id:job.owner_id,run_id:run.id,job_id:job.id,stage:job.kind==='REPAIR'?'AGENT_REPAIR':'AGENT_BATCH',attempt_no:job.attempts,fence:job.fence,
     input_sha256:contentHash({contract:contract.contract_sha256,plan:plan.plan_sha256}),status:'RUNNING',versions:{runtime:executionSnapshot,skill:session.skill_manifest_sha256},started_at:new Date()});
    if(!replay)await insertRow(tx,'run_budget_events',{id:newId(),owner_id:job.owner_id,contract_id:budgetRoot,run_id:run.id,attempt_id:attemptId,
     event_key:'reserve:'+attemptId,kind:'RESERVE',compute_ms:session.status==='PERSISTING_RESULTS'?0:computeMs});
   }
   if(!replay)await tx.query("UPDATE p07.agent_tool_invocations SET status='UNKNOWN' WHERE status='RUNNING' AND turn_id IN(SELECT id FROM p07.agent_turns WHERE session_id=$1 AND status IN('QUEUED','RUNNING'))",[session.id]);
   if(!replay)await tx.query("UPDATE p07.agent_turns SET status='INTERRUPTED',finished_at=now() WHERE session_id=$1 AND status IN('QUEUED','RUNNING')",[session.id]);
   const ordinal=replay?.turn_ordinal??(await one<{n:number}>(tx,'SELECT coalesce(max(ordinal),0)+1 n FROM p07.agent_turns WHERE session_id=$1',[session.id]))!.n;
   if(task)await this.commerce.tasks.processingConsent(tx);
   const confirmedDecisions=task?(await tx.query(`SELECT d.action,d.evidence_id,d.user_value,d.note,pd->>'record_id' record_id,pd->>'field_id' field_id
    FROM p07.revision_intents ri JOIN p07.decision_batches b ON b.id=ri.batch_id JOIN p07.decision_previews p ON p.id=b.preview_id
    CROSS JOIN LATERAL jsonb_array_elements(p.decisions) pd JOIN p07.decisions d ON d.batch_id=b.id AND d.issue_id=(pd->>'issue_id')::uuid WHERE ri.task_id=$1`,[task.id])).rows:[];
   const provenance=new Map<string,{evidence_id:string;excerpt:string}[]>();
   for(const decision of confirmedDecisions.filter(d=>d.action==='CHOOSE_EVIDENCE')){
    const evidence=await one<{excerpt_object_key:string;excerpt_sha256:string}>(tx,'SELECT excerpt_object_key,excerpt_sha256 FROM p07.evidence WHERE id=$1',[decision.evidence_id]);
    invariant(evidence?.excerpt_object_key,'PARENT_EVIDENCE_UNAVAILABLE','用户选定的来源摘录已不可用。',409);
    if(!provenance.has(evidence.excerpt_object_key))provenance.set(evidence.excerpt_object_key,(await this.store.read(evidence.excerpt_object_key)).toString('utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line)));
    const selected=provenance.get(evidence.excerpt_object_key)!.find(e=>e.evidence_id===decision.evidence_id);
    invariant(selected&&contentHash(selected.excerpt)===evidence.excerpt_sha256,'PARENT_EVIDENCE_UNAVAILABLE','来源摘录完整性校验失败。',503);decision.selected_excerpt=selected.excerpt;
   }
   const review=task?await approvedIssueReview(tx,task.id,session.id):null;
   const control={analysis_scope:'FULL_SUBMITTED_SCOPE',mode:task?.mode??null,goal:task?.goal??null,
    ...(sources.some(s=>s.duplicate_of)?{independent_events:{sources:sourceSnapshot(sources.filter(s=>s.role==='SOURCE')).map(({source_id,duplicate_relation})=>({source_id,duplicate_relation:duplicate_relation??null})),
     instruction:'Each INDEPENDENT_EVENT is an explicit separate occurrence. Read each source_id fully. Do not collapse equal bytes or mix separate occurrences in one record. Preserve field evidence for each occurrence. Never invent distinguishing values or suppress identity conflicts.'}}:{}),
    schema:task?.standard_definition??null,source_set_sha256:set?.content_sha256??null,limits:contract?.budget_snapshot??BUDGET,runtime_snapshot:executionSnapshot,confirmed_decisions:confirmedDecisions,confirmed_issue_review:review?{protocol:'P07-ISSUE-REVIEW-CONTROL-1',request:review.request,original_scope:review.scope,original_issue_resolved:false,may_change_facts:false,may_relax_rules:false,requires_full_reanalysis:true}:null,
    revision_note:confirmedDecisions.length?'父结果是本次新提交资料；保留父记录的候选本地标识以匹配用户决定，Host 发布时重新编号。原件已清理，仅能分析本次实际输入。':null};
   if(!replay)await insertRow(tx,'agent_turns',{id:turnId,owner_id:job.owner_id,session_id:session.id,ordinal,job_id:job.id,attempt_id:attemptId,fence:job.fence,
    input_sha256:contentHash(control),status:'RUNNING',started_at:new Date()});
   if(!replay)await appendProgress(tx,job.owner_id,turnId,'TURN_STARTED');
   if(!replay)await insertRow(tx,'audit_events',{id:newId(),owner_id:job.owner_id,actor_kind:'WORKER',actor_ref:contentHash(job.lease_owner),
    action:'AGENT_TURN_STARTED',resource_kind:'SESSION',resource_id:session.id,request_id:job.operation_id??job.id,
    details:{turn_id:turnId,job_id:job.id,run_id:run?.id??null,phase:job.kind,fence:job.fence,runtime_sha256:contentHash(executionSnapshot)}});
   await tx.query('UPDATE p07.agent_sessions SET active_job_id=$2,last_turn_ordinal=$3 WHERE id=$1',[session.id,job.id,ordinal]);
   return {session,task,sources,set,run,contract,plan,binding,executionSnapshot,attemptId,turnId,turnOrdinal:ordinal,control,computeMs,...(revision?{revision}:{}),...(repair?{repair}:{}),...(replay?{checkpoint:replay,checkpointRef:prior.ref!}:{}),...(permit?{permit}:{})};
  }));
 }
 private async bootstrap(job:Job,ctx:Context,out:AgentOutput){await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async session=>{
  invariant(session.status==='INITIALIZING'&&out.receipt.skill_manifest_sha256===session.skill_manifest_sha256,'BOOTSTRAP_INVALID','会话初始化回执不符。',503);
  await tx.query("UPDATE p07.agent_workspaces SET status='READY',isolation_receipt=$2 WHERE id=$1",[session.workspace_id,out.isolationReceipt]);
  await tx.query("UPDATE p07.agent_sessions SET status='READY_FOR_INPUT',preload_receipt=$2,idle_expires_at=now()+make_interval(secs=>$3) WHERE id=$1",[session.id,out.receipt,readExecutionSnapshot(session.versions.runtime).idle_seconds]);
  await tx.query("UPDATE p07.operations SET status='SUCCEEDED',resource_ref=$2,finished_at=now() WHERE id=$1",[job.operation_id,{id:session.id,kind:'SESSION'}]);
 }));}
 private async analysis(job:Job,ctx:Context,out:AgentOutput){
  const factIds=new Set(ctx.sources.filter(s=>s.role==='SOURCE').map(s=>s.id));const units=out.units.filter(u=>factIds.has(u.source_id));
  assertEventReadings(ctx.sources,units);
  const requested=ctx.revision?.requested_schema;
  const analysis=validateAnalysis(this.contracts,out.data,units,requested??(job.kind==='ADJUST'?null:ctx.task!.standard_definition));
  const contentRef=`sessions/${ctx.session.id}/control/plan-${job.id}-${job.fence}.json`;
  const saved:SavedPlan={protocol:'P07-SAVED-PLAN-1',analysis,units:out.units};await this.store.write(contentRef,Buffer.from(JSON.stringify(saved)));
  await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async(session,task)=>{
   invariant(session.status==='ANALYZING'&&task?.current_source_set_id===ctx.set!.id&&task.goal_version===ctx.task!.goal_version,'ANALYSIS_STALE','资料或目标已改变。',409);
   if(job.kind==='ADJUST'&&task.mode==='PROVIDED')await tx.query('UPDATE p07.tasks SET standard_definition=$2 WHERE id=$1',[task.id,analysis.schema]);
   const previous=ctx.revision?{content:ctx.revision.base_proposal,source_set_id:ctx.revision.source_set_id,plan_id:ctx.plan!.id}:await one<{content:Schema['Proposal'];source_set_id:string;plan_id:string}>(tx,'SELECT content,source_set_id,plan_id FROM p07.schema_proposals WHERE task_id=$1 ORDER BY version DESC LIMIT 1',[task.id]);
   let changePreview:Schema['ChangePreview']|null=null;
   if(previous){const beforeSet=await get<SourceSetRow>(tx,'source_sets',previous.source_set_id),beforePlan=await get<PlanRow>(tx,'execution_plans',previous.plan_id);
    changePreview=schemaChange(previous.content,analysis.schema,analysis.preview_records,{before_goal:ctx.revision?ctx.revision.before_goal:task.goal,after_goal:task.goal,before_goal_version:ctx.revision?.before_goal_version??previous.content.goal_version,after_goal_version:task.goal_version,before_source_set_sha256:beforeSet.content_sha256,after_source_set_sha256:ctx.set!.content_sha256,before_estimated_records:beforePlan.estimated_records,after_estimated_records:analysis.estimated_records});this.contracts.validate('ChangePreview',changePreview,true);
   }
   const version=(await one<{n:number}>(tx,'SELECT coalesce(max(version),0)+1 n FROM p07.execution_plans WHERE session_id=$1',[session.id]))!.n;
   const proposalVersion=(await one<{n:number}>(tx,'SELECT coalesce(max(version),0)+1 n FROM p07.schema_proposals WHERE task_id=$1',[task.id]))!.n;
   const planId=newId(),proposalId=newId();const summary={strategy_summary:analysis.strategy_summary,limitations:analysis.limitations,preview_record_count:analysis.preview_records.length};
   const planHash=contentHash({source_set_sha256:ctx.set!.content_sha256,schema:analysis.schema,skill_sha256:session.skill_manifest_sha256,
    summary,goal_version:task.goal_version,goal:task.goal,change_sha256:changePreview?.schema_change?.sha256??null,estimated_records:analysis.estimated_records,coverage:analysis.coverage});
   await insertRow(tx,'execution_plans',{id:planId,owner_id:job.owner_id,session_id:session.id,task_id:task.id,version,status:'DRAFT',plan_sha256:planHash,
    source_set_sha256:ctx.set!.content_sha256,skill_manifest_sha256:session.skill_manifest_sha256,content_ref:contentRef,summary,
    estimated_records:analysis.estimated_records,measured_units:units.length,source_set_id:ctx.set!.id,goal_version:task.goal_version});
   const proposal:Schema['Proposal']={proposal_id:proposalId,version:proposalVersion,status:'FULL_DRAFT',source_set_version:ctx.set!.version,goal_version:task.goal_version,
    schema:analysis.schema,suggestions:analysis.suggestions,coverage:analysis.coverage,preview_is_sample:true,preview_records:analysis.preview_records,
    unmapped_important:analysis.unmapped_important,change_preview:changePreview};this.contracts.validate('Proposal',proposal,true);
   await insertRow(tx,'schema_proposals',{id:proposalId,owner_id:job.owner_id,task_id:task.id,source_set_id:ctx.set!.id,goal_version:task.goal_version,
    version:proposalVersion,status:'FULL_DRAFT',content:proposal,coverage:analysis.coverage,unmapped:JSON.stringify(analysis.unmapped_important),content_sha256:contentHash(proposal),plan_id:planId,base_proposal_id:changePreview?.schema_change?.base_proposal_id??null,change_sha256:changePreview?.schema_change?.sha256??null});
   const preflight=await one<{id:string}>(tx,'SELECT id FROM p07.preflights WHERE task_id=$1 AND operation_id=$2',[task.id,job.operation_id]);
   const report:Schema['PreflightReport']={preflight_id:preflight?.id??newId(),status:'SUCCEEDED',source_set_version:ctx.set!.version,goal_version:task.goal_version,
    processing_units:units.length,readability:ctx.sources.map(s=>{const scoped=out.units.filter(u=>u.source_id===s.id);return {source_id:s.id,
     status:scoped.every(u=>u.readability==='READABLE')?'READABLE':scoped.every(u=>u.readability==='UNREADABLE')?'UNREADABLE':'PARTIAL',limitations:[...new Set(scoped.flatMap(u=>u.limitations))]};}),
    coverage:analysis.coverage,limits:BUDGET,blocking_reasons:[],current_proposal_id:proposalId,session_id:session.id,analysis_scope:'FULL_SUBMITTED_SCOPE',batch_allowed:false};
   this.contracts.validate('PreflightReport',report,true);
   if(preflight)await tx.query("UPDATE p07.preflights SET status='SUCCEEDED',semantic_units_used=$2,report=$3 WHERE id=$1",[preflight.id,units.length,report]);
   else await insertRow(tx,'preflights',{id:report.preflight_id,owner_id:job.owner_id,task_id:task.id,source_set_id:ctx.set!.id,goal_version:task.goal_version,
    status:'SUCCEEDED',semantic_units_used:units.length,report,operation_id:job.operation_id,agent_session_id:session.id});
   await tx.query('UPDATE p07.tasks SET current_plan_id=$2,version=version+1,updated_at=now() WHERE id=$1',[task.id,planId]);
   await tx.query("UPDATE p07.agent_sessions SET status='WAITING_CONFIRMATION',idle_expires_at=now()+make_interval(secs=>$2) WHERE id=$1",[session.id,readExecutionSnapshot(session.versions.runtime).idle_seconds]);
   await tx.query("UPDATE p07.operations SET status='SUCCEEDED',resource_ref=$2,finished_at=now() WHERE id=$1",[job.operation_id,{id:proposalId,kind:'PROPOSAL'}]);
  }));
 }
 private async scheduleRepair(job:Job,ctx:Context,feedback:RepairFeedback,original:unknown){
  invariant(job.kind==='BATCH'&&ctx.run&&ctx.binding&&ctx.contract&&ctx.checkpoint&&ctx.hostBudget,'REPAIR_NOT_ALLOWED','当前阶段不能自动修复。',409);
  const files=await this.repairs.stage(feedback,original);
  await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async(session,task)=>{
   invariant(session.status==='BATCH_RUNNING'&&session.cleanup_status==='NOT_REQUESTED'&&session.codex_thread_id===ctx.checkpoint!.thread_id
    &&task?.epoch===ctx.task!.epoch&&!task.deleted_at&&task.current_source_set_id===ctx.set!.id,'REPAIR_SCOPE_CHANGED','修复排队时原任务授权或范围已改变。',409);
   const run=await get<RunRow>(tx,'runs',ctx.run!.id,true);
   invariant(run.execution_status==='RUNNING'&&!run.cancel_requested_at,'RUN_REVOKED','原生产已停止，不能修复。',409);
   await this.commerce.tasks.processingConsent(tx);
   const paid=await one(tx,"SELECT g.id FROM p07.entitlement_grants g JOIN p07.orders o ON o.id=g.order_id AND o.owner_id=g.owner_id WHERE g.id=$1 AND g.kind='PAID' AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now()) AND o.payment_status='CONFIRMED' AND NOT o.reconciliation_required AND o.refunded_minor+o.refund_reserved_minor=0 FOR UPDATE OF o,g",[run.grant_id]);
   invariant(paid,'PAYMENT_REQUIRED','原实付权益已撤销，不能修复。',403);
   const previous=await one(tx,'SELECT id FROM p07.repair_intents WHERE run_id=$1',[run.id]);
   invariant(!previous,'REPAIR_LIMIT_REACHED','本次原Run的自动修复次数已用完。',409);
   await settleHostBudget(tx,job,ctx.hostBudget!,true);
   const repairJob=await enqueue(tx,job.owner_id,'REPAIR','repair:'+run.id,{session_id:session.id},job.operation_id??undefined,run.id);
   await insertRow(tx,'repair_intents',{id:files.id,owner_id:job.owner_id,session_id:session.id,run_id:run.id,
    source_job_id:job.id,repair_job_id:repairJob,source_turn_id:ctx.turnId,source_checkpoint_id:ctx.checkpoint!.id,
    binding_sha256:ctx.binding!.content_sha256,contract_sha256:ctx.contract!.contract_sha256,runtime_sha256:contentHash(ctx.executionSnapshot),
    feedback_ref:files.feedback_ref,feedback_sha256:files.feedback_sha256,original_ref:files.original_ref,original_sha256:files.original_sha256,status:'PENDING'});
   await tx.query("UPDATE p07.stage_attempts SET status='SUCCEEDED',finished_at=now() WHERE id=$1",[ctx.attemptId]);
   await tx.query("UPDATE p07.runs SET current_stage='REPAIR_QUEUED',version=version+1 WHERE id=$1",[run.id]);
   await tx.query('UPDATE p07.agent_sessions SET active_job_id=NULL WHERE id=$1',[session.id]);
   await tx.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE id=$1",[job.id]);
   await insertRow(tx,'audit_events',{id:newId(),owner_id:job.owner_id,actor_kind:'WORKER',actor_ref:contentHash(job.lease_owner),action:'REPAIR_REQUESTED',resource_kind:'RUN',resource_id:run.id,
    request_id:job.operation_id??job.id,details:{repair_id:files.id,source_turn_id:ctx.turnId,repair_job_id:repairJob,feedback_sha256:files.feedback_sha256}});
  }));
 }
 private async completeRepair(tx:Transaction,ctx:Context){
  if(!ctx.repair)return;
  const updated=await tx.query("UPDATE p07.repair_intents SET status='SUCCEEDED',finished_at=now() WHERE id=$1 AND run_id=$2 AND status='RUNNING' AND purged_at IS NULL RETURNING id",[ctx.repair.id,ctx.run!.id]);
  invariant(updated.rowCount===1,'REPAIR_STATE_CHANGED','原修复授权已变化，不能发布。',409);
 }
 private checkpointScope(job:Job,ctx:Context,control:Record<string,unknown>):CheckpointScope {
  return {owner_id:job.owner_id,session_id:ctx.session.id,task_id:ctx.task?.id??null,job_id:job.id,
   operation_id:job.operation_id,run_id:ctx.run?.id??null,phase:job.kind as CheckpointScope['phase'],
   task_epoch:ctx.task?.epoch??null,goal_version:ctx.task?.goal_version??null,
   source_set_sha256:ctx.set?.content_sha256??null,binding_sha256:ctx.binding?.content_sha256??null,
   contract_sha256:ctx.contract?.contract_sha256??null,control_sha256:sha256(JSON.stringify(control)),
   runtime_sha256:contentHash(ctx.executionSnapshot)};
 }
 private async settleBudget(tx:Transaction,job:Job,ctx:Context,elapsed:number,usage:unknown={}){
  if(!ctx.run)return;
  const root=ctx.contract?.budget_contract_id??ctx.run.contract_id;
  await get<ContractRow>(tx,'processing_contracts',root,true);
  const reservation=await one<{compute_ms:number}>(tx,"SELECT compute_ms FROM p07.run_budget_events WHERE event_key=$1 AND contract_id=$2 AND run_id=$3 AND attempt_id=$4 AND kind='RESERVE'",['reserve:'+ctx.attemptId,root,ctx.run.id,ctx.attemptId]);
  invariant(reservation&&Number.isSafeInteger(reservation.compute_ms)&&reservation.compute_ms>=0,'CHECKPOINT_BUDGET_MISMATCH','原作业缺少有效预算预留，不能补造或重置。',503);
  const spent=Math.min(Math.max(0,Math.ceil(elapsed)),reservation.compute_ms);
  for(const [prefix,kind,amount]of [['release:','RELEASE',reservation.compute_ms],['consume:','CONSUME',spent]] as const){
   const key=prefix+ctx.attemptId;
   const old=await one<{kind:string;compute_ms:number;run_id:string;attempt_id:string}>(tx,'SELECT kind,compute_ms,run_id,attempt_id FROM p07.run_budget_events WHERE contract_id=$1 AND event_key=$2',[root,key]);
   if(old){invariant(old.kind===kind&&old.compute_ms===amount&&old.run_id===ctx.run.id&&old.attempt_id===ctx.attemptId,'CHECKPOINT_BUDGET_MISMATCH','原预算结算与检查点不符。',503);continue;}
   await insertRow(tx,'run_budget_events',{id:newId(),owner_id:job.owner_id,contract_id:root,run_id:ctx.run.id,
    attempt_id:ctx.attemptId,event_key:key,kind,compute_ms:amount,...(kind==='CONSUME'?{usage:usage??{}}:{})});
  }
 }
 private async saveCheckpoint(job:Job,ctx:Context,control:Record<string,unknown>,output:AgentOutput,elapsed:number,hostStarted:number){
  invariant(output.receipt?.bootstrap_completed===true&&output.receipt.host_composition_verified===true&&output.receipt.loaded_file_count>0
   &&output.receipt.skill_manifest_sha256===ctx.executionSnapshot.skill_manifest_sha256&&output.receipt.context_sha256===ctx.executionSnapshot.skill_context_sha256,
   'CHECKPOINT_RECEIPT_INVALID','原线程缺少绑定运行快照的完整技能回执。',503);
  const scope=this.checkpointScope(job,ctx,control);
  const saved=await this.checkpoints.capture(scope,{id:ctx.turnId,attempt_id:ctx.attemptId,ordinal:ctx.turnOrdinal,fence:job.fence},output,elapsed,ctx.computeMs??0,
   ctx.sources.map(s=>({key:s.object_key,bytes:s.byte_count,sha256:s.content_sha256})));
  const hostBudget=await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async(session,task)=>{
   invariant(!['CLOSED','CANCELED','FAILED','RELEASING_RUNTIME','INITIALIZATION_FAILED'].includes(session.status)&&session.cleanup_status==='NOT_REQUESTED'
    &&(task?.epoch??null)===scope.task_epoch&&(task?.goal_version??null)===scope.goal_version&&(task?.current_source_set_id??null)===(ctx.set?.id??null),
    'CHECKPOINT_INPUT_CHANGED','检查点登记时任务范围或授权已改变。',409);
   invariant((!session.codex_thread_id||session.codex_thread_id===output.threadId)&&(!ctx.session.codex_thread_id||ctx.session.codex_thread_id===output.threadId),'CHECKPOINT_THREAD_MISMATCH','模型回执不属于原线程。',503);
   const turn=await one<{status:string;job_id:string;fence:number;attempt_id:string}>(tx,'SELECT status,job_id,fence,attempt_id FROM p07.agent_turns WHERE id=$1 FOR UPDATE',[ctx.turnId]);
   invariant(turn?.status==='RUNNING'&&turn.job_id===job.id&&turn.fence===job.fence&&turn.attempt_id===ctx.attemptId,'CHECKPOINT_SCOPE_MISMATCH','检查点登记不属于原执行代次。',503);
   await this.settleBudget(tx,job,ctx,saved.checkpoint.elapsed_ms,output.usage);
   await insertRow(tx,'agent_checkpoints',{id:saved.ref.id,owner_id:job.owner_id,session_id:ctx.session.id,turn_id:ctx.turnId,
    input_sha256:saved.ref.input_sha256,binding_sha256:saved.ref.binding_sha256,manifest_ref:saved.ref.manifest_ref,
    manifest_sha256:saved.ref.manifest_sha256,budget_snapshot:{protocol:'P07-CHECKPOINT-BUDGET-1',reserved_ms:saved.checkpoint.budget_reserved_ms,elapsed_ms:saved.checkpoint.elapsed_ms,runtime_sha256:scope.runtime_sha256},
    task_epoch:saved.ref.task_epoch,fence:job.fence});
   await tx.query('UPDATE p07.agent_sessions SET codex_thread_id=$2 WHERE id=$1',[ctx.session.id,output.threadId]);
   await appendProgress(tx,job.owner_id,ctx.turnId,'TURN_COMPLETED');
   await tx.query('UPDATE p07.agent_turns SET status=\'COMPLETED\',usage=$2,finished_at=now() WHERE id=$1',[ctx.turnId,output.usage]);
   await insertRow(tx,'audit_events',{id:newId(),owner_id:job.owner_id,actor_kind:'WORKER',actor_ref:contentHash(job.lease_owner),action:'AGENT_TURN_COMPLETED',resource_kind:'SESSION',resource_id:ctx.session.id,
    request_id:job.operation_id??job.id,details:{turn_id:ctx.turnId,job_id:job.id,run_id:ctx.run?.id??null,phase:job.kind,fence:job.fence,checkpoint_id:saved.ref.id}});
   if(ctx.run)return reserveHostBudget(tx,job,ctx.contract!.id,ctx.run.id,hostStarted);
   return undefined;
  }));
  ctx.checkpoint=saved.checkpoint;ctx.checkpointRef=saved.ref;if(hostBudget)ctx.hostBudget=hostBudget;
 }
 private async finishTurn(job:Job,ctx:Context,elapsed:number,usage:unknown={},failed=false){
  await this.db.withOwner(job.owner_id,async tx=>{
   await assertFence(tx,job);
   if(ctx.hostBudget)await settleHostBudget(tx,job,ctx.hostBudget,!failed);
   const turn=await one<{status:string}>(tx,'SELECT status FROM p07.agent_turns WHERE id=$1 FOR UPDATE',[ctx.turnId]);
   if(turn?.status==='COMPLETED'){
    if(ctx.run&&!failed)await tx.query("UPDATE p07.stage_attempts SET status='SUCCEEDED',finished_at=now() WHERE id=$1",[ctx.attemptId]);
    return;
   }
   if(turn?.status==='FAILED')return;
   await appendProgress(tx,job.owner_id,ctx.turnId,failed?'TURN_FAILED':'TURN_COMPLETED');
   await tx.query("UPDATE p07.agent_tool_invocations SET status='UNKNOWN' WHERE turn_id=$1 AND status='RUNNING'",[ctx.turnId]);
   await tx.query('UPDATE p07.agent_turns SET status=$2,usage=$3,finished_at=now() WHERE id=$1',[ctx.turnId,failed?'FAILED':'COMPLETED',usage??{}]);
   await insertRow(tx,'audit_events',{id:newId(),owner_id:job.owner_id,actor_kind:'WORKER',actor_ref:contentHash(job.lease_owner),
    action:failed?'AGENT_TURN_FAILED':'AGENT_TURN_COMPLETED',resource_kind:'SESSION',resource_id:ctx.session.id,request_id:job.operation_id??job.id,
    details:{turn_id:ctx.turnId,job_id:job.id,run_id:ctx.run?.id??null,phase:job.kind,fence:job.fence}});
   await this.settleBudget(tx,job,ctx,elapsed,usage);
   if(ctx.run)await tx.query('UPDATE p07.stage_attempts SET status=$2,finished_at=now() WHERE id=$1',[ctx.attemptId,failed?'FAILED':'SUCCEEDED']);
  });
 }
 private async done(job:Job){await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async session=>{
  await tx.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE id=$1",[job.id]);
  await tx.query('UPDATE p07.agent_sessions SET active_job_id=NULL WHERE id=$1 AND active_job_id=$2',[session.id,job.id]);}));}
 private async failed(job:Job,error:unknown){
  const code=error instanceof AppError?error.code:'PROCESSING_FAILED';
   const transient=(error instanceof AppError&&error.retryable)||['EIO','EBUSY','ENOSPC','ETIMEDOUT','ECONNRESET','57P01','08006'].includes((error as {code?:string})?.code??'');
  if(code==='WORKER_FENCE_LOST')return;
  await this.db.withOwner(job.owner_id,tx=>this.locked(tx,job,async(session,task)=>{
   const completed=job.operation_id?await one<{status:string}>(tx,'SELECT status FROM p07.operations WHERE id=$1',[job.operation_id]):null;
   if(completed?.status==='SUCCEEDED'&&job.kind!=='CLEANUP'){
    await tx.query("UPDATE p07.jobs SET status='DONE',lease_owner=NULL,lease_until=NULL WHERE id=$1",[job.id]);return;
   }
   if(job.kind==='CLEANUP'){
    await tx.query("UPDATE p07.agent_sessions SET cleanup_status='FAILED' WHERE id=$1",[session.id]);
    await tx.query("UPDATE p07.runtime_cleanup_jobs SET status='FAILED',last_error_code=$2 WHERE session_id=$1",[session.id,code]);
    await tx.query(`UPDATE p07.jobs SET status=CASE WHEN attempts<100 THEN 'READY' ELSE 'DEAD' END,available_at=now()+interval '30 seconds',
     lease_owner=NULL,lease_until=NULL,last_error_code=$2 WHERE id=$1`,[job.id,code]);return;
   }
   const sealed=await one(tx,"SELECT c.id FROM p07.agent_checkpoints c JOIN p07.agent_turns t ON t.id=c.turn_id AND t.owner_id=c.owner_id WHERE c.session_id=$1 AND t.job_id=$2 AND t.status='COMPLETED'",[session.id,job.id]);
   if(sealed&&transient&&job.attempts<2&&['INITIALIZING','ANALYZING','BATCH_RUNNING','PERSISTING_RESULTS'].includes(session.status)){
    await tx.query("UPDATE p07.jobs SET status='READY',available_at=now()+interval '3 seconds',lease_owner=NULL,lease_until=NULL,last_error_code=$2 WHERE id=$1",[job.id,code]);return;
   }
   if(!['CLOSED','RELEASING_RUNTIME','CANCELED','FAILED','INITIALIZATION_FAILED'].includes(session.status))
    await tx.query('UPDATE p07.agent_sessions SET status=$2 WHERE id=$1',[session.id,session.status==='INITIALIZING'?'INITIALIZATION_FAILED':
     ['READY_FOR_INPUT','WAITING_CONFIRMATION','QUOTABLE','AWAITING_PAYMENT'].includes(session.status)?'CANCELED':'FAILED']);
   if(job.kind==='REPAIR')await tx.query("UPDATE p07.repair_intents SET status='FAILED',finished_at=now() WHERE repair_job_id=$1 AND status IN('PENDING','RUNNING')",[job.id]);
   if(job.run_id)await tx.query("UPDATE p07.runs SET execution_status='FAILED',finished_at=now(),version=version+1 WHERE id=$1 AND execution_status IN('QUEUED','RUNNING')",[job.run_id]);
   await tx.query("UPDATE p07.preflights SET status='FAILED',report='{}' WHERE operation_id=$1 AND status<>'SUCCEEDED'",[job.operation_id]);
   await tx.query("UPDATE p07.operations SET status='FAILED',error_code=$2,finished_at=now() WHERE id=$1 AND status='PENDING'",[job.operation_id,code]);
   await tx.query("UPDATE p07.jobs SET status='DEAD',lease_owner=NULL,lease_until=NULL,last_error_code=$2 WHERE id=$1",[job.id,code]);
   if(session.status!=='CLOSED')await cleanup(tx,job.owner_id,session);
  }));
  await this.refundUndelivered(job);
 }
 private async refundUndelivered(job:Job){await this.db.withOwner(job.owner_id,async tx=>{
  const initial=await get<SessionRow>(tx,'agent_sessions',job.payload.session_id!);if(!initial.task_id)return;
  await get<TaskRow>(tx,'tasks',initial.task_id,true);await get<SessionRow>(tx,'agent_sessions',initial.id,true);
  const orders=(await tx.query<{id:string;provider:'ALIPAY'|'DOUYIN';app_alias:string}>('SELECT o.id,o.provider,o.app_alias FROM p07.orders o JOIN p07.processing_contracts c ON c.id=o.contract_id AND c.owner_id=o.owner_id WHERE c.task_id=$1 AND o.payment_status=\'CONFIRMED\' ORDER BY o.id',[initial.task_id])).rows;
  for(const order of orders)await settleUnfulfilledOrder(this.commerce,tx,{owner:job.owner_id,identity:'',provider:order.provider,appAlias:order.app_alias},order.id,'本次会话未产出可领取的完整结果，退回原订单剩余金额。');
 });}
 async run(signal:AbortSignal,worker='worker-'+newId()):Promise<void>{
  let maintained=0;
  while(!signal.aborted){
   if(Date.now()-maintained>15_000){await this.maintain();maintained=Date.now();}
   const job=await this.claim(worker);if(job)await this.process(job,signal);else await delay(500,undefined,{signal}).catch(()=>undefined);
  }
 }
 async maintain():Promise<void>{
  try{await new StorageReclaimer(this.db,this.store,this.runtime).maintain(error=>this.report(error));}catch(error){this.report(error);}
  const candidates=(await this.db.pool.query<{kind:string;owner_id:string;resource_id:string}>('SELECT * FROM p07.maintenance_candidates()')).rows;
  for(const candidate of candidates)await this.db.withOwner(candidate.owner_id,async tx=>{
   if(candidate.kind==='PAYMENT_QUERY'){await scheduleOriginalPaymentQuery(tx,candidate.owner_id,candidate.resource_id);return;}
   if(candidate.kind==='REFUND_QUERY'){await scheduleOriginalRefundQuery(tx,candidate.owner_id,candidate.resource_id);return;}
   await enqueue(tx,candidate.owner_id,candidate.kind,`poll:${candidate.kind}:${candidate.resource_id}:${Math.floor(Date.now()/30_000)}`,
    candidate.kind==='PAYMENT_QUERY'?{order_id:candidate.resource_id}:{refund_id:candidate.resource_id});
  });
  const expired=(await this.db.pool.query<{owner_id:string;session_id:string}>('SELECT * FROM p07.expired_sessions(20)')).rows;
  for(const item of expired)await this.db.withOwner(item.owner_id,tx=>expireIdleSession(this.commerce,tx,item.owner_id,item.session_id));
  const dead=(await this.db.pool.query<Job>('SELECT * FROM p07.reap_exhausted_jobs()')).rows;
  for(const job of dead){if(!job.payload.session_id)continue;await this.db.withOwner(job.owner_id,async tx=>{
   const initial=await get<SessionRow>(tx,'agent_sessions',job.payload.session_id!);if(initial.task_id)await get<TaskRow>(tx,'tasks',initial.task_id,true);
   const session=await get<SessionRow>(tx,'agent_sessions',initial.id,true);
   const stillDead=await one(tx,"SELECT id FROM p07.jobs WHERE id=$1 AND status='DEAD' AND fence=$2 FOR UPDATE",[job.id,job.fence]);if(!stillDead)return;
   if(job.kind==='CLEANUP'){
    await tx.query("UPDATE p07.agent_sessions SET cleanup_status='FAILED' WHERE id=$1",[session.id]);
    await tx.query("UPDATE p07.runtime_cleanup_jobs SET status='FAILED',last_error_code='LEASE_EXHAUSTED' WHERE session_id=$1",[session.id]);return;}
   if(['CLOSED','RELEASING_RUNTIME'].includes(session.status))return;
   if(!['CANCELED','FAILED','INITIALIZATION_FAILED'].includes(session.status))await tx.query('UPDATE p07.agent_sessions SET status=$2 WHERE id=$1',
    [session.id,session.status==='INITIALIZING'?'INITIALIZATION_FAILED':['ANALYZING','BATCH_QUEUED','BATCH_RUNNING','PERSISTING_RESULTS','INPUT_RECEIVED'].includes(session.status)?'FAILED':'CANCELED']);
   if(session.run_id)await tx.query("UPDATE p07.runs SET execution_status='FAILED',finished_at=now() WHERE id=$1 AND execution_status IN('QUEUED','RUNNING')",[session.run_id]);
   await tx.query("UPDATE p07.operations SET status='FAILED',error_code='LEASE_EXHAUSTED',finished_at=now() WHERE id=$1 AND status='PENDING'",[job.operation_id]);
   await cleanup(tx,job.owner_id,session);
  });}
 }
}
