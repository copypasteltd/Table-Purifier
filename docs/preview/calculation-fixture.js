// Explicit synthetic data only. Does not certify a model, platform or calculation result.
export function calculationFixture(){
 const make=(field_id,label,type='DECIMAL',unit='元')=>({field_id,label,type,unit,required:false,nullable:true,description:'合成示例；仅使用已确认的可靠依据',...(type==='DECIMAL'?{scale:2}:{})});
 const fields=[make('price','原金额'),make('tax','原税费'),make('sum','合计'),make('raw_fee','原附加费'),make('eligible','资格条件','BOOLEAN',null),make('fee','确认附加费')];
 fields[2].value_rule={version:'P07-VALUE-RULE-1',rule_id:'2f3b6e90-1f28-4e0b-8d71-c9ce27bac511',mode:'DERIVE',reason:'用户明确批准同单位原金额与税费求和；缺失不补造',expression:{op:'DECIMAL_ADD',args:[{op:'FIELD',field_id:'price'},{op:'FIELD',field_id:'tax'}]}};
 fields[5].value_rule={version:'P07-VALUE-RULE-1',rule_id:'984533b0-2eba-4560-843a-2063b4efce11',mode:'DEFAULT',reason:'仅原附加费明确空白且资格条件成立时使用批准常量',source_field_id:'raw_fee',missing_text:'原附加费：明确空白',when:{field_id:'eligible',equals:true},expression:{op:'CONST',value:'0.00',value_type:'DECIMAL',unit:'元'}};
 fields.forEach((f,i)=>{f.order=i;});
 const schema={schema_id:'fdcd4021-1b52-4573-9070-0377d1bf597e',version:1,origin:'MANUAL',purpose:'合成资料的批准计算示例',row_kind:'一项已确认费用一行',fields,identity_keys:[],rules:[],rounding:'HALF_EVEN',locale:'zh-CN',timezone:'Asia/Shanghai',export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const values=['0.10','0.20','0.30',null,true,'0.00'];
 const records=[{record_id:'demo-calculated-record',ordinal:0,disposition:'NEEDS_REVIEW',fields:fields.map((f,i)=>({field_id:f.field_id,typed_value:values[i],raw_text:f.value_rule||values[i]===null?null:String(values[i]),status:values[i]===null?'MISSING':f.value_rule?f.value_rule.mode==='DEFAULT'?'DEFAULTED':'DERIVED':'EXTRACTED',unit:f.unit,evidence_ids:['demo-evidence'],transform_chain:[]})),issue_ids:[],exclusion_reason:null}];
 return {schema,records,issue:{issue_id:'demo-issue',record_id:records[0].record_id,field_id:'sum',severity:'BLOCKER',message:'合成预览只展示已批准规则；实际结果须独立验收。',evidence_ids:['demo-evidence'],allowed_decisions:['KEEP_UNRESOLVED']},evidence:{evidence_id:'demo-evidence',source_unit_id:'demo-unit',excerpt:'原金额：0.10；原税费：0.20；原附加费：明确空白；资格条件：true',locator:{page_or_ordinal:1,path:'合成计算资料.txt'},limitations:['合成预览，不是实际模型结果或验收结论。']},sources:[{source_id:'demo-source',name:'合成计算资料.txt',role:'SOURCE',status:'RECEIVED',bytes:256}]};
}
