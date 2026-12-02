import {z} from 'zod';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Application} from '../application.js';
import {sha256,newId} from '../shared/crypto.js';
import {invariant} from '../shared/errors.js';
import {one,insertRow} from '../db/database.js';
import {get} from '../domain/models.js';
import {authContextSchema,recoveryQuerySchema,recoveryCancelSchema,requestRecoverySchema} from '../shared/request-recovery.js';

/** Exact business routes only. No client-supplied route IDs or database identifiers. */
function resolveRoute(a:Application,method:string,path:string):{route:string;checkout?:string}{
 invariant(path.startsWith('/')&&!path.includes('#')&&!path.includes('%')&&!path.includes('\\')&&!path.includes('..'),'INVALID_RECOVERY_ROUTE','原请求路径无效。',400);
 const parts=path.split('?');invariant(parts.length<=2,'INVALID_RECOVERY_ROUTE','原请求路径无效。',400);
 const segments=parts[0]!.split('/');
 for(const op of a.contracts.operations){
  const code=op.operationId.slice(-2);if(op.public||['01','39','53','38','40','42','43'].includes(code)||op.method!==method)continue;
  const expected=op.path.split('/');if(expected.length!==segments.length||!expected.every((s,i)=>s.startsWith(':')?z.uuid().safeParse(segments[i]).success:s===segments[i]))continue;
  const query=new URLSearchParams(parts[1]??''),allowed=op.parameters.filter(p=>p.in==='query').map(p=>p.name);
  invariant([...query.keys()].every(k=>allowed.includes(k)&&query.getAll(k).length===1&&/^[1-9][0-9]{0,15}$/.test(query.get(k)!)),'INVALID_RECOVERY_ROUTE','原请求查询参数无效。',400);
  if(code==='13')return {route:'checkout:'+parts[0],checkout:segments.at(-2)!};
  return {route:op.operationId+':'+op.path};
 }
 const custom:[string,string,string][]=[
   ['/transport/v1/runs/','/issue-review-previews','transport:issue-review-preview:'],
   ['/transport/v1/runs/','/issue-reviews','transport:issue-review:'],
   ['/transport/v1/runs/','/bulk-decision-previews','transport:bulk-decision-preview:'],
   ['/transport/v1/runs/','/bulk-decisions','transport:bulk-decisions:'],
   ['/transport/v1/private-templates/','/copies','transport:private-schema-copy:'],
   ['/transport/v1/orders/','/reconfirm','transport:order-reconfirm:'],
  ['/transport/v1/runs/','/rework-sessions','transport:prepare-rework:'],
  ['/transport/v1/runs/','/correction-sessions','transport:correction-session:'],
  ['/transport/v1/corrections/','/runs','transport:correction-run:'],
  ['/transport/v1/data-deletion-requests/','/retry','transport:retry-deletion:'],
  ['/transport/v1/uploads/','/resume','transport:upload-resume:'],
  ['/transport/v1/uploads/','/abandon','transport:upload-abandon:']];
 if(method==='POST')for(const [prefix,suffix,route]of custom)if(path.startsWith(prefix)&&path.endsWith(suffix)){
  const id=path.slice(prefix.length,-suffix.length);if(z.uuid().safeParse(id).success)return {route:route+id};
 }
 invariant(false,'INVALID_RECOVERY_ROUTE','此动作不提供原请求恢复。',400);
}
export function registerRecoveryRoutes(app:FastifyInstance,a:Application,bearer:(req:FastifyRequest)=>string){
 app.get('/transport/v1/auth/context',async req=>{const actor=await a.auth.authenticate(bearer(req));return a.db.withOwner(actor.owner,async tx=>{
  const account=await get<{status:string}>(tx,'accounts',actor.owner);
  const consent=account.status==='ACTIVE'?await one<{id:string}>(tx,"SELECT c.id FROM p07.consents c JOIN p07.privacy_policies p ON p.id=c.policy_id WHERE c.scope='PROCESS_DATA' AND c.action='GRANT' AND p.policy_version=$1 AND NOT EXISTS(SELECT 1 FROM p07.consents newer WHERE newer.owner_id=c.owner_id AND newer.scope=c.scope AND newer.effective_at>c.effective_at AND newer.action='WITHDRAW') ORDER BY c.effective_at DESC LIMIT 1",[a.config.P07_POLICY_VERSION]):undefined;
  return {request_id:req.id,data:authContextSchema.parse({account_id:actor.owner,provider:actor.provider,app_alias:actor.appAlias,status:account.status,process_consent_id:consent?.id??null})};
 });});
 const observe=async(req:FastifyRequest,cancel:boolean)=>{
  const actor=await a.auth.authenticate(bearer(req)),key=z.uuid().parse((req.params as {key:string}).key);
  const input=cancel?recoveryCancelSchema.parse(req.body):recoveryQuerySchema.parse(req.query),resolved=resolveRoute(a,input.method,input.path);
  return a.db.withOwner(actor.owner,async tx=>{
   const account=await get<{status:string}>(tx,'accounts',actor.owner);
   invariant(['ACTIVE','DELETION_PENDING','CLOSED'].includes(account.status),'ACCOUNT_UNAVAILABLE','当前账号不可查询。',403);
   if(account.status!=='ACTIVE')invariant(input.path.startsWith('/v1/p07/data-deletion-requests')||input.path.startsWith('/transport/v1/data-deletion-requests/'),'ACCOUNT_UNAVAILABLE','当前账号只能核对删除进度。',403);
   const view=(status:'COMMITTED'|'RETIRED'|'CANCELED'|'NOT_OBSERVED'|'BUSY'|'LEGACY_UNAVAILABLE'|'ORDER_REFERENCE',references:unknown={},supported=!resolved.checkout)=>({request_id:req.id,data:requestRecoverySchema.parse({protocol:'P07-REQUEST-RECOVERY-1',status,references,replay_allowed:false,cancel_supported:supported,observed_at:new Date().toISOString()})});
   if(resolved.checkout){
    invariant(!cancel,'RECOVERY_CANCEL_UNSUPPORTED','收银未知状态必须查询原订单，不能停止或重收。',409);
    const order=await get<{id:string}>(tx,'orders',z.uuid().parse(resolved.checkout));
    // This proves only the original order reference, never successful checkout/payment. No merchant request is sent.
    return view('ORDER_REFERENCE',{order_id:order.id},false);
   }
   const keyHash=sha256(key),lock=actor.owner+resolved.route+keyHash;
   const got=await one<{ok:boolean}>(tx,'SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) ok',[lock]);
   if(!got?.ok)return view('BUSY');
   const row=await one<{recovery_method:string|null;recovery_path:string|null;recovery_sha256:string|null;recovery_refs:unknown;canceled_at:Date|null;response_body:unknown;expires_at:Date}>(tx,
    'SELECT recovery_method,recovery_path,recovery_sha256,recovery_refs,canceled_at,response_body,expires_at FROM p07.idempotency_records WHERE owner_id=$1 AND route_id=$2 AND key_hash=$3',[actor.owner,resolved.route,keyHash]);
   if(row){
    if(!row.recovery_sha256)return view('LEGACY_UNAVAILABLE');
    invariant(row.recovery_method===input.method&&row.recovery_path===input.path&&row.recovery_sha256===input.intent_sha256,'RECOVERY_IDENTITY_CONFLICT','原请求方法、路径或摘要不同，不能据此恢复。',409);
    return view(row.canceled_at?'CANCELED':row.response_body===null||row.expires_at.getTime()<=Date.now()?'RETIRED':'COMMITTED',row.recovery_refs);
   }
   if(!cancel)return view('NOT_OBSERVED');
   await insertRow(tx,'idempotency_records',{id:newId(),owner_id:actor.owner,route_id:resolved.route,key_hash:keyHash,request_sha256:input.intent_sha256,
    recovery_method:input.method,recovery_path:input.path,recovery_sha256:input.intent_sha256,recovery_refs:{},canceled_at:new Date(),
    response_body:null,state:'COMPLETED',response_status:409,expires_at:new Date(Date.now()+86400000)});
   return view('CANCELED');
  });
 };
 app.get('/transport/v1/request-recovery/:key',req=>observe(req,false));
 app.post('/transport/v1/request-recovery/:key/cancel',req=>observe(req,true));
}
