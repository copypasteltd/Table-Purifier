// Synthetic private schema history only. No customer data, persistent storage or live model calls.
import {canonical,digestText} from '../../miniapp/src/journal.js';
export const historyTemplateId='00000000-0000-4000-8000-000000000014';
const versionId=n=>'00000000-0000-4000-8000-'+String(14000+n).padStart(12,'0');
export function privateSchemaFixture(variant='standard'){
 const schema={schema_id:'00000000-0000-4000-8000-000000140000',version:1,origin:'PRIVATE_TEMPLATE',purpose:'合成发票项目汇总',row_kind:'一项原始项目一行',identity_keys:['code'],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'HALF_EVEN',rules:[{op:'REQUIRED_IF',field_id:'amount',args:[{op:'COMPARE',comparator:'EQ',args:[{op:'FIELD',field_id:'chargeable'},{op:'CONST',value:true}]}]}],export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','},fields:[
  {field_id:'code',label:'项目编码',order:0,type:'TEXT',unit:null,required:true,nullable:false,description:'只保留原资料编码，不补前导零',text_format:{version:'P07-TEXT-FORMAT-1',pattern:'^ID[0-9]{4}$',max_codepoints:6}},
  {field_id:'amount',label:'项目金额',order:1,type:'DECIMAL',unit:'CNY',scale:2,required:false,nullable:true,description:'原金额，缺失不作零'},
  {field_id:'chargeable',label:'明确计费',order:2,type:'BOOLEAN',unit:null,required:true,nullable:false,description:'仅使用可靠的原始计费标记'},
  {field_id:'total',label:'金额复制',order:3,type:'DECIMAL',unit:'CNY',scale:2,required:false,nullable:true,description:'明确批准同记录复制原金额',value_rule:{version:'P07-VALUE-RULE-1',rule_id:'00000000-0000-4000-8000-000000140004',mode:'DERIVE',reason:'只复制可靠原金额，不推断缺失事实',expression:{op:'FIELD',field_id:'amount'}}}
 ]};
 const versions=[3,2,1].map(n=>{const content=structuredClone(schema);content.version=n;content.fields[0].label=n===1?'项目编码':'项目编码v'+n;if(variant==='long'){content.fields[0].description='需要完整核对的字段说明，不能自动补事实。'.repeat(30);content.purpose='需要完整核对的原始规范用途。'.repeat(25);}
 return {protocol:'P07-PRIVATE-SCHEMA-VERSION-1',template_id:historyTemplateId,template_version_id:versionId(n),version:n,head_version:3,name:'项目汇总规范（最新）',name_at_save:n===1&&variant==='legacy'?null:'项目汇总规范v'+n,created_at:'2026-12-02T09:00:00.000Z',content_sha256:digestText(canonical(content)),sanitizer_version:'P07-PURE-SCHEMA-1',copied_from_version_id:null,copied_from_sha256:null,schema:content};});
 return {versions,head:{template_id:historyTemplateId,template_version_id:versions[0].template_version_id,version:3,name:'项目汇总规范（最新）',schema:versions[0].schema,content_sha256:versions[0].content_sha256,sanitizer_version:'P07-PURE-SCHEMA-1'}};
}
export function privateHistoryReceipt(fixture,id,query=''){
 const versions=fixture.versions.filter(v=>v.template_id===id);if(!versions.length)throw new Error('Synthetic private template not found');const cursor=new URLSearchParams(query).get('cursor'),all=versions.map(({schema,protocol,head_version,name,...v})=>v),items=cursor?all.slice(2):all.slice(0,2);
 return {protocol:'P07-PRIVATE-SCHEMA-HISTORY-1',template_id:id,head_version:versions[0].head_version,snapshot_version:versions[0].head_version,versions:items,next_cursor:!cursor&&all.length>2?'synthetic-history-page-2':null};
}
