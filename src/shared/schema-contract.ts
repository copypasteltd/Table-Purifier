import {extendSourceEventContracts,sourceEventContract} from './source-event.js';
import {extendRefundSummary,refundSummaryDefinition} from './refund-summary.js';
import {extendIssueReviewContracts,issueReviewContextDefinition,issueReviewPreviewDefinition} from './issue-review.js';
import {extendBulkDecisionContracts,bulkDecisionDefinition} from './bulk-decision.js';
import {extendRecordQueryContracts,recordQueryDefinition} from './record-query.js';
import {extendPrivateSchemaContracts,privateSchemaContractExtension} from './private-schema-contract.js';
import {extendChangeContracts,schemaChangeJsonSchema} from './schema-change-contract.js';
/** Additive implementation schema; sealed DEV3 and archived Skill resources stay byte-identical. */
export const TEXT_FORMAT_VERSION='P07-TEXT-FORMAT-1' as const;
export interface TextFormat {version:typeof TEXT_FORMAT_VERSION;pattern:string;max_codepoints:number;}
export const textFormatJsonSchema={type:'object',additionalProperties:false,properties:{version:{const:TEXT_FORMAT_VERSION},pattern:{type:'string',minLength:2,maxLength:256},max_codepoints:{type:'integer',minimum:1,maximum:1024}},required:['version','pattern','max_codepoints'],description:'Full-value Unicode-scalar format; Host accepts only the versioned bounded non-backtracking subset.'};
export const VALUE_RULE_VERSION='P07-VALUE-RULE-1' as const;
const id={type:'string',minLength:1,maxLength:200},scalar={type:['string','integer','boolean'],maxLength:1000},unit={anyOf:[id,{type:'null'}]};
export const valueExpressionJsonSchema={oneOf:[
 {type:'object',additionalProperties:false,properties:{op:{const:'FIELD'},field_id:id},required:['op','field_id']},
 {type:'object',additionalProperties:false,properties:{op:{const:'CONST'},value:scalar,value_type:{enum:['TEXT','ENUM','INTEGER','DECIMAL','BOOLEAN']},unit},required:['op','value','value_type','unit']},
 {type:'object',additionalProperties:false,properties:{op:{enum:['DECIMAL_ADD','DECIMAL_SUBTRACT','DECIMAL_MULTIPLY','DECIMAL_DIVIDE']},args:{type:'array',minItems:2,maxItems:2,items:{$ref:'#/components/schemas/ValueExpression'}}},required:['op','args']}
]};
const common={version:{const:VALUE_RULE_VERSION},rule_id:{type:'string',format:'uuid'},reason:{type:'string',minLength:1,maxLength:500},expression:{$ref:'#/components/schemas/ValueExpression'}};
export const valueRuleJsonSchema={oneOf:[
 {type:'object',additionalProperties:false,properties:{...common,mode:{const:'DERIVE'}},required:['version','rule_id','mode','reason','expression']},
 {type:'object',additionalProperties:false,properties:{...common,mode:{const:'DEFAULT'},source_field_id:id,missing_text:{type:'string',minLength:1,maxLength:1000},when:{type:'object',additionalProperties:false,properties:{field_id:id,equals:scalar},required:['field_id','equals']}},required:['version','rule_id','mode','reason','expression','source_field_id','missing_text','when']}
],description:'Host-compiled same-record approved value rule. DERIVE requires referenced inputs; DEFAULT reads an explicit original source field, copying it if present or using a confirmed constant only for verified missing input and a verified true condition. No automatic write/repair.'};
export const schemaContractExtension={protocol:'P07-SCHEMA-EXTENSION-1',base:'P07-DEV-3.0.0',source_event:sourceEventContract,order_refund_summary:{protocol:'P07-ORDER-REFUND-SUMMARY-1',response:refundSummaryDefinition},issue_review:{protocol:'P07-ISSUE-REVIEW-1',Session:{required_input_mode:'PROVIDED'},context:issueReviewContextDefinition,preview:issueReviewPreviewDefinition},bulk_decision:{protocol:'P07-BULK-DECISION-1',response:bulkDecisionDefinition},record_query:{protocol:'P07-RECORD-QUERY-1',readonly_method:'POST',response:recordQueryDefinition},private_schema:privateSchemaContractExtension,extensions:{SchemaField:{text_format:textFormatJsonSchema,value_rule:{$ref:'#/components/schemas/ValueRule'}}},definitions:{ValueExpression:valueExpressionJsonSchema,ValueRule:valueRuleJsonSchema,SchemaChange:schemaChangeJsonSchema},patches:{Request19:{operations:['SET_ROUNDING','SET_PURPOSE','SET_IDENTITY_KEYS','SET_LOCALE','SET_TIMEZONE','SET_EXPORT_POLICY'],new_goal:true,optimistic_versions:['expected_task_version','expected_source_set_version','expected_goal_version']},Request20:{expected_change_sha256:true},ChangePreview:{schema_change:true}}};
export function extendSchemaContracts(document:{components:{schemas:Record<string,object>}}):void{
 const field=document.components.schemas.SchemaField as {properties?:Record<string,unknown>}|undefined;
 if(!field?.properties||'text_format' in field.properties||'value_rule' in field.properties||document.components.schemas.ValueRule)throw new Error('Schema extension base missing or already modified.');
 field.properties.text_format=structuredClone(textFormatJsonSchema);field.properties.value_rule={$ref:'#/components/schemas/ValueRule'};
 document.components.schemas.ValueExpression=structuredClone(valueExpressionJsonSchema);document.components.schemas.ValueRule=structuredClone(valueRuleJsonSchema);
 const request=document.components.schemas.Request19 as {properties:{patch:{items:{properties:{op:{enum:string[]};rounding?:unknown}}}}};
 const patch=request.properties.patch.items.properties;patch.op.enum.push('SET_ROUNDING');patch.rounding={enum:['NONE','HALF_UP','HALF_EVEN']};
 extendChangeContracts(document.components.schemas);
 extendPrivateSchemaContracts(document.components.schemas);
 extendRecordQueryContracts(document.components.schemas);
 extendBulkDecisionContracts(document.components.schemas);
 extendIssueReviewContracts(document.components.schemas);extendRefundSummary(document.components.schemas);
 extendSourceEventContracts(document.components.schemas);
 const session=document.components.schemas.Session as {properties:Record<string,object>};session.properties.required_input_mode={const:'PROVIDED'};
}

/** Iterative admission before Ajv or cloning: recursive calculation inputs never reach an unbounded validator. */
export function assertValueRuleInputBounds(input:unknown):void{
 const stack:{value:unknown;depth:number}[]=[{value:input,depth:0}];let visited=0;
 const reject=():never=>{throw new Error('VALUE_RULE_INPUT_COMPLEXITY');};
 while(stack.length){const {value,depth}=stack.pop()!;if(!value||typeof value!=='object')continue;
  if(depth>64||++visited>1_000_000)reject();
  for(const [key,child] of Object.entries(value)){
   if(key==='value_rule'&&child&&typeof child==='object'){
    const pending=[{value:(child as {expression?:unknown}).expression,depth:0}];let nodes=0;
    while(pending.length){const node=pending.pop()!;if(!node.value||typeof node.value!=='object'||Array.isArray(node.value)||node.depth>8||++nodes>64)reject();
     const args=(node.value as {args?:unknown}).args;if(args!==undefined){if(!Array.isArray(args)||args.length>2)return reject();for(const arg of args)pending.push({value:arg,depth:node.depth+1});}
    }
   }
   if(child&&typeof child==='object')stack.push({value:child,depth:depth+1});
  }
 }
}
