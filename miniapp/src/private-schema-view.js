import {canonical,digestText} from './journal.js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,HASH=/^[a-f0-9]{64}$/;
const number=x=>Number.isSafeInteger(x)&&x>0;
function metadata(v,id){if(!v||v.template_id!==id||!UUID.test(v.template_version_id)||!number(v.version)||!HASH.test(v.content_sha256)||!Number.isFinite(Date.parse(v.created_at))||typeof v.sanitizer_version!=='string'||!(v.name_at_save===null||typeof v.name_at_save==='string')||!(v.copied_from_version_id===null&&v.copied_from_sha256===null||UUID.test(v.copied_from_version_id)&&HASH.test(v.copied_from_sha256)))throw new Error('私有规范版本回执不完整，请重新读取。');return v;}
export function privateHistoryView(value,id){if(!UUID.test(id)||value?.protocol!=='P07-PRIVATE-SCHEMA-HISTORY-1'||value.template_id!==id||!number(value.head_version)||!number(value.snapshot_version)||value.head_version<value.snapshot_version||!Array.isArray(value.versions)||value.versions.length>20||!(value.next_cursor===null||typeof value.next_cursor==='string'&&value.next_cursor.length>0&&value.next_cursor.length<=3000))throw new Error('私有规范历史不可核对。');
 let last=value.snapshot_version+1;const rows=value.versions.map(row=>{metadata(row,id);if(row.version>=last)throw new Error('历史版本顺序或快照不符。');last=row.version;return {...row,title:(row.name_at_save??'早期版本未记录名称')+' · v'+row.version};});return {...value,versions:rows};}
export function privateVersionView(value,id,versionId){metadata(value,id);if(value.protocol!=='P07-PRIVATE-SCHEMA-VERSION-1'||!UUID.test(id)||value.template_version_id!==versionId||!number(value.head_version)||value.head_version<value.version||!value.schema||!Array.isArray(value.schema.fields)||digestText(canonical(value.schema))!==value.content_sha256)throw new Error('规范完整定义与所选版本摘要不符，请重新读取。');
 const schema=value.schema;return {...value,title:(value.name_at_save??'早期版本未记录名称')+' · v'+value.version,fieldDefinitions:schema.fields.map(field=>({id:field.field_id,label:field.label,definition:fieldDefinition(field,schema.fields)})),globalDefinition:globalDefinition(schema)};}
const types={TEXT:'文本',INTEGER:'整数',DECIMAL:'精确小数',BOOLEAN:'是或否',ENUM:'枚举选项',DATE:'日期',DATETIME:'含时区时间'};
const fieldName=(id,fields)=>fields.find(f=>f.field_id===id)?.label??id;
const yes=value=>value?'是':'否';
const literal=value=>value===null?'空值':typeof value==='boolean'?(value?'是（true）':'否（false）'):typeof value==='string'?'「'+value+'」':String(value);
function expression(node,fields,depth=0){
 if(!node||depth>32)throw new Error('规则层级不可核对，请重新读取。');
 if(node.op==='FIELD')return '字段「'+fieldName(node.field_id,fields)+'」';
 if(node.op==='CONST')return literal(node.value)+(node.value_type?'（'+(types[node.value_type]??node.value_type)+(node.unit?'，单位 '+node.unit:'，无单位')+'）':'');
 const args=(node.args??[]).map(n=>expression(n,fields,depth+1));
 if(node.op==='REQUIRED_IF')return '当 '+args[0]+' 时，「'+fieldName(node.field_id,fields)+'」必填';
 if(node.op==='COMPARE'){const label={EQ:'等于',NE:'不等于',GT:'大于',GE:'大于等于',LT:'小于',LE:'小于等于'}[node.comparator];if(!label)throw new Error('规则比较方式不可核对。');return '('+args.join(' '+label+' ')+')';}
 const label={AND:' 并且 ',OR:' 或者 ',DECIMAL_ADD:' 加 ',DECIMAL_SUBTRACT:' 减 ',DECIMAL_MULTIPLY:' 乘 ',DECIMAL_DIVIDE:' 除以 '}[node.op];if(!label)throw new Error('规则运算不可核对。');return '('+args.join(label)+')';
}
function fieldDefinition(field,fields){
 const lines=['数据类型：'+(types[field.type]??field.type),'第 '+(field.order+1)+' 列','必填：'+yes(field.required),'允许空值：'+yes(field.nullable),'单位：'+(field.unit??'无单位'),'字段说明：'+(field.description||'未填写')];
 if(Object.hasOwn(field,'scale'))lines.push('小数精度：'+(field.scale===null?'未指定':field.scale+' 位'));
 if(field.enum_values)lines.push('枚举选项：'+field.enum_values.map(literal).join('、'));
 if(Object.hasOwn(field,'closed_enum'))lines.push('仅允许枚举中的选项：'+yes(field.closed_enum));
 if(field.text_format)lines.push('整值格式：'+field.text_format.pattern,'最多字符数：'+field.text_format.max_codepoints);
 if(field.value_rule){const rule=field.value_rule;lines.push('计算方式：'+(rule.mode==='DEFAULT'?'明确缺失时条件默认':'从可靠字段派生'),'批准说明：'+rule.reason);
  if(rule.mode==='DEFAULT')lines.push('先复制有值的原字段：'+fieldName(rule.source_field_id,fields),'只有原字段缺失且原摘录完全等于：'+literal(rule.missing_text),'并且原字段「'+fieldName(rule.when.field_id,fields)+'」等于 '+literal(rule.when.equals)+'，才允许默认');
  lines.push((rule.mode==='DEFAULT'?'明确默认值：':'批准表达式：')+expression(rule.expression,fields));
 }
 return lines.join('\n');
}
function globalDefinition(schema){
 const rounding={NONE:'不允许舍入',HALF_UP:'中点远离零',HALF_EVEN:'中点取偶'};
 return ['整理用途：'+schema.purpose,'一行代表：'+schema.row_kind,'识别记录的字段：'+(schema.identity_keys.length?schema.identity_keys.map(id=>fieldName(id,schema.fields)).join('、'):'未设置'),'语言：'+schema.locale,'时区：'+schema.timezone,'舍入策略：'+(rounding[schema.rounding]??schema.rounding),'导出公式防护：'+yes(schema.export_policy.formula_protection),'CSV编码：'+schema.export_policy.csv_encoding,'CSV分隔符：'+literal(schema.export_policy.csv_separator),'跨字段规则：'+(schema.rules.length?'\n'+schema.rules.map((rule,i)=>(i+1)+'. '+expression(rule,schema.fields)).join('\n'):'未设置')].join('\n');
}

// Read the task's already-adopted snapshot. This never authorizes a new template read or reuse.
export function appliedPrivateView(draft){
 const ref=draft?.private_template_reference;if(ref===null||ref===undefined)return null;
 if(!UUID.test(ref.template_id)||!UUID.test(ref.template_version_id)||!number(ref.version)||!HASH.test(ref.content_sha256)||!draft.schema||digestText(canonical(draft.schema))!==ref.content_sha256)throw new Error('当前任务的已应用规范引用与快照不符。');
 const schema=draft.schema;return {template_id:ref.template_id,template_version_id:ref.template_version_id,version:ref.version,name:ref.name_at_save??'已应用的私有规范',name_at_save:ref.name_at_save,content_sha256:ref.content_sha256,schema,title:(ref.name_at_save??'已应用的私有规范')+' · v'+ref.version,fieldDefinitions:schema.fields.map(field=>({id:field.field_id,label:field.label,definition:fieldDefinition(field,schema.fields)})),globalDefinition:globalDefinition(schema)};
}
