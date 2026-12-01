import {describe,expect,it} from 'vitest';
import {observedTools,type ToolObservation,toolObservationSchema} from '../../src/agent/observations.js';
import type {BrokerTools} from '../../src/agent/broker.js';
import {AppError,publicError} from '../../src/shared/errors.js';
import {newId,sha256} from '../../src/shared/crypto.js';
import {progressDataSchema,publicErrorEnvelopeSchema} from '../../src/shared/progress.js';
const definitions=[{name:'read_source',description:'synthetic',inputSchema:{type:'object'}}];

describe('bounded content-free tool observations',()=>{
 it('commits keyed start/terminal metadata without bodies or keys',async()=>{
  const events:ToolObservation[]=[],secret='SYNTHETIC PRIVATE BODY';
  const original:BrokerTools={definitions,call:async()=>({text:secret,box:[0.1,0.5]})};
  const tool=observedTools(original,async e=>{events.push(e);},'per-turn-private-key');
  expect(await tool.call('read_source',{source_id:secret})).toEqual({text:secret,box:[0.1,0.5]});await tool.settle();
  expect(events.map(e=>e.status)).toEqual(['RUNNING','SUCCEEDED']);expect(events[0]!.call_key).toBe(events[1]!.call_key);
  expect(events[0]!.arguments_sha256).not.toBe(sha256(JSON.stringify({source_id:secret})));
  expect(JSON.stringify(events)).not.toContain(secret);expect(JSON.stringify(events)).not.toContain('private-key');
  const second:ToolObservation[]=[];const other=observedTools(original,async e=>{second.push(e);},'another-key');
  await other.call('read_source',{source_id:secret});await other.settle();expect(second[0]!.arguments_sha256).not.toBe(events[0]!.arguments_sha256);
 });
 it('never executes without a committed start record',async()=>{
  let calls=0;const tool=observedTools({definitions,call:async()=>{calls++;return {}; }},async()=>{throw new Error('private diagnostic');},'key');
  await expect(tool.call('read_source',{})).rejects.toMatchObject({code:'TOOL_OBSERVATION_UNAVAILABLE'});expect(calls).toBe(0);
  await expect(tool.settle()).rejects.toMatchObject({code:'TOOL_OBSERVATION_UNAVAILABLE'});
 });
 it('refuses success if terminal metadata cannot be committed',async()=>{
  const tool=observedTools({definitions,call:async()=>({value:'private'})},async e=>{if(e.status!=='RUNNING')throw new Error('write failed');},'key');
  await expect(tool.call('read_source',{})).rejects.toMatchObject({code:'TOOL_OBSERVATION_UNAVAILABLE'});
  await expect(tool.settle()).rejects.toMatchObject({code:'TOOL_OBSERVATION_UNAVAILABLE'});
 });
 it('records failures without exception text',async()=>{
  const events:ToolObservation[]=[];const tool=observedTools({definitions,call:async()=>{throw new Error('private source path');}},async e=>{events.push(e);},'key');
  await expect(tool.call('read_source',{})).rejects.toThrow('private source path');await tool.settle();
  expect(events.map(e=>e.status)).toEqual(['RUNNING','FAILED']);expect(events[1]).toMatchObject({result_sha256:null,result_bytes:0});expect(JSON.stringify(events)).not.toContain('private source path');
 });
 it('settles accepted calls before sealing and rejects late calls',async()=>{
  let finish!:(value:unknown)=>void;const pending=new Promise(resolve=>{finish=resolve;});const events:ToolObservation[]=[];
  const tool=observedTools({definitions,call:async()=>pending},async e=>{events.push(e);},'key');
  const call=tool.call('read_source',{});let sealed=false;const settled=tool.settle().then(()=>{sealed=true;});
  await Promise.resolve();expect(sealed).toBe(false);finish({ok:true});await call;await settled;expect(events.at(-1)!.status).toBe('SUCCEEDED');
  await expect(tool.call('read_source',{})).rejects.toMatchObject({code:'TOOL_OBSERVATION_CLOSED'});
 });
 it('caps calls and sizes instead of truncating records',async()=>{
  const events:ToolObservation[]=[];const tool=observedTools({definitions,call:async()=>({ok:true})},async e=>{events.push(e);},'key',1);
  await tool.call('read_source',{});await expect(tool.call('read_source',{})).rejects.toMatchObject({code:'AGENT_TOOL_BUDGET'});await expect(tool.settle()).rejects.toMatchObject({code:'AGENT_TOOL_BUDGET'});expect(events).toHaveLength(2);
  const big=observedTools({definitions,call:async()=>({})},async()=>{},'key');await expect(big.call('read_source',{text:'x'.repeat(16001)})).rejects.toMatchObject({code:'AGENT_TOOL_INPUT_LIMIT'});await expect(big.settle()).rejects.toMatchObject({code:'AGENT_TOOL_INPUT_LIMIT'});
  const outputEvents:ToolObservation[]=[];const output=observedTools({definitions,call:async()=>({text:'x'.repeat(8_000_001)})},async e=>{outputEvents.push(e);},'key');
  await expect(output.call('read_source',{})).rejects.toMatchObject({code:'AGENT_TOOL_OUTPUT_LIMIT'});await expect(output.settle()).rejects.toMatchObject({code:'AGENT_TOOL_OUTPUT_LIMIT'});expect(outputEvents.at(-1)!.status).toBe('FAILED');
 });
 it('signals fatal budget failure once and prevents any later underlying call or delivery',async()=>{
  let aborted=0,calls=0;const tool=observedTools({definitions,call:async()=>{calls++;return {};}},async()=>{},'key',1,()=>{aborted++;});
  await tool.call('read_source',{});await expect(tool.call('read_source',{})).rejects.toMatchObject({code:'AGENT_TOOL_BUDGET'});
  await expect(tool.call('read_source',{})).rejects.toMatchObject({code:'TOOL_OBSERVATION_CLOSED'});await expect(tool.settle()).rejects.toMatchObject({code:'AGENT_TOOL_BUDGET'});expect(aborted).toBe(1);expect(calls).toBe(1);
 });
 it('rejects arbitrary tools, body fields and inconsistent terminal states',async()=>{
  const tool=observedTools({definitions,call:async()=>({})},async()=>{},'key');await expect(tool.call('shell',{})).rejects.toMatchObject({code:'AGENT_TOOL_FORBIDDEN'});await tool.settle();
  const event={protocol:'P07-TOOL-OBSERVATION-1',call_key:newId(),tool_name:'read_source',arguments_sha256:'a'.repeat(64),status:'RUNNING',result_sha256:null,argument_bytes:2,result_bytes:0,elapsed_ms:0};
  expect(toolObservationSchema.safeParse({...event,body:'private'}).success).toBe(false);expect(toolObservationSchema.safeParse({...event,status:'SUCCEEDED'}).success).toBe(false);
 });
});

