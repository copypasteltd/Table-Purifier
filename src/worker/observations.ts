import type {Transaction} from '../db/database.js';
import {insertRow,one} from '../db/database.js';
import {newId,contentHash} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import {toolObservationSchema,type ToolObservation} from '../agent/observations.js';
import {PROGRESS_CODES,type ProgressCode} from '../shared/progress.js';
export type {ProgressCode} from '../shared/progress.js';
const CODES=new Set<ProgressCode>(PROGRESS_CODES);
async function lockTurn(tx:Transaction,owner:string,turn:string){
 const row=await one<{status:string}>(tx,'SELECT status FROM p07.agent_turns WHERE id=$1 AND owner_id=$2 FOR UPDATE',[turn,owner]);
 invariant(row?.status==='RUNNING','AGENT_TURN_REVOKED','本次处理记录已关闭。',409);
}
/** Caller checks the original job fence; the turn lock serializes event producers. */
export async function appendProgress(tx:Transaction,owner:string,turn:string,code:ProgressCode){
 invariant(CODES.has(code),'PROGRESS_CODE_INVALID','处理进度代码无效。',503);await lockTurn(tx,owner,turn);
 const next=(await one<{n:number}>(tx,'SELECT coalesce(max(sequence),-1)+1 n FROM p07.agent_events WHERE turn_id=$1 AND owner_id=$2',[turn,owner]))!.n;
 invariant(Number.isSafeInteger(next)&&next<2048,'AGENT_EVENT_BUDGET','本次进度事件超过受限预算。',429);
 await insertRow(tx,'agent_events',{id:newId(),owner_id:owner,turn_id:turn,sequence:next,kind:code,public_summary_code:code,private_event_ref:null});
 return next;
}
export async function recordToolObservation(tx:Transaction,owner:string,turn:string,input:ToolObservation){
 const event=toolObservationSchema.parse(input);await lockTurn(tx,owner,turn);
 const old=await one<{status:string;tool_name:string;arguments_sha256:string;result_sha256:string|null;usage:unknown}>(tx,
  'SELECT status,tool_name,arguments_sha256,result_sha256,usage FROM p07.agent_tool_invocations WHERE owner_id=$1 AND turn_id=$2 AND call_key=$3 FOR UPDATE',[owner,turn,event.call_key]);
 const usage=event.status==='RUNNING'?{protocol:event.protocol,argument_bytes:event.argument_bytes}:
  {protocol:event.protocol,argument_bytes:event.argument_bytes,result_bytes:event.result_bytes,elapsed_ms:event.elapsed_ms};
 if(old){
  invariant(old.tool_name===event.tool_name&&old.arguments_sha256===event.arguments_sha256,'TOOL_OBSERVATION_MISMATCH','工具记录与原调用不符。',409);
  if(old.status===event.status){invariant(old.result_sha256===event.result_sha256&&contentHash(old.usage)===contentHash(usage),'TOOL_OBSERVATION_MISMATCH','工具重放记录不符。',409);return;}
  invariant(old.status==='RUNNING'&&event.status!=='RUNNING','TOOL_OBSERVATION_MISMATCH','工具终态不能回退或改写。',409);
  await tx.query('UPDATE p07.agent_tool_invocations SET status=$4,result_sha256=$5,usage=$6 WHERE owner_id=$1 AND turn_id=$2 AND call_key=$3',[owner,turn,event.call_key,event.status,event.result_sha256,usage]);
 }else{
  invariant(event.status==='RUNNING','TOOL_OBSERVATION_MISMATCH','工具终态缺少原始调用记录。',409);
  await insertRow(tx,'agent_tool_invocations',{id:newId(),owner_id:owner,turn_id:turn,call_key:event.call_key,tool_name:event.tool_name,
   arguments_sha256:event.arguments_sha256,status:'RUNNING',usage,retry_class:'READ_ONLY_NO_AUTOMATIC_REPLAY'});
 }
 await appendProgress(tx,owner,turn,event.status==='RUNNING'?'TOOL_STARTED':event.status==='SUCCEEDED'?'TOOL_SUCCEEDED':'TOOL_FAILED');
}
