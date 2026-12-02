/** Explicit additive schema-change projection; no mutations to frozen DEV3. */
const id={type:'string',minLength:1,maxLength:200},hash={type:'string',pattern:'^[0-9a-f]{64}$'},uuid={type:'string',format:'uuid'},version={type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER};
const nullable=(schema:object)=>({anyOf:[schema,{type:'null'}]});
export const SCHEMA_CHANGE_VERSION='P07-SCHEMA-CHANGE-1' as const;
export const schemaChangeJsonSchema={type:'object',additionalProperties:false,properties:{
 protocol:{const:SCHEMA_CHANGE_VERSION},sha256:hash,base_proposal_id:uuid,base_proposal_version:version,
 before_schema_sha256:hash,after_schema_sha256:hash,
 before_goal:nullable({type:'string',maxLength:1000}),after_goal:nullable({type:'string',maxLength:1000}),before_goal_version:version,after_goal_version:version,
 before_source_set_sha256:hash,after_source_set_sha256:hash,
 field_changes:{type:'array',maxItems:100,items:{type:'object',additionalProperties:false,properties:{field_id:id,kind:{enum:['ADDED','REMOVED','UPDATED']},properties:{type:'array',minItems:1,maxItems:20,uniqueItems:true,items:id},before:nullable({$ref:'#/components/schemas/SchemaField'}),after:nullable({$ref:'#/components/schemas/SchemaField'})},required:['field_id','kind','properties','before','after']}},
 global_changes:{type:'array',maxItems:20,items:{type:'object',additionalProperties:false,properties:{property:id,before_json:{type:'string',maxLength:250000},after_json:{type:'string',maxLength:250000}},required:['property','before_json','after_json']}},
 impact_scope:{const:'BEFORE_PREVIEW_SAMPLE_ONLY'},before_preview_count:{type:'integer',minimum:0,maximum:5},after_preview_count:{type:'integer',minimum:0,maximum:5},
 before_estimated_records:nullable({type:'integer',minimum:0,maximum:1000}),after_estimated_records:nullable({type:'integer',minimum:0,maximum:1000}),
 sample_impacts:{type:'array',maxItems:5,items:{type:'object',additionalProperties:false,properties:{record_id:uuid,changed_field_ids:{type:'array',maxItems:100,uniqueItems:true,items:id},removed_non_null_field_ids:{type:'array',maxItems:50,uniqueItems:true,items:id},invalid_under_new_schema:{type:'array',maxItems:50,uniqueItems:true,items:id}},required:['record_id','changed_field_ids','removed_non_null_field_ids','invalid_under_new_schema']}},
 unknowns:{type:'array',minItems:1,maxItems:10,uniqueItems:true,items:{enum:['ALL_RECORD_IMPACT_NOT_ESTABLISHED','SAMPLE_IDENTITIES_NOT_ALIGNED','SEMANTIC_MEMBERSHIP_NOT_ASSESSED','AGENT_UNMAPPED_IMPORTANCE_NOT_INDEPENDENTLY_ASSESSED','SOURCE_SCOPE_CHANGED']}},
 requires_recompute:{const:true}
},required:['protocol','sha256','base_proposal_id','base_proposal_version','before_schema_sha256','after_schema_sha256','before_goal','after_goal','before_goal_version','after_goal_version','before_source_set_sha256','after_source_set_sha256','field_changes','global_changes','impact_scope','before_preview_count','after_preview_count','before_estimated_records','after_estimated_records','sample_impacts','unknowns','requires_recompute']};
export function extendChangeContracts(schemas:Record<string,object>):void{
 if(schemas.SchemaChange)throw new Error('Schema change extension already applied.');schemas.SchemaChange=structuredClone(schemaChangeJsonSchema);
 (schemas.ChangePreview as {properties:Record<string,object>}).properties.schema_change={$ref:'#/components/schemas/SchemaChange'};
 const revision=schemas.Request19 as {properties:Record<string,object>};revision.properties.new_goal=nullable({type:'string',maxLength:1000});
 revision.properties.expected_task_version=version;revision.properties.expected_source_set_version=version;revision.properties.expected_goal_version=version;
 const patch=(revision.properties.patch as {items:{properties:Record<string,object>}}).items.properties;
 (patch.op as {enum:string[]}).enum.push('SET_PURPOSE','SET_IDENTITY_KEYS','SET_LOCALE','SET_TIMEZONE','SET_EXPORT_POLICY');
 patch.purpose={type:'string',minLength:1,maxLength:200};patch.identity_keys={type:'array',maxItems:50,uniqueItems:true,items:id};patch.locale=id;patch.timezone=id;
 patch.export_policy=structuredClone((schemas.SchemaDefinition as {properties:{export_policy:object}}).properties.export_policy);
 (schemas.Request20 as {properties:Record<string,object>}).properties.expected_change_sha256=hash;
}
