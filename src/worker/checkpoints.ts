import {constants} from 'node:fs';
import {lstat,open,opendir,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,relative,sep} from 'node:path';
import {z} from 'zod';
import type {LocalStore} from '../storage/local-store.js';
import type {AgentOutput} from '../agent/runner.js';
import {contentHash,newId,sha256} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';

const hash=z.string().regex(/^[a-f0-9]{64}$/);
const safePath=z.string().min(1).max(800).refine(p=>p.split('/').every(s=>/^[A-Za-z0-9_.-]{1,200}$/.test(s)&&s!=='.'&&s!=='..'&&!s.endsWith('.')&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)),'Unsafe checkpoint path');
const fileSchema=z.object({path:safePath,kind:z.enum(['DIRECTORY','FILE']),bytes:z.number().int().min(0).max(50_000_000),sha256:hash.nullable(),mode:z.number().int().min(0).max(511)}).strict();
export const checkpointScopeSchema=z.object({owner_id:z.uuid(),session_id:z.uuid(),task_id:z.uuid().nullable(),job_id:z.uuid(),operation_id:z.uuid().nullable(),run_id:z.uuid().nullable(),phase:z.enum(['BOOTSTRAP','ANALYZE','ADJUST','BATCH','REPAIR']),task_epoch:z.number().int().min(0).nullable(),goal_version:z.number().int().positive().nullable(),source_set_sha256:hash.nullable(),binding_sha256:hash.nullable(),contract_sha256:hash.nullable(),control_sha256:hash,runtime_sha256:hash}).strict();
export type CheckpointScope=z.infer<typeof checkpointScopeSchema>;
export const checkpointSchema=z.object({protocol:z.literal('P07-CHECKPOINT-1'),id:z.uuid(),scope:checkpointScopeSchema,
 turn_id:z.uuid(),attempt_id:z.uuid(),turn_ordinal:z.number().int().positive(),fence:z.number().int().positive(),thread_id:z.uuid(),
 completion:z.object({key:safePath,bytes:z.number().int().positive().max(50_000_000),sha256:hash}).strict(),
 elapsed_ms:z.number().int().min(0).max(900_000),budget_reserved_ms:z.number().int().min(0).max(900_000),
 source_objects:z.array(z.object({key:safePath,bytes:z.number().int().min(0).max(20_000_000),sha256:hash}).strict()).max(11),
 files:z.array(fileSchema).max(4000),thread_files:z.array(safePath).min(1).max(20),created_at:z.iso.datetime()}).strict();
export type Checkpoint=z.infer<typeof checkpointSchema>;
export interface CheckpointRef {id:string;manifest_ref:string;manifest_sha256:string;input_sha256:string;turn_id:string;fence:number;task_epoch:number;binding_sha256:string|null;}
const ROOTS=['work','proposal','session'] as const;
const BUDGET={entries:4000,bytes:200_000_000,depth:18};

