import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Codex,type Usage } from '@openai/codex-sdk';
import type { Config } from '../shared/config.js';
import type { AgentPhase,PreloadReceipt } from '../shared/lifecycle.js';
import { invariant } from '../shared/errors.js';
import { randomToken,sha256 } from '../shared/crypto.js';
import { z } from 'zod';
import type { SourceRow } from '../domain/models.js';
import type { SourceUnit } from '../validation/result.js';
import type { LocalStore } from '../storage/local-store.js';
import { SessionBroker } from './broker.js';
import { NativeIsolation } from './isolation.js';
import { loadFullSkill,type FullSkill } from './skill.js';
import { DocumentTools } from './tools.js';
import { parseAgentJson } from './protocol.js';
import {VALUE_RULE_VERSION,VALUE_RULE_LIMITS} from '../validation/value-rules.js';
import {TEXT_FORMAT_VERSION,TEXT_FORMAT_LIMITS} from '../validation/text-format.js';
import {schemaContractExtension} from '../shared/schema-contract.js';
import { NORMALIZATION_RULES,NORMALIZATION_VERSION } from '../validation/normalization.js';
import {assertSameExecution,createExecutionSnapshot,type ExecutionSnapshot} from '../shared/execution.js';
import {observedTools,type ObservationSink} from './observations.js';

export interface AgentInput {sessionId:string;phase:AgentPhase;threadId:string|null;sources:SourceRow[];control:Record<string,unknown>;
 units?:SourceUnit[];budgetMs?:number;executionSnapshot?:ExecutionSnapshot;signal:AbortSignal;onThread?:(id:string)=>Promise<void>;onProgress?:(kind:'READING'|'PROCESSING')=>Promise<void>;onToolObservation?:ObservationSink;}
export interface AgentOutput {threadId:string;data:unknown;units:SourceUnit[];usage:Usage;receipt:PreloadReceipt;isolationReceipt:object;}
export interface AgentRuntime {readonly enabled:boolean;readonly skill:FullSkill;readonly profileId:string;
 snapshot():Promise<ExecutionSnapshot>;run(input:AgentInput):Promise<AgentOutput>;stop(sessionId:string,remove?:boolean):Promise<void>;}

