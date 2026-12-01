import type {ExecutionSnapshot} from '../../src/shared/execution.js';
/** Explicit synthetic metadata. Never installed by the production composition root. */
export function executionFixture(overrides:Partial<ExecutionSnapshot>={}):ExecutionSnapshot{
 return {protocol:'P07-RUNTIME-SNAPSHOT-1',sdk_version:'0.164.0',sdk_sha256:'5'.repeat(64),profile_id:'synthetic-test-only',cli_sha256:'1'.repeat(64),isolation_sha256:'2'.repeat(64),skill_manifest_sha256:'a'.repeat(64),skill_context_sha256:'3'.repeat(64),host_sha256:'4'.repeat(64),model:'synthetic-test-only',model_gateway:'https://synthetic.invalid/v1',validator:'P07-HOST-VALIDATOR-2',exporter:'P07-EXPORT-2',context_tokens:64000,bootstrap_ms:120000,analysis_ms:300000,batch_ms:900000,idle_seconds:3600,adjustment_rounds:5,commands_max:100,model_requests_max:64,...overrides};
}
