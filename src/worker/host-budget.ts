import type {Transaction} from '../db/database.js';
import {one,insertRow} from '../db/database.js';
import {get,type ContractRow} from '../domain/models.js';
import {assertFence,type Job} from '../db/queue.js';
import {frozenComputeLimit} from '../shared/execution.js';
import {newId,contentHash} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
export interface HostBudget {id:string;contract:string;run:string;limit:number;started:number;}
/** A separate active-compute reservation: never hide validation/recovery/export cost behind a completed model turn. */
export async function reserveHostBudget(tx:Transaction,job:Job,contractId:string,runId:string,started:number):Promise<HostBudget>{
 await assertFence(tx,job);const run=await one<{contract_id:string}>(tx,'SELECT contract_id FROM p07.runs WHERE id=$1',[runId]);
 invariant(job.run_id===runId&&run?.contract_id===contractId,'CHECKPOINT_BUDGET_MISMATCH','Host阶段不属于原作业Run或合同。',503);
 const contract=await get<ContractRow>(tx,'processing_contracts',contractId),rootId=contract.budget_contract_id??contract.id;
 const root=await get<ContractRow>(tx,'processing_contracts',rootId,true),limit=Math.min(frozenComputeLimit(root),frozenComputeLimit(contract));
 const spent=(await one<{n:number}>(tx,"SELECT coalesce(sum(CASE WHEN kind IN('RESERVE','CONSUME') THEN compute_ms ELSE -compute_ms END),0)::bigint n FROM p07.run_budget_events WHERE contract_id=$1",[rootId]))!.n;
 invariant(Number.isSafeInteger(spent)&&spent>=0&&spent<limit,'COMPUTE_BUDGET_EXCEEDED','原合同剩余预算不足以完成验收和恢复。',429);
 const elapsedBeforeReservation=Math.ceil(performance.now()-started);
 invariant(Number.isFinite(started)&&Number.isSafeInteger(elapsedBeforeReservation)&&elapsedBeforeReservation>=0,'CHECKPOINT_BUDGET_MISMATCH','Host计算起点无效。',503);
 const id=newId(),remaining=limit-spent;
 const attempt=(await one<{n:number}>(tx,"SELECT coalesce(max(attempt_no),0)+1 n FROM p07.stage_attempts WHERE run_id=$1 AND stage='HOST_FINALIZE'",[runId]))!.n;
 await insertRow(tx,'stage_attempts',{id,owner_id:job.owner_id,run_id:runId,job_id:job.id,stage:'HOST_FINALIZE',attempt_no:attempt,fence:job.fence,
  input_sha256:contentHash({contract:contract.contract_sha256,job:job.id}),status:'RUNNING',versions:{runtime:contract.runtime_snapshot},started_at:new Date()});
 await tx.query('UPDATE p07.stage_attempts SET started_at=clock_timestamp()-make_interval(secs=>$2::double precision/1000) WHERE id=$1',[id,elapsedBeforeReservation]);
 await insertRow(tx,'run_budget_events',{id:newId(),owner_id:job.owner_id,contract_id:rootId,run_id:runId,attempt_id:id,event_key:'reserve:'+id,kind:'RESERVE',compute_ms:remaining});
 return {id,contract:rootId,run:runId,limit:remaining,started};
}
export function assertHostBudget(budget:HostBudget){
 const elapsed=Math.ceil(performance.now()-budget.started);
 invariant(Number.isSafeInteger(budget.limit)&&budget.limit>0&&budget.limit<=900000&&Number.isFinite(budget.started)&&elapsed>=0&&elapsed<=budget.limit,'COMPUTE_BUDGET_EXCEEDED','原合同累计验收和恢复预算已耗尽。',429);
}
/** Invoke inside result publication transaction; a rollback must roll back budget settlement too. */
export async function settleHostBudget(tx:Transaction,job:Job,budget:HostBudget,succeeded:boolean){
 await assertFence(tx,job);await get<ContractRow>(tx,'processing_contracts',budget.contract,true);
 const reserved=await one<{compute_ms:number}>(tx,"SELECT compute_ms FROM p07.run_budget_events WHERE contract_id=$1 AND event_key=$2 AND attempt_id=$3 AND kind='RESERVE'",[budget.contract,'reserve:'+budget.id,budget.id]);
 invariant(reserved?.compute_ms===budget.limit,'CHECKPOINT_BUDGET_MISMATCH','Host阶段缺少原预算预留。',503);
 const old=await one<{compute_ms:number}>(tx,"SELECT compute_ms FROM p07.run_budget_events WHERE contract_id=$1 AND event_key=$2 AND kind='CONSUME'",[budget.contract,'consume:'+budget.id]);
 if(old){invariant(old.compute_ms<=budget.limit,'CHECKPOINT_BUDGET_MISMATCH','Host预算终态不符。',503);return;}
 if(succeeded)assertHostBudget(budget);
 const elapsed=Math.min(budget.limit,Math.max(0,Math.ceil(performance.now()-budget.started)));
 for(const [prefix,kind,amount]of [['release:','RELEASE',budget.limit],['consume:','CONSUME',elapsed]] as const)
  await insertRow(tx,'run_budget_events',{id:newId(),owner_id:job.owner_id,contract_id:budget.contract,run_id:budget.run,attempt_id:budget.id,event_key:prefix+budget.id,kind,compute_ms:amount,usage:{phase:'HOST_FINALIZE'}});
 await tx.query('UPDATE p07.stage_attempts SET status=$2,finished_at=now() WHERE id=$1',[budget.id,succeeded?'SUCCEEDED':'FAILED']);
}

