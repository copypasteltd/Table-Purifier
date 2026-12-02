const uuid={type:'string',format:'uuid'},hash={type:'string',pattern:'^[a-f0-9]{64}$'},version={type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER},date={type:'string',format:'date-time'},name={type:'string',minLength:1,maxLength:200},nullable=(value:object)=>({anyOf:[value,{type:'null'}]});
export const PRIVATE_SCHEMA_PROTOCOL='P07-PRIVATE-SCHEMA-VERSION-1' as const;
const metadata={template_id:uuid,template_version_id:uuid,version,name_at_save:nullable(name),content_sha256:hash,sanitizer_version:name,created_at:date,copied_from_version_id:nullable(uuid),copied_from_sha256:nullable(hash)};
const privateReference={type:'object',additionalProperties:false,properties:{template_id:uuid,template_version_id:uuid,version,content_sha256:hash,name_at_save:nullable(name)},required:['template_id','template_version_id','version','content_sha256','name_at_save']};
export const privateSchemaDefinitions={
 PrivateTemplateVersion:{type:'object',additionalProperties:false,properties:{protocol:{const:PRIVATE_SCHEMA_PROTOCOL},...metadata,head_version:version,name,schema:{$ref:'#/components/schemas/SchemaDefinition'}},required:['protocol',...Object.keys(metadata),'head_version','name','schema']},
 PrivateTemplateHistory:{type:'object',additionalProperties:false,properties:{protocol:{const:'P07-PRIVATE-SCHEMA-HISTORY-1'},template_id:uuid,head_version:version,snapshot_version:version,versions:{type:'array',maxItems:20,items:{type:'object',additionalProperties:false,properties:metadata,required:Object.keys(metadata)}},next_cursor:nullable({type:'string',minLength:1,maxLength:3000})},required:['protocol','template_id','head_version','snapshot_version','versions','next_cursor']},
 PrivateTemplateCopyRequest:{type:'object',additionalProperties:false,properties:{source_version_id:uuid,expected_source_sha256:hash,name,policy_consent_id:uuid,confirm:{const:true}},required:['source_version_id','expected_source_sha256','name','policy_consent_id','confirm']}
};
export const privateSchemaContractExtension={protocol:PRIVATE_SCHEMA_PROTOCOL,reuse_scope:'REUSE_PRIVATE_TEMPLATE',reuse_grant_seconds:900,definitions:privateSchemaDefinitions,extensions:{StandardDraft:{private_template_reference:nullable(privateReference)},PrivateTemplate:{template_version_id:uuid,content_sha256:hash},Request07:{reuse_consent_id:uuid,private_template_sha256:hash}}};
export function extendPrivateSchemaContracts(schemas:Record<string,object>){
 for(const [key,value]of Object.entries(privateSchemaDefinitions)){if(schemas[key])throw new Error('Private schema contract already exists.');schemas[key]=structuredClone(value);}
 Object.assign((schemas.StandardDraft as {properties:object}).properties,structuredClone(privateSchemaContractExtension.extensions.StandardDraft));
 Object.assign((schemas.PrivateTemplate as {properties:object}).properties,structuredClone(privateSchemaContractExtension.extensions.PrivateTemplate));
 const request=schemas.Request07 as {properties:Record<string,object>;allOf?:object[]};Object.assign(request.properties,structuredClone(privateSchemaContractExtension.extensions.Request07));
 request.allOf=[{if:{required:['private_template_version_id']},then:{required:['reuse_consent_id','private_template_sha256']},else:{not:{anyOf:[{required:['reuse_consent_id']},{required:['private_template_sha256']}]}}}];
}
