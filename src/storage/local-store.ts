import { constants } from 'node:fs';
import { lstat,mkdir,open,opendir,readdir,realpath,rmdir,stat,unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname,isAbsolute,join,relative,resolve,sep } from 'node:path';
import { type Readable } from 'node:stream';
import { AppError,invariant } from '../shared/errors.js';
import { sha256 } from '../shared/crypto.js';

export const RESULT_FILES = ['standard.xlsx','standard.json','result.xlsx','accepted.csv','result.json',
  'issues.xlsx','provenance.jsonl','validation.json','manifest.json'] as const;
export type ResultFileName=typeof RESULT_FILES[number];
export interface StoredObject {key:string;sha256:string;bytes:number}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function inside(root:string,target:string):boolean {
  const rel=relative(root,target);return rel!==''&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);
}
function id(value:string):string {invariant(UUID.test(value),'INVALID_RESOURCE_ID','资源标识无效。',400);return value;}
function keyParts(key:string):string[] {
  const parts=key.split('/');
  invariant(parts.length>=2&&parts.every(part=>/^[A-Za-z0-9_.-]+$/.test(part)&&part!=='.'&&part!=='..'&&!part.endsWith('.')
    &&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)),
  'INVALID_OBJECT_KEY','文件访问路径无效。',400);
  return parts;
}

export class LocalStore {
  constructor(readonly root:string,private readonly projectRoot:string) {}
  async initialize():Promise<void> {
    invariant(inside(resolve(this.projectRoot),resolve(this.root)),'STORAGE_OUTSIDE_PROJECT','运行目录必须在项目内。',503);
    await mkdir(this.root,{recursive:true,mode:0o700});
    invariant(inside(await realpath(this.projectRoot),await realpath(this.root)),'STORAGE_OUTSIDE_PROJECT','运行目录不能链接到项目外。',503);
    invariant(!(await lstat(this.root)).isSymbolicLink(),'UNSAFE_OBJECT_PATH','运行目录不能使用符号链接。',503);
    for(const name of ['sessions','intake','results','staging']) {
      const folder=join(this.root,name);await mkdir(folder,{recursive:true,mode:0o700});
      invariant(!(await lstat(folder)).isSymbolicLink(),'UNSAFE_OBJECT_PATH','存储目录不能使用符号链接。',503);
    }
  }

  async path(key:string,createParent=false):Promise<string> {
    const parts=keyParts(key);let current=this.root;
    for(const part of parts.slice(0,-1)) {
      current=join(current,part);
      if(createParent)await mkdir(current,{mode:0o700}).catch(error=>{if(error.code!=='EEXIST')throw error;});
      const info=await lstat(current);
      invariant(info.isDirectory()&&!info.isSymbolicLink(),'UNSAFE_OBJECT_PATH','不允许访问链接或异常文件目录。',403);
    }
    const path=join(this.root,...parts);
    invariant(inside(this.root,path),'UNSAFE_OBJECT_PATH','文件路径越界。',403);
    const info=await lstat(path).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
    invariant(!info||info.isFile()&&!info.isSymbolicLink(),'UNSAFE_OBJECT_PATH','不允许访问链接或特殊文件。',403);
    return path;
  }

  async write(key:string,content:Uint8Array,maxBytes=50_000_000):Promise<StoredObject> {
    invariant(content.byteLength<=maxBytes,'LIMIT_EXCEEDED','文件超出当前大小限制。',413);
    const target=await this.path(key,true);const hash=sha256(content);
    let file;
    try {file=await open(target,'wx',0o600);}
    catch(error) {
      if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
      const existing=await this.inspect(key,maxBytes);
      invariant(existing.sha256===hash&&existing.bytes===content.byteLength,'OBJECT_IMMUTABLE','文件已存在且内容不同。');
      return existing;
    }
    try {await file.writeFile(content);await file.sync();}
    finally {await file.close();}
    return {key,sha256:hash,bytes:content.byteLength};
  }

