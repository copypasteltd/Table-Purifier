import {z} from 'zod';
import {privateConsent,privateVersion,verifyPrivateVersion,type PrivateVersion} from './private-schema.js';
import {PRIVATE_SCHEMA_PROTOCOL} from '../shared/private-schema-contract.js';
import {readOpaquePayload,opaquePayload} from '../shared/crypto.js';
import type { Transaction } from '../db/database.js';
import { insertRow,one } from '../db/database.js';
import type { Body,Contracts,Schema } from '../shared/contracts.js';
import { contentHash,newId } from '../shared/crypto.js';
import { assertVersion,invariant,notFound } from '../shared/errors.js';
import { validateSchema } from '../validation/schema.js';
import type { LocalStore } from '../storage/local-store.js';
import { get,type Actor,type BindingRow,type OrderRow,type TaskRow } from './models.js';
import type { TaskService } from './task-service.js';
import type { CommerceService } from './commerce-service.js';
import type { Page,ResultService } from './result-service.js';

interface Template {id:string;name:string;version:number;current_template_version_id:string;deleted_at:Date|null;updated_at:Date;}
/** Inspect only content-bearing rule values, never serialized property names, UUIDs or boolean syntax. */
function valueRuleContent(rule:NonNullable<Schema['SchemaField']['value_rule']>):string[]{
 const text=[rule.reason,...(rule.mode==='DEFAULT'?[rule.missing_text]:[])],nodes=[rule.expression];
 if(rule.mode==='DEFAULT'&&(typeof rule.when.equals==='string'||typeof rule.when.equals==='number'))text.push(String(rule.when.equals));
 while(nodes.length){const node=nodes.pop()!;if(node.op==='CONST'&&(typeof node.value==='string'||typeof node.value==='number'))text.push(String(node.value));
  if('args' in node)nodes.push(...node.args);
 }
 return text;
}
const SENSITIVE=/(?:\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b|(?<!\d)1[3-9]\d{9}(?!\d)|(?<!\d)\d{17}[\dXx](?!\d)|(?:身份证|银行卡|收件地址|联系电话)[：:]\s*\S+)/u;

