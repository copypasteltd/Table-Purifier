import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {z} from 'zod';
import type {Config} from './config.js';
import type {FullSkill} from '../agent/skill.js';
import type {Schema} from './contracts.js';
import {contentHash,sha256} from './crypto.js';
import {invariant} from './errors.js';
const digest=z.string().regex(/^[a-f0-9]{64}$/);
export const executionSnapshotSchema=z.object({
 protocol:z.literal('P07-RUNTIME-SNAPSHOT-1'),sdk_version:z.literal('0.164.0'),sdk_sha256:digest,
 profile_id:z.string().min(1).max(100),cli_sha256:digest,isolation_sha256:digest,
 skill_manifest_sha256:digest,skill_context_sha256:digest,host_sha256:digest,
 model:z.string().min(1).max(200).nullable(),model_gateway:z.string().url(),
 validator:z.literal('P07-HOST-VALIDATOR-2'),exporter:z.literal('P07-EXPORT-2'),
 context_tokens:z.number().int().min(8192).max(1_000_000),
 bootstrap_ms:z.number().int().min(1000).max(300_000),analysis_ms:z.number().int().min(1000).max(900_000),
 batch_ms:z.number().int().min(1000).max(900_000),idle_seconds:z.number().int().min(60).max(86400),
 adjustment_rounds:z.number().int().min(1).max(20),commands_max:z.literal(100),model_requests_max:z.literal(64),
}).strict();
export type ExecutionSnapshot=z.infer<typeof executionSnapshotSchema>;
export function readExecutionSnapshot(value:unknown):ExecutionSnapshot{
 const parsed=executionSnapshotSchema.safeParse(value);
 invariant(parsed.success,'RUNTIME_SNAPSHOT_REQUIRED','原会话缺少可核验的运行版本快照，不能自动迁移或盲恢复。',503);
 const url=new URL(parsed.data.model_gateway);
 invariant(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash,'RUNTIME_SNAPSHOT_INVALID','运行快照的模型服务范围无效。',503);
 return parsed.data;
}
export function assertSameExecution(expected:unknown,actual:unknown):ExecutionSnapshot{
 const original=readExecutionSnapshot(expected),current=readExecutionSnapshot(actual);
 invariant(contentHash(original)===contentHash(current),'RUNTIME_VERSION_UNAVAILABLE','当前运行版本与原会话不一致，请保留原单并恢复受核验版本或走售后。',503);
 return original;
}

// Hash installed JS as well as dependencies. TS source is the dev fallback only;
// an incomplete built tree never silently reads a different source revision.
export async function hostExecutionHash(root:string):Promise<string>{
 const extension=import.meta.url.endsWith('.ts')?'ts':'js',base=extension==='ts'?'src':'dist';
 const modules=['agent/runner','agent/broker','agent/isolation','agent/tools','agent/protocol','agent/skill','agent/observations','worker/observations',
  'worker/engine','worker/storage-reclaimer','worker/publication','worker/cleanup','worker/checkpoints','worker/host-budget','worker/repair-intents','domain/task-service','domain/models','domain/source-events','shared/source-event','domain/private-schema','domain/library-service','domain/result-service','domain/result-query','domain/decision-service','domain/decision-scope','domain/bulk-decision-service','domain/issue-review-service','domain/issue-review-context','shared/issue-review','shared/bulk-decision','shared/record-query','shared/private-schema-contract','domain/upload-service','domain/input-budget','shared/upload-recovery','domain/commerce-service','domain/order-expiry','shared/order-recovery','domain/trade-admission','domain/release-evidence','platforms/payments','platforms/payment-polling','platforms/refund-polling','platforms/original-refund','domain/refund-summary','shared/refund-summary','domain/statement-comparison','shared/statement-comparison','domain/statement-report','shared/statement-report','domain/correction-service',
  'shared/contracts','shared/schema-change-contract','shared/schema-contract','validation/schema-change','validation/schema-revision','validation/schema-patch','validation/text-format','validation/value-rules','validation/result','validation/schema','validation/provenance','validation/normalization','validation/lineage','validation/source-events','validation/package',
  'validation/identities','validation/decisions','validation/repair','storage/artifacts','storage/local-store','db/idempotency','shared/request-recovery','shared/execution','shared/crypto','shared/progress','shared/errors'];
 const files=[...modules.map(m=>base+'/'+m+'.'+extension),'package-lock.json',
  'node_modules/@openai/codex-sdk/dist/index.js','node_modules/@openai/codex-sdk/package.json',
  'assets/development/v3.0.0/openapi.json','assets/implementation/contracts/artifact-manifest.v2.schema.json'];
 const hashes=[];for(const file of files){const bytes=await readFile(join(root,file));hashes.push({path:file,sha256:sha256(bytes)});}
 return contentHash(hashes);
}
export async function createExecutionSnapshot(config:Config,skill:FullSkill,profile:{id:string;codex:string;codex_sha256:string;launcher:string;launcher_sha256:string;python:string}):Promise<ExecutionSnapshot>{
 const cliHash=sha256(await readFile(profile.codex)),launcherHash=sha256(await readFile(profile.launcher));
 invariant(cliHash===profile.codex_sha256&&launcherHash===profile.launcher_sha256,'RUNTIME_BINARY_CHANGED','受核验执行程序字节已变化，禁止继续原任务。',503);
 const sdkRoot=join(config.projectRoot,'node_modules/@openai/codex-sdk');
 const sdkMetadata=JSON.parse(await readFile(join(sdkRoot,'package.json'),'utf8'));
 invariant(sdkMetadata.version==='0.164.0','RUNTIME_SDK_CHANGED','SDK版本与当前受核验合同不符。',503);
 const sdkHash=sha256(await readFile(join(sdkRoot,'dist/index.js')));
 const isolationHash=contentHash({profile,python_sha256:sha256(await readFile(profile.python))});
 return readExecutionSnapshot({protocol:'P07-RUNTIME-SNAPSHOT-1',sdk_version:'0.164.0',sdk_sha256:sdkHash,profile_id:profile.id,
  cli_sha256:cliHash,isolation_sha256:isolationHash,
  skill_manifest_sha256:skill.manifestHash,skill_context_sha256:skill.contextHash,host_sha256:await hostExecutionHash(config.projectRoot),
  model:config.P07_CODEX_MODEL||null,model_gateway:config.P07_CODEX_BASE_URL||'https://api.openai.com/v1',
  validator:'P07-HOST-VALIDATOR-2',exporter:'P07-EXPORT-2',context_tokens:config.P07_AGENT_CONTEXT_TOKENS,
  bootstrap_ms:config.P07_AGENT_BOOTSTRAP_MS,analysis_ms:config.P07_AGENT_ANALYSIS_MS,batch_ms:config.P07_AGENT_BATCH_MS,
  idle_seconds:config.P07_AGENT_IDLE_SECONDS,adjustment_rounds:config.P07_AGENT_ADJUSTMENT_ROUNDS,commands_max:100,model_requests_max:64});
}
export function frozenComputeLimit(contract:{budget_snapshot:Schema['Budget'];runtime_snapshot?:unknown}):number{
 const seconds=contract.budget_snapshot?.compute_seconds_max;
 invariant(Number.isSafeInteger(seconds)&&seconds>0&&seconds<=900,'CONTRACT_BUDGET_INVALID','原合同处理预算无效，不能使用当前配置代替。',503);
 return Math.min(seconds*1000,contract.runtime_snapshot==null?seconds*1000:readExecutionSnapshot(contract.runtime_snapshot).batch_ms);
}
