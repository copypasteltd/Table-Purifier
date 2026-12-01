import {afterEach,describe,expect,it} from 'vitest';
import {mkdir,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {executionFixture} from '../helpers/execution-fixture.js';
import {assertSameExecution,createExecutionSnapshot,frozenComputeLimit,hostExecutionHash,readExecutionSnapshot} from '../../src/shared/execution.js';
import {loadConfig,PROJECT_ROOT} from '../../src/shared/config.js';
import {BUDGET} from '../../src/domain/models.js';
import {loadFullSkill} from '../../src/agent/skill.js';
import {newId,sha256} from '../../src/shared/crypto.js';
const roots:string[]=[];afterEach(async()=>{for(const root of roots.splice(0))await rm(root,{recursive:true,force:true});});
describe('original execution identity and immutable budget',()=>{
 it('accepts exact copies but rejects changes to each executable/model/limit authority',()=>{
  const original=executionFixture();expect(assertSameExecution(original,structuredClone(original))).toEqual(original);
  const changes=[{model:'another-model'},{model_gateway:'https://another.invalid/v1'},{cli_sha256:'f'.repeat(64)},{sdk_sha256:'f'.repeat(64)},
   {host_sha256:'f'.repeat(64)},{isolation_sha256:'f'.repeat(64)},{skill_context_sha256:'f'.repeat(64)},{skill_manifest_sha256:'f'.repeat(64)},
   {batch_ms:1000},{context_tokens:32000},{adjustment_rounds:6},{idle_seconds:1200}];
  for(const change of changes)expect(()=>assertSameExecution(original,{...original,...change})).toThrow(/原会话不一致/);
 });
 it('refuses missing historical snapshots instead of backfilling current configuration',()=>{
  for(const old of [null,undefined,{}, {business:'3.2',development:'3.0.0'}])expect(()=>readExecutionSnapshot(old)).toThrow(/快照/);
 });
 it('rejects credentials, query strings and HTTP in snapshot model origins',()=>{
  for(const gateway of ['http://127.0.0.1:1234/v1','https://user:secret@host.invalid/v1','https://host.invalid/v1?key=x','https://host.invalid/v1#key'])
   expect(()=>readExecutionSnapshot(executionFixture({model_gateway:gateway}))).toThrow();
  expect(()=>readExecutionSnapshot({...executionFixture(),api_key:'must-never-be-stored'})).toThrow();
 });
 it('always uses the original contract cap and the stricter runtime ceiling, never a current config value',()=>{
  for(let seconds=1;seconds<=900;seconds+=7){const contract={budget_snapshot:{...BUDGET,compute_seconds_max:seconds},runtime_snapshot:executionFixture({batch_ms:5432})};
   expect(frozenComputeLimit(contract)).toBe(Math.min(seconds*1000,5432));}
  expect(frozenComputeLimit({budget_snapshot:BUDGET,runtime_snapshot:null})).toBe(900000);
  for(const invalid of [0,-1,901,Infinity,1.5])expect(()=>frozenComputeLimit({budget_snapshot:{...BUDGET,compute_seconds_max:invalid}})).toThrow();
 });
 it('fingerprints actual local metadata without executing any model, and detects changed executable bytes',async()=>{
  const root=join(PROJECT_ROOT,'runtime/tests','snapshot-'+newId());roots.push(root);await mkdir(root,{recursive:true});
  const cli=join(root,'synthetic-cli.bin'),launcher=join(root,'synthetic-launcher.bin'),python=join(root,'synthetic-python.bin');
  await writeFile(cli,'SYNTHETIC_NOT_EXECUTABLE');await writeFile(launcher,'SYNTHETIC_LAUNCHER');await writeFile(python,'SYNTHETIC_PYTHON');
  const config=loadConfig({P07_ENV:'test',P07_CODEX_MODEL:'synthetic-model',P07_CODEX_API_KEY:'synthetic-secret-not-to-persist',P07_CODEX_BASE_URL:'https://synthetic.invalid/v1'},false);
  const skill=await loadFullSkill(join(PROJECT_ROOT,'agent'),64000),profile={id:'synthetic-test-only',codex:cli,codex_sha256:sha256('SYNTHETIC_NOT_EXECUTABLE'),launcher,launcher_sha256:sha256('SYNTHETIC_LAUNCHER'),python};
  const first=await createExecutionSnapshot(config,skill,profile);expect(first.sdk_version).toBe('0.164.0');expect(first.model).toBe('synthetic-model');expect(JSON.stringify(first)).not.toContain(config.P07_CODEX_API_KEY);
  expect(first.host_sha256).toBe(await hostExecutionHash(PROJECT_ROOT));
  config.P07_AGENT_BATCH_MS=5000;expect(()=>assertSameExecution(first,executionFixture())).toThrow();const changed=await createExecutionSnapshot(config,skill,profile);expect(changed.batch_ms).toBe(5000);expect(()=>assertSameExecution(first,changed)).toThrow();
  await writeFile(cli,'CHANGED');await expect(createExecutionSnapshot(config,skill,profile)).rejects.toMatchObject({code:'RUNTIME_BINARY_CHANGED'});
 });
});