describe('safe additive error transport',()=>{
 it('bounds public progress and accepts safe partial conflict versions without inventing missing fields',()=>{
  const body={protocol:'P07-SESSION-PROGRESS-1',session_id:newId(),status:'CLOSED',items:[{turn_ordinal:1,sequence:0,kind:'READING',public_summary_code:'READING',created_at:new Date().toISOString()}],next:null};
  expect(progressDataSchema.safeParse(body).success).toBe(true);expect(progressDataSchema.safeParse({...body,items:[{...body.items[0],kind:'PRIVATE_BODY'}]}).success).toBe(false);expect(progressDataSchema.safeParse({...body,items:[{...body.items[0],private_event_ref:'path'}]}).success).toBe(false);
  expect(publicErrorEnvelopeSchema.safeParse({request_id:newId(),error:publicError(new AppError('VERSION_CONFLICT',409,'比较当前版本。',{current_versions:{task_version:8}}))}).success).toBe(true);
 });
 it('keeps only known exact versions and UUID operations',()=>{
  const operation=newId(),error=publicError(new AppError('VERSION_CONFLICT',409,'请重新读取。',{operation_id:operation,current_versions:{task_version:3,version:2,template_version:4,secret:'x',run_version:'5',goal_version:-1,source_set_version:Infinity},body:'SYNTHETIC_SECRET'}));
  expect(error).toEqual({code:'VERSION_CONFLICT',message:'请重新读取。',retryable:false,operation_id:operation,current_versions:{task_version:3,version:2,template_version:4}});expect(JSON.stringify(error)).not.toContain('SYNTHETIC_SECRET');
 });
 it('drops unknown details, source-key paths, invalid IDs and diagnostic contents',()=>{
  const error=publicError(new AppError('INVALID_REQUEST',400,'提交无效。',{operation_id:'https://secret.invalid/?key=x',violations:[{path:'/role',rule:'enum'},{path:'/fields/0/label',rule:'type'},{path:'/secretCustomerName',rule:'type'},{path:'/text/https:secret',rule:'format'},{path:'/text',rule:'private'}],sql:'select private',password:'secret'}));
  expect(error.operation_id).toBeUndefined();expect(error.details).toEqual([{field:'/role',code:'INVALID_VALUE',message:'该字段不符合当前请求合同。'},{field:'/fields/0/label',code:'INVALID_VALUE',message:'该字段不符合当前请求合同。'}]);
  expect(JSON.stringify(error)).not.toContain('private');expect(JSON.stringify(error)).not.toContain('secret');
 });
});
