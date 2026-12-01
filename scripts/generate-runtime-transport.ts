import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {z} from 'zod';
import {PROJECT_ROOT} from '../src/shared/config.js';
import {progressQuerySchema,progressEnvelopeSchema,publicErrorEnvelopeSchema} from '../src/shared/progress.js';
import {toolObservationSchema} from '../src/agent/observations.js';

// Additive implementation contract; never edits the frozen 56-operation API.
const contracts={protocol:'P07-IMPLEMENTATION-TRANSPORT-1',source:'src/shared/progress.ts + src/agent/observations.ts',
 scope:'JSON schema projects structural bounds; cross-field invariants remain enforced by the source Zod refinements.',
 routes:[{method:'GET',path:'/transport/v1/agent-sessions/{session_id}/events',query:'ProgressQuery',response:'ProgressEnvelope',authorization:'CURRENT_OWNER_ACTIVE_ACCOUNT'}],
 schemas:{ProgressQuery:z.toJSONSchema(progressQuerySchema,{target:'draft-2020-12',io:'input'}),
  ProgressEnvelope:z.toJSONSchema(progressEnvelopeSchema,{target:'draft-2020-12'}),
  PublicErrorEnvelope:z.toJSONSchema(publicErrorEnvelopeSchema,{target:'draft-2020-12'}),
  ToolObservation:z.toJSONSchema(toolObservationSchema,{target:'draft-2020-12'})}};
const directory=join(PROJECT_ROOT,'assets/implementation/contracts');await mkdir(directory,{recursive:true});
await writeFile(join(directory,'runtime-transport.v1.schema.json'),JSON.stringify(contracts,null,2)+'\n');
console.log(JSON.stringify({status:'GENERATED_IMPLEMENTATION_CONTRACT_ONLY',schemas:Object.keys(contracts.schemas),frozen_api_changed:false}));