  async writeStream(key:string,stream:Readable,maxBytes:number,expected?:{bytes:number;sha256:string}):Promise<StoredObject> {
    const target=await this.path(key,true);const file=await open(target,'wx',0o600);
    const hash=createHash('sha256');let bytes=0;let completed=false;
    try {
      for await(const raw of stream) {
        const chunk=Buffer.isBuffer(raw)?raw:Buffer.from(raw as Uint8Array);bytes+=chunk.length;
        invariant(bytes<=maxBytes,'LIMIT_EXCEEDED','文件超过允许大小。',413);hash.update(chunk);
        // FileHandle.writeFile handles partial OS writes; never assume one write consumed a chunk.
        await file.writeFile(chunk);
      }
      const digest=hash.digest('hex');
      invariant(!expected||(bytes===expected.bytes&&digest===expected.sha256),'UPLOAD_HASH_MISMATCH','文件大小或摘要与上传许可不符。',422);
      await file.sync();completed=true;return {key,sha256:digest,bytes};
    } finally {await file.close();if(!completed)await unlink(target).catch(()=>undefined);}
  }

  async read(key:string,maxBytes=50_000_000):Promise<Buffer> {
    const target=await this.path(key);const file=await open(target,constants.O_RDONLY|(process.platform==='win32'?0:constants.O_NOFOLLOW));
    try {
      const info=await file.stat();invariant(info.isFile()&&info.size<=maxBytes,'LIMIT_EXCEEDED','文件不可读取或超出限制。',413);
      return await file.readFile();
    } finally {await file.close();}
  }

  async inspect(key:string,maxBytes=50_000_000):Promise<StoredObject> {
    const target=await this.path(key);const file=await open(target,constants.O_RDONLY|(process.platform==='win32'?0:constants.O_NOFOLLOW));
    try {
      const info=await file.stat();invariant(info.isFile()&&info.size<=maxBytes,'LIMIT_EXCEEDED','文件超出当前大小限制。',413);
      const hash=createHash('sha256');let bytes=0;
      for await(const chunk of file.createReadStream({autoClose:false})) {
        bytes+=chunk.length;invariant(bytes<=maxBytes,'LIMIT_EXCEEDED','文件超出限制。',413);hash.update(chunk);
      }
      return {key,bytes,sha256:hash.digest('hex')};
    } finally {await file.close();}
  }

  /** Delete one authorized regular object; never recurse or follow a link. */
  /** Validate every owning ancestor before any object-scoped removal. */
  private async cleanupRoot(area:'sessions'|'intake'|'results'|'staging',parts:string[]):Promise<string|null>{
    invariant(await realpath(this.root)===resolve(this.root),'UNSAFE_CLEANUP_TARGET','清理根目录不能是链接。',503);
    let target=this.root;for(const segment of [area,...parts]){
      target=join(target,segment);const info=await lstat(target).catch(error=>{if(error.code==='ENOENT')return null;throw error;});if(!info)return null;
      invariant(info.isDirectory()&&!info.isSymbolicLink()&&await realpath(target)===resolve(target),'UNSAFE_CLEANUP_TARGET','清理对象的归属目录不能是链接或特殊文件。',503);
    }return target;
  }
  private async cleanupAncestors(target:string,expected?:ReadonlyMap<string,{ino:bigint;dev:bigint}>):Promise<void>{
    const root=resolve(this.root);invariant(inside(root,target),'UNSAFE_CLEANUP_TARGET','清理对象不在存储根下。',503);
    const parents=[root];let current=root;for(const part of relative(root,dirname(target)).split(sep).filter(Boolean)){current=join(current,part);parents.push(current);}
    for(const path of parents){const info=await lstat(path,{bigint:true}),prior=expected?.get(path);
      invariant(info.isDirectory()&&!info.isSymbolicLink()&&await realpath(path)===path&&(!prior||info.ino===prior.ino&&info.dev===prior.dev),'UNSAFE_CLEANUP_TARGET','清理期间归属目录发生变化。',503);
    }
  }
  async removeIntakeCopy(sessionId:string,uploadId:string):Promise<number>{
    const root=await this.cleanupRoot('intake',[id(sessionId)]);if(!root)return 0;
    const target=join(root,id(uploadId)+'.bin'),info=await lstat(target,{bigint:true}).catch(e=>{if(e.code==='ENOENT')return null;throw e;});if(!info)return 0;
    invariant(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1n,'UNSAFE_CLEANUP_TARGET','接收副本必须是本对象独立普通文件。',503);
    await this.cleanupAncestors(target);const current=await lstat(target,{bigint:true});invariant(current.isFile()&&!current.isSymbolicLink()&&current.nlink===1n&&current.ino===info.ino&&current.dev===info.dev,'UNSAFE_CLEANUP_TARGET','接收副本身份发生变化。',503);
    await unlink(target);return 1;
  }
  async removeProbe(sessionId:string,probeId:string):Promise<void>{
    const root=await this.cleanupRoot('staging',[id(sessionId),id(probeId)]);if(!root)return;
    const names=await readdir(root);invariant(names.every(name=>name==='probe.txt'),'UNSAFE_CLEANUP_TARGET','隔离探针目录含未知对象。',503);
    if(names.length)await this.removeObject('staging/'+sessionId+'/'+probeId+'/probe.txt');await rmdir(root);
  }
  async removeObject(key:string):Promise<void>{
    const target=await this.path(key).catch(error=>{if(error.code==='ENOENT')return null;throw error;});if(!target)return;
    await unlink(target).catch(error=>{if(error.code!=='ENOENT')throw error;});
  }