/** The only production implementation. No desktop login, synthetic client or direct chat-completions fallback. */
export class CodexAgentRuntime implements AgentRuntime {
 readonly enabled=true;readonly profileId:string;
 private constructor(private readonly config:Config,private readonly store:LocalStore,readonly skill:FullSkill,
  private readonly isolation:NativeIsolation,private readonly installedSnapshot:ExecutionSnapshot){this.profileId=isolation.profile.id;}
 static async create(config:Config,store:LocalStore):Promise<CodexAgentRuntime>{
  invariant(config.P07_AGENT_ENABLED&&!!config.P07_CODEX_API_KEY,'AGENT_NOT_CONFIGURED','专用 Codex Agent 尚未配置。',503);
  const skill=await loadFullSkill(join(config.projectRoot,'agent'),config.P07_AGENT_CONTEXT_TOKENS);
  const isolation=await NativeIsolation.load(config,store),snapshot=await createExecutionSnapshot(config,skill,isolation.profile);
  return new CodexAgentRuntime(config,store,skill,isolation,snapshot);
 }
 async snapshot(){
  const current=await loadFullSkill(join(this.config.projectRoot,'agent'),this.config.P07_AGENT_CONTEXT_TOKENS);
  invariant(current.manifestHash===this.skill.manifestHash&&current.contextHash===this.skill.contextHash,'SKILL_RELEASE_CHANGED','运行中的完整技能资源已变化，禁止沿用旧会话。',503);
  return assertSameExecution(this.installedSnapshot,await createExecutionSnapshot(this.config,current,this.isolation.profile));
 }
 stop(id:string,remove=false){return this.isolation.stop(id,remove);}
 async run(input:AgentInput):Promise<AgentOutput>{
  const frozen=assertSameExecution(input.executionSnapshot,await this.snapshot());
  invariant(frozen.model,'MODEL_NOT_CONFIGURED','原运行快照没有已登记模型。',503);
  const root=await this.store.prepareSession(input.sessionId);
  await this.isolation.stop(input.sessionId);await this.isolation.prepare(input.sessionId);
  let physical:object={};let broker:SessionBroker|undefined;let recorded:ReturnType<typeof observedTools>|undefined;
  const phaseLimit=input.phase==='BOOTSTRAP'?frozen.bootstrap_ms:
   input.phase==='BATCH'||input.phase==='REPAIR'?frozen.batch_ms:frozen.analysis_ms;
  const limit=Math.min(phaseLimit,input.budgetMs??phaseLimit);invariant(Number.isSafeInteger(limit)&&limit>0,'COMPUTE_BUDGET_EXCEEDED','本次处理没有可用的累计预算。',429);
  invariant(input.onToolObservation,'TOOL_OBSERVATION_REQUIRED','缺少可信工具记录消费者，不能开始模型执行。',503);
  const observationAbort=new AbortController();
  const signal=AbortSignal.any([input.signal,AbortSignal.timeout(limit),observationAbort.signal]);
  try{
   if(input.phase==='BOOTSTRAP')physical=await this.isolation.probe(input.sessionId,signal);
   const tools=new DocumentTools(this.config,this.store,this.isolation,input.sessionId,input.sources,signal,input.units??[],
    this.config.P07_TESSERACT_PATH||null);
   let observationFailed=false;
   recorded=observedTools(tools,async event=>{try{await input.onToolObservation!(event);}
    catch{observationFailed=true;observationAbort.abort();throw new Error('Tool metadata could not be committed.');}},randomToken(),256,()=>observationAbort.abort());
   broker=await SessionBroker.open({skill:this.skill,model:frozen.model,apiKey:this.config.P07_CODEX_API_KEY,
    baseUrl:frozen.model_gateway,contextTokens:frozen.context_tokens,maxRequests:frozen.model_requests_max,signal,tools:recorded});
   const scope=await this.isolation.scope(input.sessionId,this.isolation.profile.codex,['BATCH','REPAIR'].includes(input.phase));
   await mkdir(join(root,'session/codex'),{recursive:true,mode:0o700});
   const shellEnv={PATH:'/usr/local/bin:/usr/bin:/bin',HOME:join(root,'session'),TMPDIR:join(root,'tmp'),LANG:'C.UTF-8',
    PYTHONNOUSERSITE:'1',PYTHONDONTWRITEBYTECODE:'1'};
   const codex=new Codex({codexPathOverride:this.isolation.profile.launcher,
    env:{...scope.env,P07_SCOPE_TOKEN:broker.token},config:{
     developer_instructions:this.skill.context,model_provider:'p07_broker',model_context_window:frozen.context_tokens,
     model_auto_compact_token_limit:frozen.context_tokens-4096,disable_response_storage:true,
     model_providers:{p07_broker:{name:'P07 scoped model broker',base_url:broker.url+'/v1',env_key:'P07_SCOPE_TOKEN',
      wire_api:'responses',requires_openai_auth:false,supports_websockets:false,request_max_retries:0,stream_max_retries:0}},
     mcp_servers:{p07:{url:broker.url+'/mcp',bearer_token_env_var:'P07_SCOPE_TOKEN',required:true,
      enabled_tools:tools.definitions.map(t=>t.name),tool_timeout_sec:110}},
     features:{multi_agent:false,multi_agent_mode:false,multi_agent_v2:false,apps:false,plugins:false,
      memory_tool:false,memories:false,web_search:false,prefer_mxc:false,remote_control:false,request_permissions_tool:false},
     shell_environment_policy:{inherit:'none',set:shellEnv},history:{persistence:'none'},project_doc_max_bytes:0,
     sandbox_workspace_write:{exclude_slash_tmp:true,exclude_tmpdir_env_var:true,writable_roots:[join(root,'work'),join(root,'proposal'),join(root,'tmp')]},
    }});
   const options={model:frozen.model,workingDirectory:join(root,'work'),skipGitRepoCheck:true,
    sandboxMode:'workspace-write' as const,networkAccessEnabled:false,webSearchMode:'disabled' as const,approvalPolicy:'never' as const};
   const thread=input.threadId?codex.resumeThread(input.threadId,options):codex.startThread(options);
   const control={...input.control,protocol:'P07-HOST-CONTROL-1',phase:input.phase,session_id:input.sessionId,
      validation_contract:{protocol:'P07-HOST-VALIDATOR-2',normalization_version:NORMALIZATION_VERSION,
       schema_extension:schemaContractExtension,value_rules:{version:VALUE_RULE_VERSION,limits:VALUE_RULE_LIMITS,semantics:'Use only confirmed field.value_rule. DERIVE references verified same-record inputs; DEFAULT uses explicit source_field_id, copies non-null reliable original or requires MISSING with an exact evidence excerpt equal to approved rule.missing_text, complete readable scope and reliable exact when.equals. Never use conflicts/unreadable/unknown as missing. Exact rational arithmetic, explicit target scale and schema rounding. Preserve DERIVED/DEFAULTED, raw_text=null, union evidence and complete upstream transform chains then one rule step with version, rule_id, sorted direct dependencies, description rule_sha256:<Host recomputed hash of {version,field,rounding}>. Unsupported or unverified stays review; never fabricate/repair facts.'},text_format:{version:TEXT_FORMAT_VERSION,limits:TEXT_FORMAT_LIMITS,semantics:'text_format belongs to TEXT/ENUM only; full Unicode-scalar match without normalization; ^$ anchors, literals/classes/dot, ? and finite {n}/{n,m}; ASCII d/w/s escapes; no groups, alternation, lookaround, backreferences or unbounded quantifiers. Preserve the exact user-confirmed format. Mismatches require human review, not automatic repairs.'},
        normalization_rules:NORMALIZATION_RULES,normalization_inputs:'Exactly this field_id; each operation is recomputed in order.',
       evidence_offsets:'Source-global Unicode code points; exact trusted bbox only; excerpts must occur inside the declared range.',
       exclusions:'No automatic row exclusion; retain unapproved exclusions as NEEDS_REVIEW.',
       conditional_required:'required=true and nullable=true requires a top-level REQUIRED_IF; unknown conditions do not permit missing values.'}};
   const stream=await thread.runStreamed(JSON.stringify(control),{signal});
   let final='';let usage:Usage|null=null;let commands=0;let sawError=false;
   for await(const event of stream.events){
    if(event.type==='thread.started')await input.onThread?.(event.thread_id);
    else if(event.type==='turn.completed')usage=event.usage;
    else if(event.type==='turn.failed'||event.type==='error')sawError=true;
    else if(event.type==='item.completed'){
     if(event.item.type==='agent_message')final=event.item.text;
     else if(event.item.type==='web_search')invariant(false,'AGENT_TOOL_FORBIDDEN','本次处理不允许网页搜索。',422);
     else if(event.item.type==='command_execution'){invariant(++commands<=frozen.commands_max,'AGENT_COMMAND_BUDGET','超过本次处理命令预算。',422);await input.onProgress?.('PROCESSING');}
     else if(event.item.type==='mcp_tool_call')await input.onProgress?.('READING');
    }
   }
   await recorded.settle();
   invariant(!observationFailed,'TOOL_OBSERVATION_UNAVAILABLE','工具记录未可靠提交，不能交付本次结果。',503);
   invariant(!sawError&&usage&&thread.id&&broker.receipt.verified_requests>0&&broker.receipt.tools_discovered,
    'AGENT_TURN_FAILED','本次处理未完成真实模型或完整工具上下文校验。',503);
   const isolationReceipt={physical_probe:physical,process:await this.isolation.verify(scope),model_context:broker.receipt};
   let data=parseAgentJson(final);
   if(['BATCH','REPAIR'].includes(input.phase)&&(data as {protocol?:unknown})?.protocol==='P07-CANDIDATE-FILE-1'){
    const ref=z.object({protocol:z.literal('P07-CANDIDATE-FILE-1'),file_name:z.literal('candidate.json'),bytes:z.number().int().positive().max(40_000_000),
     sha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict().parse(data);
    const content=await this.store.read(`sessions/${input.sessionId}/work/candidate.json`,40_000_000);
    invariant(content.length===ref.bytes&&sha256(content)===ref.sha256,'AGENT_CANDIDATE_HASH_MISMATCH','批量候选文件摘要不符。',422);
    data=JSON.parse(content.toString('utf8'));
   }
   if(input.phase==='BOOTSTRAP')invariant((data as {protocol?:unknown;ready?:unknown})?.protocol==='P07-BOOTSTRAP-1'&&
    (data as {ready?:unknown}).ready===true,'SKILL_BOOTSTRAP_FAILED','完整业务技能初始化未完成。',503);
   else tools.assertAllRead();
   return {threadId:thread.id,data,units:tools.allUnits(),usage,receipt:{skill_manifest_sha256:this.skill.manifestHash,
    loaded_file_count:this.skill.fileCount,context_sha256:this.skill.contextHash,host_composition_verified:true,bootstrap_completed:true},isolationReceipt};
  }finally{observationAbort.abort();await broker?.close();await this.isolation.stop(input.sessionId);await recorded?.settle().catch(()=>undefined);}
 }
}