/** Only a new fenced owner, after stopping the old process tree, may conservatively settle an abandoned Host stage. */
export async function settleLostHostBudgets(tx:Transaction,job:Job,rootId:string,runId:string){
 await assertFence(tx,job);await get<ContractRow>(tx,'processing_contracts',rootId,true);
 const old=(await tx.query<{id:string;fence:number;reserved:number;elapsed:number}>(
  "SELECT a.id,a.fence,b.compute_ms reserved,CASE WHEN clock_timestamp()<a.started_at THEN b.compute_ms ELSE least(b.compute_ms,ceil(extract(epoch FROM (clock_timestamp()-a.started_at))*1000)) END::bigint elapsed FROM p07.stage_attempts a JOIN p07.run_budget_events b ON b.attempt_id=a.id AND b.contract_id=$1 AND b.kind='RESERVE' AND b.event_key='reserve:'||a.id::text WHERE a.run_id=$2 AND a.job_id=$3 AND a.stage='HOST_FINALIZE' AND a.status='RUNNING' FOR UPDATE OF a",[rootId,runId,job.id])).rows;
 for(const stage of old){
  invariant(stage.fence<job.fence&&Number.isSafeInteger(stage.reserved)&&stage.reserved>=0&&stage.reserved<=900000&&Number.isSafeInteger(stage.elapsed)&&stage.elapsed>=0&&stage.elapsed<=stage.reserved,'CHECKPOINT_BUDGET_MISMATCH','旧Host阶段未完成可靠交接，不能释放预留。',503);
  const terminal=await one(tx,"SELECT id FROM p07.run_budget_events WHERE attempt_id=$1 AND kind IN('RELEASE','CONSUME')",[stage.id]);
  invariant(!terminal,'CHECKPOINT_BUDGET_MISMATCH','旧Host阶段存在不完整终态，不能补造结算。',503);
  for(const [prefix,kind,amount]of [['release:','RELEASE',stage.reserved],['consume:','CONSUME',stage.elapsed]] as const)
   await insertRow(tx,'run_budget_events',{id:newId(),owner_id:job.owner_id,contract_id:rootId,run_id:runId,attempt_id:stage.id,event_key:prefix+stage.id,kind,compute_ms:amount,estimated:true,usage:{phase:'HOST_FINALIZE',basis:'LOST_STAGE_WALL_UPPER_BOUND'}});
  await tx.query("UPDATE p07.stage_attempts SET status='LOST',finished_at=now(),error_code='WORKER_FENCE_LOST' WHERE id=$1",[stage.id]);
 }
}