  /** Host must first prove no published result row exists. Only an uncommitted reservation is eligible. */
  async discardUnpublishedResult(ownerId:string,resultId:string):Promise<boolean>{
    return this.removeResultDirectory(ownerId,resultId);
  }
  /** Only an owner-confirmed deletion job may use this; normal session cleanup never calls it. */
  async deleteRequestedResult(ownerId:string,resultId:string):Promise<void>{
    await this.removeResultDirectory(ownerId,resultId);
  }
  private async removeResultDirectory(ownerId:string,resultId:string):Promise<boolean>{
    const root=await this.cleanupRoot('results',[id(ownerId),id(resultId)]);if(!root)return false;
    const identities=new Map<string,{ino:bigint;dev:bigint}>();for(const path of [resolve(this.root),join(this.root,'results'),join(this.root,'results',ownerId),root])identities.set(path,await lstat(path,{bigint:true}));
    const names=await readdir(root);for(const name of names){
      invariant((RESULT_FILES as readonly string[]).includes(name),'UNSAFE_CLEANUP_TARGET','未发布结果目录含有未知对象。',503);
      const info=await lstat(join(root,name),{bigint:true});identities.set(join(root,name),info);invariant(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1n,'UNSAFE_CLEANUP_TARGET','结果半包不能包含链接或特殊文件。',503);
    }
    for(const name of names){
      invariant((RESULT_FILES as readonly string[]).includes(name),'UNSAFE_CLEANUP_TARGET','未发布结果目录含有未知对象。',503);
      const path=join(root,name);await this.cleanupAncestors(path,identities);const info=await lstat(path,{bigint:true}),prior=identities.get(path)!;invariant(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1n&&info.ino===prior.ino&&info.dev===prior.dev,'UNSAFE_CLEANUP_TARGET','结果半包文件身份发生变化。',503);await unlink(path);
    }
    await this.cleanupAncestors(root,identities);const current=await lstat(root,{bigint:true}),prior=identities.get(root)!;invariant(current.isDirectory()&&!current.isSymbolicLink()&&current.ino===prior.ino&&current.dev===prior.dev,'UNSAFE_CLEANUP_TARGET','结果半包目录身份发生变化。',503);await rmdir(root);return true;
  }

  async prepareSession(sessionId:string):Promise<string> {
    const root=join(this.root,'sessions',id(sessionId));
    for(const folder of ['control','inputs/source','inputs/template','work','proposal','candidate','session','tmp']) {
      const key=`sessions/${sessionId}/${folder}/.keep`;
      await this.write(key,Buffer.alloc(0));
    }
    return root;
  }

