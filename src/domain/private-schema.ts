import type {Transaction} from '../db/database.js';
import {get} from './models.js';
import {one} from '../db/database.js';
import {contentHash} from '../shared/crypto.js';
import {invariant,notFound} from '../shared/errors.js';
import type {Schema} from '../shared/contracts.js';
import {validateSchema} from '../validation/schema.js';
export const REUSE_PRIVATE_SCHEMA_SCOPE='REUSE_PRIVATE_TEMPLATE';
export const PRIVATE_REUSE_CONSENT_SECONDS=900;
export interface PrivateHead {id:string;name:string;version:number;current_template_version_id:string|null;deleted_at:Date|null;updated_at:Date;}
export interface PrivateVersion {id:string;template_id:string;version:number;content:Schema['SchemaDefinition'];content_sha256:string;sanitizer_version:string;consent_id:string;created_at:Date;name_at_save:string|null;copied_from_version_id:string|null;copied_from_sha256:string|null;}
export async function privateConsentLock(tx:Transaction,owner:string,scope:string,write=false){await tx.query('SELECT '+(write?'pg_advisory_xact_lock':'pg_advisory_xact_lock_shared')+'(hashtextextended($1,0))',[owner+':private-schema-consent:'+scope]);}
export async function privateConsent(tx:Transaction,owner:string,policyVersion:string,id:string,scope:string){
 await privateConsentLock(tx,owner,scope);
 const row=await one(tx,"SELECT c.id FROM p07.consents c JOIN p07.privacy_policies p ON p.id=c.policy_id WHERE c.owner_id=$1 AND c.id=$2 AND c.scope=$3 AND c.action='GRANT' AND c.effective_at<=clock_timestamp() AND p.effective_at<=clock_timestamp() AND p.policy_version=$4 AND EXISTS(SELECT 1 FROM p07.accounts a WHERE a.id=c.owner_id AND a.status='ACTIVE') AND ($3<>'REUSE_PRIVATE_TEMPLATE' OR c.effective_at>clock_timestamp()-interval '15 minutes') AND NOT EXISTS(SELECT 1 FROM p07.consents n WHERE n.owner_id=c.owner_id AND n.scope=c.scope AND n.action='WITHDRAW' AND n.effective_at>=c.effective_at)",[owner,id,scope,policyVersion]);
 invariant(row,'CONSENT_REQUIRED','请阅读当前说明并明确确认本次保存或复用用途；复用同意15分钟内有效，撤回后不可沿用。',403);
}
export function verifyPrivateVersion(row:PrivateVersion){invariant(contentHash(row.content)===row.content_sha256,'PRIVATE_SCHEMA_HASH_MISMATCH','私有规范版本完整性校验不符，不能复制或复用。',409);validateSchema(row.content);return row;}
export async function privateVersion(tx:Transaction,versionId:string,lock=false){
 const version=await get<PrivateVersion>(tx,'private_template_versions',versionId),head=await get<PrivateHead>(tx,'private_templates',version.template_id,lock);if(head.deleted_at)notFound();verifyPrivateVersion(version);return {head,version};
}

export async function bindPrivateReuse(tx:Transaction,consentId:string,taskId:string,version:PrivateVersion){
 const row=await one<{reuse_task_id:string|null;reuse_template_version_id:string|null;reuse_content_sha256:string|null}>(tx,'SELECT reuse_task_id,reuse_template_version_id,reuse_content_sha256 FROM p07.consents WHERE id=$1 FOR UPDATE',[consentId]);invariant(row,'CONSENT_REQUIRED','复用同意不存在或不属于当前账号。',403);
 invariant(row.reuse_task_id===null||row.reuse_task_id===taskId&&row.reuse_template_version_id===version.id&&row.reuse_content_sha256===version.content_sha256,'PRIVATE_SCHEMA_REUSE_SCOPE_MISMATCH','这次复用同意已绑定另一任务或版本，请重新明确同意。',409);
 if(row.reuse_task_id===null)await tx.query('UPDATE p07.consents SET reuse_task_id=$2,reuse_template_version_id=$3,reuse_content_sha256=$4 WHERE id=$1',[consentId,taskId,version.id,version.content_sha256]);
}
