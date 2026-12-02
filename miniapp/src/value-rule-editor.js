export const calculationModes=[{value:'DERIVE',label:'从可靠字段派生'},{value:'DEFAULT',label:'明确缺失时条件默认'}];
export const calculationOps=[{value:'FIELD',label:'复制原字段'},{value:'DECIMAL_ADD',label:'加'},{value:'DECIMAL_SUBTRACT',label:'减'},{value:'DECIMAL_MULTIPLY',label:'乘'},{value:'DECIMAL_DIVIDE',label:'除'}];
export function valueDependencies(rule){
 const ids=new Set();if(!rule)return [];const pending=[{node:rule.expression,depth:0}];let count=0;
 while(pending.length){const {node,depth}=pending.pop();if(!node||depth>8||++count>64)throw new Error('计算规则过于复杂，请先由服务端核验。');if(node.op==='FIELD')ids.add(node.field_id);for(const n of node.args??[])pending.push({node:n,depth:depth+1});}
 if(rule.mode==='DEFAULT'){ids.add(rule.source_field_id);ids.add(rule.when.field_id);}return [...ids];
}
function expressionText(node,label){if(node.op==='FIELD')return label(node.field_id);if(node.op==='CONST')return String(node.value)+(node.unit?' '+node.unit:'');
 const symbols={DECIMAL_ADD:' + ',DECIMAL_SUBTRACT:' − ',DECIMAL_MULTIPLY:' × ',DECIMAL_DIVIDE:' ÷ '};return '('+node.args.map(n=>expressionText(n,label)).join(symbols[node.op]??' ? ')+')';}
export function describeCalculation(rule,fields){
 if(!rule)return '未设置派生或默认规则';try{valueDependencies(rule);}catch{return '复杂计算：请先由服务端核验';}const label=id=>fields.find(f=>f.field_id===id)?.label??id;
 return rule.mode==='DEFAULT'?label(rule.source_field_id)+' 有值则复制；仅在明确缺失且 '+label(rule.when.field_id)+' = '+String(rule.when.equals)+' 且缺失摘录为「'+rule.missing_text+'」时默认 '+expressionText(rule.expression,label):expressionText(rule.expression,label);
}
function constantFor(field,text){
 if(typeof text!=='string'||text===''||text.length>1000)throw new Error('请填写明确常量；空输入不是批准值。');let value=text;
 if(field.type==='INTEGER'){if(!/^-?(0|[1-9][0-9]*)$/.test(text)||!Number.isSafeInteger(Number(text)))throw new Error('整数常量超出精度。');value=Number(text);}
 if(field.type==='DECIMAL'&&!/^-?(0|[1-9][0-9]{0,29})(\.[0-9]{1,18})?$/.test(text))throw new Error('小数常量必须为精确十进制文本。');
 if(field.type==='BOOLEAN'){if(!['true','false'].includes(text))throw new Error('布尔常量仅可填写 true 或 false。');value=text==='true';}
 if(!['TEXT','ENUM','INTEGER','DECIMAL','BOOLEAN'].includes(field.type))throw new Error('当前不支持此常量类型。');
 return {op:'CONST',value,value_type:field.type,unit:['INTEGER','DECIMAL'].includes(field.type)?field.unit:null};
}
/** Simple editor builds the same bounded tree accepted by Host; it is not a calculator and never touches records. */
export function valueRuleFromForm(schema,form,ruleId){
 const target=schema.fields.find(f=>f.field_id===form.calcTarget),left=schema.fields.find(f=>f.field_id===form.calcLeft),right=schema.fields.find(f=>f.field_id===form.calcRight);
 if(!target||!left||target.field_id===left.field_id)throw new Error('请选择不同的目标字段和原字段。');
 if(typeof form.calcReason!=='string'||!form.calcReason.trim()||form.calcReason.length>500)throw new Error('请写明批准计算或默认的说明。');
 if(!['TEXT','ENUM','BOOLEAN','INTEGER','DECIMAL'].includes(target.type))throw new Error('当前计算不处理日期、时间或复杂类型。');
 if(target.type==='DECIMAL'&&(!Number.isInteger(target.scale)||target.scale<0||target.scale>18))throw new Error('计算小数字段须先明确0至18位精度。');
 const rule={version:'P07-VALUE-RULE-1',rule_id:ruleId,mode:form.calcMode,reason:form.calcReason.trim(),expression:{op:'FIELD',field_id:left.field_id}};
 if(form.calcMode==='DEFAULT'){
  const guard=schema.fields.find(f=>f.field_id===form.calcGuard);if(!guard||guard.field_id===target.field_id||guard.field_id===left.field_id||left.value_rule)throw new Error('默认须选择不同的原字段与条件字段；原字段不能已有计算规则。');
  if(typeof form.calcMissingText!=='string'||!form.calcMissingText.trim()||form.calcMissingText.length>1000)throw new Error('请填写已批准的原字段缺失完整摘录，不能用无关证据触发默认。');
  rule.source_field_id=left.field_id;rule.missing_text=form.calcMissingText;rule.when={field_id:guard.field_id,equals:constantFor(guard,form.calcGuardValue).value};rule.expression=constantFor(target,form.calcConstant);
 }else if(form.calcMode==='DERIVE'){
  if(form.calcOp!=='FIELD'){if(!right||right.field_id===target.field_id||!calculationOps.some(x=>x.value===form.calcOp))throw new Error('请选择第二个依赖字段和已支持运算。');rule.expression={op:form.calcOp,args:[{op:'FIELD',field_id:left.field_id},{op:'FIELD',field_id:right.field_id}]};}
 }else throw new Error('请选择明确的计算方式。');
 return rule;
}