  async persistResults(sessionId:string,ownerId:string,resultId:string,expected:readonly {name:ResultFileName;sha256:string;bytes:number}[]):Promise<StoredObject[]> {
    id(sessionId);id(ownerId);id(resultId);
    invariant(expected.length===9&&new Set(expected.map(item=>item.name)).size===9
      &&RESULT_FILES.every(name=>expected.some(item=>item.name===name)),
    'ARTIFACT_SET_INCOMPLETE','完整结果包必须包含约定的九个文件。',422);
    invariant(expected.reduce((sum,item)=>sum+item.bytes,0)<=200_000_000,'LIMIT_EXCEEDED','结果包超过本次文件预算。',413);
    const stored:StoredObject[]=[];
    for(const item of expected) {
      const content=await this.read(`sessions/${sessionId}/candidate/${item.name}`);
      invariant(content.length===item.bytes&&sha256(content)===item.sha256,'ARTIFACT_HASH_MISMATCH','候选文件验收后发生变化。',422);
      const saved=await this.write(`results/${ownerId}/${resultId}/${item.name}`,content);
      const readback=await this.inspect(saved.key);
      invariant(readback.sha256===item.sha256&&readback.bytes===item.bytes,'PERSISTENCE_FAILED','结果持久保存校验失败。',503);
      stored.push(saved);
    }
    // File fsync + readback completes before a caller can commit DB result pointers/outbox.
    // POSIX directory fsync also persists new directory entries; never ignore I/O failures.
    if(process.platform!=='win32') {
      for(const folder of [join(this.root,'results',ownerId,resultId),join(this.root,'results',ownerId),join(this.root,'results')]) {
        const directory=await open(folder,'r');try{await directory.sync();}finally{await directory.close();}
      }
    }
    return stored;
  }

  /** Caller must fence/stop every task process before invoking this trusted cleaner. */
  async destroySession(sessionId:string):Promise<{removed_roots:number;deleted_entries:number}> {
    id(sessionId);let removed_roots=0,visited=0;const entries:{path:string;directory:boolean;ino:bigint;dev:bigint}[]=[],roots:string[]=[],identities=new Map<string,{ino:bigint;dev:bigint}>();
    identities.set(resolve(this.root),await lstat(this.root,{bigint:true}));
    const walk=async(path:string,depth:number):Promise<void>=>{
      invariant(depth<=40&&++visited<=10000,'CLEANUP_SCAN_LIMIT','任务回收范围超过单次预算，未截断删除。',413);
      const entry=await lstat(path,{bigint:true});identities.set(path,entry);if(entry.isDirectory()&&!entry.isSymbolicLink()){
        const dir=await opendir(path);for await(const item of dir)await walk(join(path,item.name),depth+1);entries.push({path,directory:true,ino:entry.ino,dev:entry.dev});
      }else entries.push({path,directory:false,ino:entry.ino,dev:entry.dev});
    };
    // Inventory the complete selected object before deleting anything. Links are unlinked, never followed.
    for(const name of ['sessions','intake','staging'] as const){const root=await this.cleanupRoot(name,[sessionId]);if(root){identities.set(join(this.root,name),await lstat(join(this.root,name),{bigint:true}));roots.push(root);await walk(root,0);}}
    for(const item of entries){await this.cleanupAncestors(item.path,identities);const current=await lstat(item.path,{bigint:true});invariant(current.ino===item.ino&&current.dev===item.dev&&(item.directory?current.isDirectory()&&!current.isSymbolicLink():!current.isDirectory()),'UNSAFE_CLEANUP_TARGET','清理期间对象身份或类型发生变化。',503);
      if(item.directory)await rmdir(item.path);else await unlink(item.path);
    }
    for(const root of roots){const remaining=await lstat(root).catch(e=>{if(e.code==='ENOENT')return null;throw e;});if(remaining)throw new AppError('CLEANUP_INCOMPLETE',503,'运行环境尚未完全清理。',{},true);removed_roots++;}
    return {removed_roots,deleted_entries:entries.length};
  }
}