/** Saves schema definitions only. No records, examples, evidence or source bodies enter the template store. */
export class LibraryService {
 constructor(readonly contracts:Contracts,readonly store:LocalStore,readonly tasks:TaskService,readonly commerce:CommerceService,readonly results:ResultService){}
 async consent(tx:Transaction,id:string,scope:string):Promise<void>{
   await privateConsent(tx,(await one<{owner:string}>(tx,"SELECT current_setting('p07.owner_id') owner"))!.owner,this.tasks.config.P07_POLICY_VERSION,id,scope);
 }
 async pureSchema(tx:Transaction,schema:Schema['SchemaDefinition'],name:string,binding?:BindingRow):Promise<Schema['SchemaDefinition']>{
  this.contracts.validate('SchemaDefinition',schema);validateSchema(schema);
  const text=JSON.stringify({name,schema});invariant(!SENSITIVE.test(text),'TEMPLATE_REVIEW_REQUIRED','规范描述可能包含个人资料，请移除具体事实后再保存。',422);
  if(binding){const values=(await tx.query<{raw_text:string}>(`SELECT DISTINCT v.raw_text FROM p07.field_values v JOIN p07.records r ON r.id=v.record_id
    JOIN p07.result_versions x ON x.id=r.result_id WHERE x.binding_id=$1 AND length(v.raw_text)>=4 LIMIT 5000`,[binding.id])).rows;
   const labels=[name,schema.purpose,schema.row_kind,...schema.fields.flatMap(f=>[f.label,f.description,...f.enum_values??[],...(f.text_format?[f.text_format.pattern]:[]),...(f.value_rule?valueRuleContent(f.value_rule):[])])];
   invariant(!values.some(v=>labels.some(label=>label.includes(v.raw_text))),'TEMPLATE_REVIEW_REQUIRED','规范中包含本次记录的具体取值，请修改字段说明后保存。',422);
  }
  // Explicit allowlist; validation rejects unrecognized properties before projection.
  return {schema_id:schema.schema_id,version:schema.version,origin:'PRIVATE_TEMPLATE',purpose:schema.purpose,row_kind:schema.row_kind,
   fields:schema.fields.map(f=>({field_id:f.field_id,label:f.label,order:f.order,type:f.type,required:f.required,nullable:f.nullable,
    unit:f.unit,description:f.description,...(f.scale!==undefined?{scale:f.scale}:{}),...(f.enum_values?{enum_values:[...f.enum_values]}:{}),
    ...(f.closed_enum!==undefined?{closed_enum:f.closed_enum}:{}),...(f.text_format?{text_format:{...f.text_format}}:{}),...(f.value_rule?{value_rule:structuredClone(f.value_rule)}:{})})),identity_keys:[...schema.identity_keys],rules:structuredClone(schema.rules),
   locale:schema.locale,timezone:schema.timezone,rounding:schema.rounding,export_policy:{...schema.export_policy}};
 }
 async save(tx:Transaction,actor:Actor,body:Body<'32'>):Promise<Schema['PrivateTemplate']>{
  const binding=await get<BindingRow>(tx,'schema_bindings',body.binding_id);const task=await get<TaskRow>(tx,'tasks',binding.task_id);if(task.deleted_at)notFound();
  await this.consent(tx,body.policy_consent_id,'SAVE_PRIVATE_TEMPLATE');
  const schema=await this.pureSchema(tx,binding.content,body.name,binding),id=newId(),versionId=newId();
  // Resolve the existing immediate circular foreign keys without weakening either constraint.
  // The unpointed head is visible only inside this transaction; version failure rolls it back.
  await insertRow(tx,'private_templates',{id,owner_id:actor.owner,name:body.name,current_template_version_id:null});
  await this.version(tx,actor,id,versionId,1,schema,body.policy_consent_id,body.name);
  await tx.query('UPDATE p07.private_templates SET current_template_version_id=$2 WHERE id=$1',[id,versionId]);return this.read(tx,id);
 }
 private async version(tx:Transaction,actor:Actor,templateId:string,id:string,version:number,schema:Schema['SchemaDefinition'],consentId:string,name:string,source?:PrivateVersion){
  await insertRow(tx,'private_template_versions',{id,owner_id:actor.owner,template_id:templateId,version,content:schema,content_sha256:contentHash(schema),
   sanitizer_version:'P07-PURE-SCHEMA-1',consent_id:consentId,name_at_save:name,copied_from_version_id:source?.id??null,copied_from_sha256:source?.content_sha256??null});
 }
 async read(tx:Transaction,id:string):Promise<Schema['PrivateTemplate']>{
  const template=await get<Template>(tx,'private_templates',id);if(template.deleted_at)notFound();
  const v=verifyPrivateVersion(await get<PrivateVersion>(tx,'private_template_versions',template.current_template_version_id));invariant(v.template_id===id&&v.version===template.version,'PRIVATE_SCHEMA_HEAD_INVALID','规范当前版本关联不符。',409);
  return {template_id:id,template_version_id:v.id,content_sha256:v.content_sha256,version:template.version,name:template.name,schema:v.content,sanitizer_version:v.sanitizer_version,updated_at:template.updated_at.toISOString()};
 }
 async update(tx:Transaction,actor:Actor,id:string,body:Body<'48'>):Promise<Schema['PrivateTemplate']>{
  await this.consent(tx,body.policy_consent_id,'SAVE_PRIVATE_TEMPLATE');
  const t=await get<Template>(tx,'private_templates',id,true);if(t.deleted_at)notFound();assertVersion(t.version,body.expected_template_version,'template_version');
  const schema=await this.pureSchema(tx,body.schema,body.name);
  const versionId=newId();await this.version(tx,actor,id,versionId,t.version+1,schema,body.policy_consent_id,body.name);
  await tx.query('UPDATE p07.private_templates SET name=$2,version=version+1,current_template_version_id=$3,updated_at=now() WHERE id=$1',[id,body.name,versionId]);return this.read(tx,id);
 }
 async readVersion(tx:Transaction,id:string,versionId:string):Promise<Schema['PrivateTemplateVersion']>{
  const {head,version}=await privateVersion(tx,versionId);if(head.id!==id)notFound();
  return this.contracts.validate('PrivateTemplateVersion',{protocol:PRIVATE_SCHEMA_PROTOCOL,template_id:id,template_version_id:version.id,version:version.version,name_at_save:version.name_at_save,content_sha256:version.content_sha256,sanitizer_version:version.sanitizer_version,created_at:version.created_at.toISOString(),copied_from_version_id:version.copied_from_version_id,copied_from_sha256:version.copied_from_sha256,head_version:head.version,name:head.name,schema:version.content},true);
 }
 async history(tx:Transaction,actor:Actor,id:string,page:{limit?:number;cursor?:string}):Promise<Schema['PrivateTemplateHistory']>{
  const head=await get<Template>(tx,'private_templates',id);if(head.deleted_at)notFound();const limit=page.limit??10;invariant(Number.isSafeInteger(limit)&&limit>=1&&limit<=20,'INVALID_REQUEST','历史分页每次一至二十项。',400);
  let snapshot=head.version,before=head.version+1;invariant(Number.isSafeInteger(before),'VERSION_LIMIT','历史版本超出可分页范围。',409);
  if(page.cursor){const c=z.object({protocol:z.literal('P07-PRIVATE-HISTORY-CURSOR-1'),owner:z.uuid(),template:z.uuid(),snapshot:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),before:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),expires:z.number().int().positive()}).strict().parse(readOpaquePayload(this.tasks.config.P07_TOKEN_SECRET,page.cursor));
   invariant(c.owner===actor.owner&&c.template===id&&c.snapshot<=head.version&&c.before<=c.snapshot+1&&c.expires>Date.now(),'CURSOR_SCOPE_MISMATCH','版本历史游标不属于当前规范或已过期。',409);snapshot=c.snapshot;before=c.before;
  }
  const rows=(await tx.query<PrivateVersion>('SELECT id,template_id,version,content_sha256,sanitizer_version,name_at_save,created_at,copied_from_version_id,copied_from_sha256 FROM p07.private_template_versions WHERE template_id=$1 AND version<=$2 AND version<$3 ORDER BY version DESC LIMIT $4',[id,snapshot,before,limit+1])).rows,slice=rows.slice(0,limit);
  const versions=slice.map(v=>({template_id:id,template_version_id:v.id,version:v.version,name_at_save:v.name_at_save,content_sha256:v.content_sha256,sanitizer_version:v.sanitizer_version,created_at:v.created_at.toISOString(),copied_from_version_id:v.copied_from_version_id,copied_from_sha256:v.copied_from_sha256}));
  return this.contracts.validate('PrivateTemplateHistory',{protocol:'P07-PRIVATE-SCHEMA-HISTORY-1',template_id:id,head_version:head.version,snapshot_version:snapshot,versions,next_cursor:rows.length>limit?opaquePayload(this.tasks.config.P07_TOKEN_SECRET,{protocol:'P07-PRIVATE-HISTORY-CURSOR-1',owner:actor.owner,template:id,snapshot,before:slice.at(-1)!.version,expires:Date.now()+900000}):null},true);
 }
 async copyVersion(tx:Transaction,actor:Actor,id:string,body:Schema['PrivateTemplateCopyRequest']):Promise<Schema['PrivateTemplate']>{
  this.contracts.validate('PrivateTemplateCopyRequest',body);await this.consent(tx,body.policy_consent_id,'SAVE_PRIVATE_TEMPLATE');const {head,version}=await privateVersion(tx,body.source_version_id,true);if(head.id!==id)notFound();
  invariant(body.confirm===true&&version.content_sha256===body.expected_source_sha256,'PRIVATE_SCHEMA_VERSION_STALE','请重新读取并明确选择需要复制的版本。',409);
  const pure=await this.pureSchema(tx,version.content,body.name),copyId=newId(),versionId=newId(),schema={...pure,schema_id:newId(),version:1};
  await insertRow(tx,'private_templates',{id:copyId,owner_id:actor.owner,name:body.name,current_template_version_id:null});await this.version(tx,actor,copyId,versionId,1,schema,body.policy_consent_id,body.name,version);await tx.query('UPDATE p07.private_templates SET current_template_version_id=$2 WHERE id=$1',[copyId,versionId]);return this.read(tx,copyId);
 }
 async remove(tx:Transaction,id:string,expected:number):Promise<Schema['Data49']>{
  const t=await get<Template>(tx,'private_templates',id,true);assertVersion(t.version,expected,'template_version');
  await tx.query('UPDATE p07.private_templates SET deleted_at=coalesce(deleted_at,now()),updated_at=now() WHERE id=$1',[id]);
  return {template_id:id,future_reuse_revoked:true,historical_bindings_retained:true};
 }
 async list(tx:Transaction,actor:Actor,page:Page,filter?:string):Promise<Schema['Data34']>{
  const scope={kind:'templates',query:filter??null},after=this.results.after(actor.owner,scope,page.cursor);const limit=page.limit??20;
  invariant(after===null||typeof after==='string','CURSOR_SCOPE_MISMATCH','翻页位置无效。',400);
  const rows=(await tx.query<{id:string}>(`SELECT id FROM p07.private_templates WHERE deleted_at IS NULL AND($1::uuid IS NULL OR id>$1)
   AND($2::text IS NULL OR position(lower($2) IN lower(name))>0) ORDER BY id LIMIT $3`,[after,filter??null,limit+1])).rows;
  const items=[];for(const row of rows.slice(0,limit))items.push(await this.read(tx,row.id));
  return {items,next_cursor:rows.length>limit?this.results.cursor(actor.owner,scope,rows[limit-1]!.id):null};
 }
 async listTasks(tx:Transaction,actor:Actor,page:Page,mode?:string):Promise<Schema['Data44']>{
  const scope={kind:'tasks',mode:mode??null},after=this.results.after(actor.owner,scope,page.cursor),limit=page.limit??20;
  const rows=(await tx.query<{id:string}>(`SELECT id FROM p07.tasks WHERE deleted_at IS NULL AND($1::uuid IS NULL OR id>$1)
   AND($2::text IS NULL OR mode=$2) ORDER BY id LIMIT $3`,[after,mode??null,limit+1])).rows;
  const items=[];for(const row of rows.slice(0,limit))items.push(await this.tasks.view(tx,row.id));
  return {items,next_cursor:rows.length>limit?this.results.cursor(actor.owner,scope,rows[limit-1]!.id):null};
 }
 async listOrders(tx:Transaction,actor:Actor,page:Page,status?:string):Promise<Schema['Data51']>{
  const scope={kind:'orders',status:status??null},after=this.results.after(actor.owner,scope,page.cursor),limit=page.limit??20;
  const rows=(await tx.query<OrderRow>(`SELECT * FROM p07.orders WHERE ($1::uuid IS NULL OR id>$1) AND($2::text IS NULL OR payment_status=$2) ORDER BY id LIMIT $3`,[after,status??null,limit+1])).rows;
  return {items:await Promise.all(rows.slice(0,limit).map(r=>this.commerce.currentOrderView(tx,actor,r))),next_cursor:rows.length>limit?this.results.cursor(actor.owner,scope,rows[limit-1]!.id):null};
 }
 async ticket(tx:Transaction,actor:Actor,body:Body<'52'>|Body<'31'>,orderId?:string):Promise<Schema['Ticket']>{
  if(orderId)await get(tx,'orders',orderId);
  if(body.task_id){const task=await get<TaskRow>(tx,'tasks',body.task_id);if(task.deleted_at)notFound();if('expected_task_version' in body)assertVersion(task.version,body.expected_task_version!,'task_version');
   if(orderId)invariant(await one(tx,'SELECT o.id FROM p07.orders o JOIN p07.processing_contracts c ON c.id=o.contract_id WHERE o.id=$1 AND c.task_id=$2',[orderId,task.id]),'TICKET_SCOPE_MISMATCH','订单与任务不匹配。',403);}
  invariant(!body.content_access_opt_in||body.task_id,'TASK_REQUIRED','资料访问授权需要明确指定任务。',400);
  const id=newId(),key=`support/${actor.owner}/${id}.txt`;await this.store.write(key,Buffer.from(body.note));
  await insertRow(tx,'support_tickets',{id,owner_id:actor.owner,order_id:orderId??null,task_id:body.task_id??null,category:body.category,note_object_key:key,status:'OPEN'});
  const expires=body.content_access_opt_in?new Date(Date.now()+86400_000):null;
  if(expires)await insertRow(tx,'support_access_grants',{id:newId(),owner_id:actor.owner,ticket_id:id,task_id:body.task_id!,operator_subject:'P07_SUPPORT',purpose:body.category,expires_at:expires});
  return {ticket_id:id,status:'OPEN',content_access_expires_at:expires?.toISOString()??null};
 }
}
