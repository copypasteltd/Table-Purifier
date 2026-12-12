import {z} from 'zod';
import {canonicalJson,sha256} from './crypto.js';
export const RECOVERY_REF_KEYS=['session_id','task_id','run_id','order_id','operation_id','template_id','deletion_request_id','upload_id','source_id','contract_id','binding_id','quote_id','ticket_id','consent_id','authorization_id','preview_id','revision_intent_id'] as const;
export const recoveryReferencesSchema=z.object(Object.fromEntries(RECOVERY_REF_KEYS.map(k=>[k,z.uuid().optional()]))).strict();
export type RecoveryReferences=Partial<Record<typeof RECOVERY_REF_KEYS[number],string>>;
export const authContextSchema=z.object({account_id:z.uuid(),provider:z.enum(['ALIPAY','DOUYIN']),app_alias:z.string().min(1).max(200),status:z.enum(['ACTIVE','DELETION_PENDING','CLOSED']),process_consent_id:z.uuid().nullable()}).strict();
export interface RequestRecoveryIdentity {method:'POST'|'DELETE';path:string;sha256:string;}
export const recoveryQuerySchema=z.object({method:z.enum(['POST','DELETE']),path:z.string().min(1).max(1400),intent_sha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
export const recoveryCancelSchema=recoveryQuerySchema.extend({confirm:z.literal(true)}).strict();
export const requestRecoverySchema=z.object({protocol:z.literal('P07-REQUEST-RECOVERY-1'),status:z.enum(['COMMITTED','RETIRED','CANCELED','NOT_OBSERVED','BUSY','LEGACY_UNAVAILABLE','ORDER_REFERENCE']),references:recoveryReferencesSchema,
 replay_allowed:z.literal(false),cancel_supported:z.boolean(),observed_at:z.iso.datetime()}).strict();
export function intentDigest(method:string,path:string,body:unknown,key:string){return sha256('P07-INTENT-1\n'+key+'\n'+method+'\n'+path+'\n'+canonicalJson(body??null));}
export function recoveryRefs(method:string,path:string,payload:unknown,response:unknown,sessionId?:string):RecoveryReferences{
 const refs:RecoveryReferences={};const add=(key:string,value:unknown)=>{if(RECOVERY_REF_KEYS.includes(key as never)&&z.uuid().safeParse(value).success)refs[key as keyof RecoveryReferences]=value as string;};
 for(const object of [payload,response])if(object&&typeof object==='object'&&!Array.isArray(object)){
  const row=object as Record<string,unknown>;for(const key of RECOVERY_REF_KEYS)add(key,row[key]);
  add('session_id',row.agent_session_id??row.new_session_id??row.session_id);if(row.preview&&typeof row.preview==='object')add('preview_id',(row.preview as Record<string,unknown>).preview_id);
  if(object===response&&method==='POST'&&path.endsWith('/sources')&&row.received_source&&typeof row.received_source==='object')
   add('source_id',(row.received_source as Record<string,unknown>).source_id);
  if(row.operation&&typeof row.operation==='object')add('operation_id',(row.operation as Record<string,unknown>).operation_id);
 }
 if(sessionId&&!refs.session_id)add('session_id',sessionId);
 const match=/^\/(?:v1\/p07|transport\/v1)\/(tasks|agent-sessions|runs|orders|private-templates|uploads|data-deletion-requests)\/([a-f0-9-]{36})(?:\/|$|\?)/i.exec(path);
 if(match){const key:Record<string,string>={tasks:'task_id','agent-sessions':'session_id',runs:'run_id',orders:'order_id','private-templates':'template_id',uploads:'upload_id','data-deletion-requests':'deletion_request_id'};if(!(method==='POST'&&match[1]==='private-templates'&&path.endsWith('/copies')&&refs.template_id))add(key[match[1]!]!,match[2]);}
 return recoveryReferencesSchema.parse(refs);
}