/** Host must own the session advisory lock and stop all task writers first. */
export async function checkpointInventory(store:LocalStore,sessionId:string){
 z.uuid().parse(sessionId);const base=join(store.root,'sessions',sessionId);
 invariant(await realpath(base)===base,'CHECKPOINT_PATH_UNSAFE','检查点会话目录不能是链接。',503);
 const files:z.infer<typeof fileSchema>[]=[],threadHeaders=new Map<string,string>();let total=0;
 const walk=async(path:string,depth:number):Promise<void>=>{
  invariant(depth<=BUDGET.depth&&files.length<BUDGET.entries,'CHECKPOINT_BUDGET_EXCEEDED','检查点文件范围超过预算，不能截断后恢复。',413);
  const key=relative(base,path).split(sep).join('/');safePath.parse(key);const before=await lstat(path,{bigint:true});
  invariant(!before.isSymbolicLink()&&(before.isDirectory()||before.isFile()),'CHECKPOINT_PATH_UNSAFE','检查点不能包含链接或特殊文件。',503);
  const mode=Number(before.mode&0o777n);
  if(before.isDirectory()){
   files.push({path:key,kind:'DIRECTORY',bytes:0,sha256:null,mode});
   const names:string[]=[],dir=await opendir(path);
   try{for await(const entry of dir){invariant(names.length+files.length<BUDGET.entries,'CHECKPOINT_BUDGET_EXCEEDED','检查点目录项超限，不能截断。',413);names.push(entry.name);}}
   finally{await dir.close().catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ERR_DIR_CLOSED')throw e;});}
   for(const name of names.sort())await walk(join(path,name),depth+1);
   if(process.platform!=='win32'){const handle=await open(path,'r');try{await handle.sync();}finally{await handle.close();}}return;
  }
  invariant(before.nlink===1n&&before.size<=50_000_000n&&BigInt(total)+before.size<=BigInt(BUDGET.bytes),'CHECKPOINT_BUDGET_EXCEEDED','检查点文件超限或存在不受控硬链接。',413);
  const handle=await open(path,constants.O_RDWR|(process.platform==='win32'?0:constants.O_NOFOLLOW));let bytes=0,header=Buffer.alloc(0);const digest=createHash('sha256');
  try{
   const opened=await handle.stat({bigint:true});
   invariant(opened.isFile()&&opened.nlink===1n&&opened.ino===before.ino,'CHECKPOINT_CHANGED','检查点文件在封存时改变。',503);
   if(process.platform==='win32'&&before.dev===0n){
    // Node 22 Windows path stats may omit the volume (dev=0), while fstat reports it.
    // Compare two independently opened handles with exact bigint volume/file IDs;
    // also recheck the non-link pathname. Never drop volume identity or round a 64-bit inode.
    invariant(await realpath(path)===path,'CHECKPOINT_PATH_UNSAFE','检查点路径不能替换为链接。',503);
    const second=await open(path,constants.O_RDONLY);try{const observed=await second.stat({bigint:true}),named=await lstat(path,{bigint:true});
     invariant(!named.isSymbolicLink()&&named.isFile()&&named.nlink===1n&&named.ino===before.ino&&observed.isFile()&&observed.nlink===1n&&observed.dev===opened.dev&&observed.ino===opened.ino,'CHECKPOINT_CHANGED','检查点文件在封存时改变。',503);
    }finally{await second.close();}
   }else invariant(opened.dev===before.dev,'CHECKPOINT_CHANGED','检查点文件在封存时改变。',503);
   for await(const raw of handle.createReadStream({autoClose:false})){const chunk=Buffer.from(raw);bytes+=chunk.length;
    invariant(bytes<=50_000_000&&total+bytes<=BUDGET.bytes,'CHECKPOINT_BUDGET_EXCEEDED','检查点文件读取超过预算。',413);digest.update(chunk);
    if(key.startsWith('session/codex/sessions/')&&key.endsWith('.jsonl')&&header.length<65536)header=Buffer.concat([header,chunk.subarray(0,65536-header.length)]);
   }
   await handle.sync();
   const after=await handle.stat({bigint:true});invariant(after.nlink===1n&&after.ino===opened.ino&&after.dev===opened.dev&&after.size===BigInt(bytes)&&after.size===before.size&&after.mtimeNs===before.mtimeNs,'CHECKPOINT_CHANGED','检查点封存期间文件变化。',503);
  }finally{await handle.close();}
  total+=bytes;files.push({path:key,kind:'FILE',bytes,sha256:digest.digest('hex'),mode});
  if(header.length)threadHeaders.set(key,header.toString('utf8').split('\n',1)[0]!);
 };
 for(const scope of ROOTS)await walk(join(base,scope),0);
 files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);return {files,threadHeaders};
}
function verifiedThreadFiles(headers:Map<string,string>,thread:string){
 const found:string[]=[];
 for(const [path,line]of headers){let row;try{row=JSON.parse(line);}catch{continue;}
  if(row?.type==='session_meta'&&row?.payload?.id===thread)found.push(path);
 }
 invariant(found.length>0&&found.length<=20,'CHECKPOINT_THREAD_MISSING','原线程缺少可核验的本任务会话文件，不能用聊天编号代替。',503);
 return found.sort();
}
export class Checkpoints {
 constructor(readonly store:LocalStore){}
 async capture(scope:CheckpointScope,turn:{id:string;attempt_id:string;ordinal:number;fence:number},output:AgentOutput,elapsedMs:number,reserved:number,
  sources:{key:string;bytes:number;sha256:string}[]):Promise<{checkpoint:Checkpoint;ref:CheckpointRef}>{
  const identity=checkpointScopeSchema.parse(scope),id=newId(),base='sessions/'+scope.session_id+'/control/checkpoints/'+id;
  z.uuid().parse(output.threadId);for(const item of sources)invariant(item.key.startsWith('sessions/'+scope.session_id+'/inputs/'),'CHECKPOINT_SCOPE_MISMATCH','检查点原件不属于本任务。',503);const content=Buffer.from(JSON.stringify(output));invariant(content.length<=50_000_000,'CHECKPOINT_BUDGET_EXCEEDED','检查点结果超过预算。',413);
  const sourceObjects=[];for(const item of sources){const observed=await this.store.inspect(item.key);invariant(observed.bytes===item.bytes&&observed.sha256===item.sha256,'CHECKPOINT_SOURCE_CHANGED','资料原件与本次确认不符。',503);sourceObjects.push(item);}
  const inventory=await checkpointInventory(this.store,scope.session_id),threadFiles=verifiedThreadFiles(inventory.threadHeaders,output.threadId);
  const completion=await this.store.write(base+'/completion.json',content);
  const checkpoint=checkpointSchema.parse({protocol:'P07-CHECKPOINT-1',id,scope:identity,turn_id:turn.id,attempt_id:turn.attempt_id,turn_ordinal:turn.ordinal,fence:turn.fence,thread_id:output.threadId,
   completion:{key:completion.key,bytes:completion.bytes,sha256:completion.sha256},elapsed_ms:Math.min(900000,Math.max(0,Math.ceil(elapsedMs))),budget_reserved_ms:reserved,
   source_objects:sourceObjects,files:inventory.files,thread_files:threadFiles,created_at:new Date().toISOString()});
  const manifestBytes=Buffer.from(JSON.stringify(checkpoint));invariant(manifestBytes.length<=2_000_000,'CHECKPOINT_BUDGET_EXCEEDED','检查点清单超过独立回读预算。',413);
  const manifest=await this.store.write(base+'/manifest.json',manifestBytes);
  if(process.platform!=='win32'){
   const dirs=[join(this.store.root,base),join(this.store.root,'sessions',scope.session_id,'control/checkpoints'),join(this.store.root,'sessions',scope.session_id,'control')];
   for(const dir of dirs){const handle=await open(dir,'r');try{await handle.sync();}finally{await handle.close();}}
  }
  invariant((await this.store.inspect(manifest.key)).sha256===manifest.sha256,'CHECKPOINT_WRITE_FAILED','检查点回读失败。',503);
  return {checkpoint,ref:{id,manifest_ref:manifest.key,manifest_sha256:manifest.sha256,input_sha256:contentHash(identity),turn_id:turn.id,fence:turn.fence,task_epoch:scope.task_epoch??0,binding_sha256:scope.binding_sha256}};
 }
 async verify(ref:CheckpointRef,expected:{owner_id:string;session_id:string;thread_id:string|null;runtime_sha256:string;fence:number;job_id?:string;scope?:CheckpointScope}):Promise<{checkpoint:Checkpoint;output:AgentOutput}>{
  z.uuid().parse(expected.session_id);z.uuid().parse(expected.owner_id);z.uuid().parse(ref.id);
  const prefix='sessions/'+expected.session_id+'/control/checkpoints/'+ref.id+'/';
  invariant(ref.manifest_ref===prefix+'manifest.json','CHECKPOINT_SCOPE_MISMATCH','检查点引用不属于原会话。',503);
  const bytes=await this.store.read(ref.manifest_ref,2_000_000);invariant(sha256(bytes)===ref.manifest_sha256,'CHECKPOINT_MANIFEST_CHANGED','检查点清单摘要不符。',503);
  const cp=checkpointSchema.parse(JSON.parse(bytes.toString('utf8')));
  invariant(cp.id===ref.id&&cp.turn_id===ref.turn_id&&cp.fence===ref.fence&&cp.scope.owner_id===expected.owner_id&&cp.scope.session_id===expected.session_id&&cp.thread_id===expected.thread_id
   &&cp.scope.runtime_sha256===expected.runtime_sha256&&(!expected.job_id||cp.scope.job_id!==expected.job_id||cp.fence<=expected.fence)&&cp.completion.key===prefix+'completion.json'
   &&ref.input_sha256===contentHash(cp.scope)&&ref.task_epoch===(cp.scope.task_epoch??0)&&ref.binding_sha256===cp.scope.binding_sha256,'CHECKPOINT_SCOPE_MISMATCH','检查点身份、线程、输入或运行版本不匹配。',503);
  if(expected.scope)invariant(contentHash(cp.scope)===contentHash(checkpointScopeSchema.parse(expected.scope)),'CHECKPOINT_INPUT_CHANGED','检查点输入范围已变化，拒绝盲恢复。',409);
  const actual=await checkpointInventory(this.store,expected.session_id);
  invariant(contentHash(actual.files)===contentHash(cp.files)&&contentHash(verifiedThreadFiles(actual.threadHeaders,cp.thread_id))===contentHash(cp.thread_files),'CHECKPOINT_FILES_CHANGED','原线程或工作文件丢失、增加或变化，不能盲恢复。',503);
  for(const item of cp.source_objects){invariant(item.key.startsWith('sessions/'+expected.session_id+'/inputs/'),'CHECKPOINT_SCOPE_MISMATCH','检查点原件引用超出会话。',503);const current=await this.store.inspect(item.key);invariant(current.bytes===item.bytes&&current.sha256===item.sha256,'CHECKPOINT_SOURCE_CHANGED','检查点原件已变化。',503);}
  const outputBytes=await this.store.read(cp.completion.key);invariant(outputBytes.length===cp.completion.bytes&&sha256(outputBytes)===cp.completion.sha256,'CHECKPOINT_COMPLETION_CHANGED','检查点结果文件损坏。',503);
  const output=JSON.parse(outputBytes.toString('utf8')) as AgentOutput;
  invariant(output.threadId===cp.thread_id&&Array.isArray(output.units)&&output.units.length<=100&&output.receipt?.bootstrap_completed===true,'CHECKPOINT_COMPLETION_INVALID','检查点缺少完整原线程结果。',503);
  return {checkpoint:cp,output};
 }
}
