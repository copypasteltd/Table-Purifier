import {z} from 'zod';
import {applySchemaPatch} from './schema-patch.js';
import type {Body,Contracts,Schema} from '../shared/contracts.js';
import {contentHash,sha256} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import type {Job} from '../db/queue.js';
import type {LocalStore} from '../storage/local-store.js';
const hash=z.string().regex(/^[a-f0-9]{64}$/),version=z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const receipt=z.object({protocol:z.literal('P07-SCHEMA-REVISION-1'),base_proposal:z.unknown(),base_content_sha256:hash,before_goal:z.string().max(1000).nullable(),after_goal:z.string().max(1000).nullable(),before_goal_version:version,after_goal_version:version,source_set_id:z.uuid(),source_set_sha256:hash,requested_schema:z.unknown().nullable(),request:z.unknown()}).strict();
export interface SchemaRevision {protocol:'P07-SCHEMA-REVISION-1';base_proposal:Schema['Proposal'];base_content_sha256:string;before_goal:string|null;after_goal:string|null;before_goal_version:number;after_goal_version:number;source_set_id:string;source_set_sha256:string;requested_schema:Schema['SchemaDefinition']|null;request:unknown;}
export async function loadSchemaRevision(store:LocalStore,contracts:Contracts,job:Job,sessionId:string):Promise<SchemaRevision>{
 invariant(job.kind==='ADJUST'&&job.operation_id&&job.payload.session_id===sessionId&&hash.safeParse(job.payload.adjustment_sha256).success,'ADJUSTMENT_RECEIPT_REQUIRED','本次调整缺少原作业摘要，不能猜补或盲重放。',409);
 const bytes=await store.read('sessions/'+sessionId+'/control/adjust-'+job.operation_id+'.json',8_000_000);
 invariant(bytes.length<=8_000_000&&sha256(bytes)===job.payload.adjustment_sha256,'ADJUSTMENT_RECEIPT_MISMATCH','原调整文件完整性校验不符，未执行模型。',409);
 const parsed=receipt.parse(JSON.parse(bytes.toString('utf8'))),base=contracts.validate<Schema['Proposal']>('Proposal',parsed.base_proposal),request=contracts.validate<Body<'19'>>('Request19',parsed.request);
 invariant(contentHash(base)===parsed.base_content_sha256&&base.goal_version===parsed.before_goal_version,'ADJUSTMENT_RECEIPT_MISMATCH','原调整基线不符。',409);
 const requested=parsed.requested_schema===null?null:contracts.validate<Schema['SchemaDefinition']>('SchemaDefinition',parsed.requested_schema);
 const expected=request.patch?applySchemaPatch(base.schema,request.patch):null;
 invariant(request.expected_proposal_version===base.version&&contentHash(expected)===contentHash(requested)
  &&parsed.after_goal===(Object.hasOwn(request,'new_goal')?request.new_goal:parsed.before_goal)
  &&parsed.after_goal_version===parsed.before_goal_version+(parsed.before_goal!==parsed.after_goal?1:0),'ADJUSTMENT_RECEIPT_MISMATCH','原请求与规范补丁或目标版本不一致。',409);
 return {...parsed,base_proposal:base,requested_schema:requested,request};
}
