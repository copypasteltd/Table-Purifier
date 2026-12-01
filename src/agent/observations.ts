import {z} from 'zod';
import type {BrokerTools} from './broker.js';
import {hmac,newId} from '../shared/crypto.js';
import {AppError,invariant} from '../shared/errors.js';

export const toolObservationSchema=z.object({protocol:z.literal('P07-TOOL-OBSERVATION-1'),call_key:z.uuid(),
 tool_name:z.enum(['list_sources','read_source','ocr_source']),arguments_sha256:z.string().regex(/^[a-f0-9]{64}$/),
 status:z.enum(['RUNNING','SUCCEEDED','FAILED']),result_sha256:z.string().regex(/^[a-f0-9]{64}$/).nullable(),
 argument_bytes:z.number().int().min(0).max(16000),result_bytes:z.number().int().min(0).max(8_000_000),
 elapsed_ms:z.number().int().min(0).max(900_000)}).strict().refine(e=>e.status==='SUCCEEDED'?e.result_sha256!==null:
 e.result_sha256===null&&e.result_bytes===0&&(e.status!=='RUNNING'||e.elapsed_ms===0),'Invalid observation state');
export type ToolObservation=z.infer<typeof toolObservationSchema>;
export type ObservationSink=(event:ToolObservation)=>Promise<void>;
const TOOL_NAMES=new Set(['list_sources','read_source','ocr_source']);

/** Persist only fixed tool names, per-turn keyed digests and sizes, never bodies. */
export function observedTools(tools:BrokerTools,sink:ObservationSink,key:string,maxCalls=256,onFatal?:()=>void):BrokerTools&{settle():Promise<void>} {
 invariant(Number.isSafeInteger(maxCalls)&&maxCalls>0&&maxCalls<=256&&key.length>0,'TOOL_OBSERVATION_CONFIG_INVALID','工具记录配置无效。',503);
 let calls=0,accepting=true,observationBroken=false,fatal:AppError|undefined;const pending=new Set<Promise<unknown>>();
 const stop=(code:string,message:string,status=429):never=>{fatal=new AppError(code,status,message);accepting=false;onFatal?.();throw fatal;};
 const emit=async(event:ToolObservation)=>{try{await sink(toolObservationSchema.parse(event));}
  catch{observationBroken=true;invariant(false,'TOOL_OBSERVATION_UNAVAILABLE','工具记录暂不可用，已停止本次处理。',503);}};
 const call=async(name:string,args:unknown)=>{
  invariant(accepting&&!observationBroken,'TOOL_OBSERVATION_CLOSED','本次工具记录已关闭。',409);
  if(++calls>maxCalls)stop('AGENT_TOOL_BUDGET','本次工具调用超过受限预算。');
  invariant(TOOL_NAMES.has(name),'AGENT_TOOL_FORBIDDEN','工具不在本次白名单。',422);
  const encoded=JSON.stringify(args??null),bytes=Buffer.byteLength(encoded);if(bytes>16000)stop('AGENT_TOOL_INPUT_LIMIT','工具请求过大。',413);
  const event:ToolObservation={protocol:'P07-TOOL-OBSERVATION-1',call_key:newId(),tool_name:name as ToolObservation['tool_name'],
   arguments_sha256:hmac(key,encoded),status:'RUNNING',result_sha256:null,argument_bytes:bytes,result_bytes:0,elapsed_ms:0};
  await emit(event);const started=performance.now();
  const elapsed=()=>Math.min(900000,Math.max(0,Math.ceil(performance.now()-started)));
  let result:unknown,output:string;
  try{result=await tools.call(name,args);output=JSON.stringify(result??null);
   if(Buffer.byteLength(output)>8_000_000)stop('AGENT_TOOL_OUTPUT_LIMIT','工具结果超过受限预算。',413);}
  catch(error){await emit({...event,status:'FAILED',elapsed_ms:elapsed()});throw error;}
  await emit({...event,status:'SUCCEEDED',result_sha256:hmac(key,output),result_bytes:Buffer.byteLength(output),elapsed_ms:elapsed()});
  return result;
 };
 return {definitions:tools.definitions,call(name,args){const operation=call(name,args);pending.add(operation);
  void operation.then(()=>pending.delete(operation),()=>pending.delete(operation));return operation;},
  async settle(){accepting=false;while(pending.size)await Promise.allSettled([...pending]);
   if(fatal)throw fatal;
   invariant(!observationBroken,'TOOL_OBSERVATION_UNAVAILABLE','工具记录未可靠提交，不能交付本次结果。',503);}
 };
}
