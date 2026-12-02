import type {Schema} from '../shared/contracts.js';
import {assertValueRuleInputBounds,VALUE_RULE_VERSION} from '../shared/schema-contract.js';
import {contentHash} from '../shared/crypto.js';
import {invariant,AppError} from '../shared/errors.js';
import {validateValue,type Scalar} from './schema.js';
export {VALUE_RULE_VERSION};
export const VALUE_RULE_LIMITS={depth:8,nodes:64,schema_nodes:1024,rational_digits:120,trace_steps:256,work_per_result:1_000_000} as const;
type Field=Schema['SchemaField'];type Rule=Schema['ValueRule'];type Expr=Schema['ValueExpression'];
interface Rational {n:bigint;d:bigint;}
interface Kind {type:Field['type'];unit:string|null;}
export interface ValueWork {remaining:number;}
export const valueWork=():ValueWork=>({remaining:VALUE_RULE_LIMITS.work_per_result});
function spend(work:ValueWork,count=1){invariant(Number.isSafeInteger(work.remaining)&&work.remaining>=count,'VALUE_RULE_WORK_EXCEEDED','本批计算规则超过有界预算，未跳过后续验收。',422);work.remaining-=count;}
const abs=(n:bigint)=>n<0n?-n:n;
function bounded(v:Rational,work?:ValueWork):Rational {
 invariant(v.d!==0n,'VALUE_RULE_DIVISION_BY_ZERO','计算发生除零，保留原候选待确认。',422);
 if(v.d<0n){v.n=-v.n;v.d=-v.d;}
 let a=abs(v.n),b=v.d;while(b){if(work)spend(work);const t=a%b;a=b;b=t;}
 const g=a||1n,n=v.n/g,d=v.d/g;
 invariant(abs(n).toString().length<=VALUE_RULE_LIMITS.rational_digits&&d.toString().length<=VALUE_RULE_LIMITS.rational_digits,'VALUE_RULE_NUMBER_LIMIT','计算中间值超出精确数值预算。',422);return {n,d};
}
function rational(value:Scalar,type:Field['type'],work?:ValueWork):Rational {
 if(type==='INTEGER'){invariant(typeof value==='number'&&Number.isSafeInteger(value),'VALUE_RULE_INPUT_INVALID','计算依赖不是精确整数。',422);return {n:BigInt(value),d:1n};}
 invariant(type==='DECIMAL'&&typeof value==='string'&&/^-?(?:0|[1-9]\d{0,29})(?:\.\d{1,18})?$/.test(value),'VALUE_RULE_INPUT_INVALID','计算依赖不是精确十进制原值。',422);
 const [whole,fraction='']=value.split('.');return bounded({n:BigInt(whole!+fraction),d:10n**BigInt(fraction.length)},work);
}
function numeric(kind:Kind){return kind.type==='DECIMAL'||kind.type==='INTEGER';}
function compatible(a:Kind,b:Kind){return a.unit===b.unit&&(numeric(a)&&numeric(b)||a.type===b.type||['TEXT','ENUM'].includes(a.type)&&['TEXT','ENUM'].includes(b.type));}
function shape(value:unknown,keys:string[]):void{invariant(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&Object.keys(value).every(k=>keys.includes(k)),'VALUE_RULE_SYNTAX_INVALID','计算表达式包含未批准的属性或操作数。',422);}
function freeze<T>(object:T):T {if(object&&typeof object==='object'){for(const value of Object.values(object))freeze(value);Object.freeze(object);}return object;}
export interface CompiledValueRule {field:Field;rule:Rule;hash:string;dependencies:string[];evaluate:(values:ReadonlyMap<string,Scalar>,work:ValueWork)=>Scalar;copy:(value:Scalar,work:ValueWork)=>Scalar;}
/** Same-record finite DSL. Rational BigInt arithmetic rounds once at each explicit target field, never at intermediate nodes. */
export function compileValueRules(input:Schema['SchemaDefinition']):CompiledValueRule[]{
 try{assertValueRuleInputBounds(input);}catch{throw new AppError('VALUE_RULE_COMPLEXITY_EXCEEDED',422,'计算表达式超过可验证的复杂度。');}
 const schema=structuredClone(input),fields=new Map(schema.fields.map(f=>[f.field_id,f])),ids=new Set<string>(),compiled=new Map<string,CompiledValueRule>();let total=0;
 for(const field of schema.fields){if(!field.value_rule)continue;
  const rule=field.value_rule,deps=new Set<string>();let nodes=0;
  shape(rule,rule.mode==='DEFAULT'?['version','rule_id','mode','reason','expression','source_field_id','missing_text','when']:['version','rule_id','mode','reason','expression']);
  invariant(rule.version===VALUE_RULE_VERSION&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(rule.rule_id)&&!ids.has(rule.rule_id.toLowerCase())&&typeof rule.reason==='string'&&rule.reason.trim().length>0&&rule.reason.length<=500,'VALUE_RULE_IDENTITY_INVALID','计算规则版本、标识或批准说明无效。',422);ids.add(rule.rule_id.toLowerCase());
  invariant(['TEXT','ENUM','BOOLEAN','INTEGER','DECIMAL'].includes(field.type),'VALUE_RULE_TARGET_INVALID','当前计算规则不处理日期、时间或复杂类型。',422);
  invariant(['NONE','HALF_UP','HALF_EVEN'].includes(schema.rounding),'VALUE_RULE_ROUNDING_INVALID','舍入方式未明确批准。',422);
  if(field.type==='DECIMAL')invariant(Number.isInteger(field.scale)&&field.scale!>=0&&field.scale!<=18,'VALUE_RULE_SCALE_REQUIRED','计算小数字段必须明确0至18位精度。',422);
  const output=(result:Scalar|Rational,kind:Kind,work:ValueWork):Scalar=>{
   spend(work);let value:Scalar;
   if(!numeric(kind))value=result as Scalar;
   else {const v=result as Rational;
    if(field.type==='INTEGER'){invariant(v.n%v.d===0n,'VALUE_RULE_ROUNDING_REQUIRED','整数派生不能隐含舍入。',422);const n=v.n/v.d;invariant(n>=BigInt(Number.MIN_SAFE_INTEGER)&&n<=BigInt(Number.MAX_SAFE_INTEGER),'VALUE_RULE_NUMBER_LIMIT','派生整数超出精确范围。',422);value=Number(n);}
    else {const scale=field.scale!,negative=v.n<0n,scaled=abs(v.n)*10n**BigInt(scale);let q=scaled/v.d;const remainder=scaled%v.d;
     if(remainder){invariant(schema.rounding!=='NONE','VALUE_RULE_ROUNDING_REQUIRED','结果不能按已确认精度精确表示，未批准舍入。',422);const twice=remainder*2n;if(twice>v.d||twice===v.d&&(schema.rounding==='HALF_UP'||q%2n!==0n))q++;}
     const s=q.toString().padStart(scale+1,'0'),sign=negative&&q!==0n?'-':'';value=scale?sign+s.slice(0,-scale)+'.'+s.slice(-scale):sign+s;
    }
   }
   const {text_format,value_rule,...base}=field;validateValue(base,value);return value;
  };
  type Node={kind:Kind;get:(values:ReadonlyMap<string,Scalar>,work:ValueWork)=>Scalar|Rational};
  const visit=(node:Expr,depth:number):Node=>{
   invariant(depth<=VALUE_RULE_LIMITS.depth&&++nodes<=VALUE_RULE_LIMITS.nodes&&++total<=VALUE_RULE_LIMITS.schema_nodes,'VALUE_RULE_COMPLEXITY_EXCEEDED','计算规则超过节点或深度预算。',422);
   invariant(node&&typeof node==='object'&&!Array.isArray(node),'VALUE_RULE_SYNTAX_INVALID','计算表达式必须是有界对象。',422);
   if(node.op==='FIELD'){shape(node,['op','field_id']);const source=fields.get(node.field_id);
    invariant(source&&source.field_id!==field.field_id&&['TEXT','ENUM','BOOLEAN','INTEGER','DECIMAL'].includes(source.type),'VALUE_RULE_FIELD_INVALID','计算依赖字段不存在、自指或类型不支持。',422);deps.add(source.field_id);
    return {kind:source,get:(values,work)=>{spend(work);const value=values.get(source.field_id);invariant(value!==undefined&&value!==null,'VALUE_RULE_INPUT_MISSING','计算依赖缺失，不能补造。',422);return numeric(source)?rational(value,source.type,work):value;}};
   }
   if(node.op==='CONST'){shape(node,['op','value','value_type','unit']);
    invariant(['TEXT','ENUM','BOOLEAN','INTEGER','DECIMAL'].includes(node.value_type)&&node.value!==null&&node.value!==undefined&&(node.unit===null||typeof node.unit==='string'&&node.unit.length>0&&node.unit.length<=200),'VALUE_RULE_CONST_INVALID','常量须明确类型、原单位和有效值。',422);
    const constant:Field={field_id:'constant',label:'constant',order:0,type:node.value_type,required:true,nullable:false,unit:node.unit,description:''};
    invariant(numeric(constant)||node.unit===null,'VALUE_RULE_UNIT_INVALID','非数值常量不能携带单位。',422);validateValue(constant,node.value);invariant(typeof node.value!=='string'||node.value.length<=1000,'VALUE_RULE_CONST_LIMIT','计算常量超过长度预算。',422);
    const value=numeric(constant)?rational(node.value,node.value_type):node.value;return {kind:constant,get:(_values,work)=>{spend(work);return value;}};
   }
   shape(node,['op','args']);invariant(['DECIMAL_ADD','DECIMAL_SUBTRACT','DECIMAL_MULTIPLY','DECIMAL_DIVIDE'].includes(node.op)&&Array.isArray(node.args)&&node.args.length===2,'VALUE_RULE_OPERATION_INVALID','计算只允许批准的二元精确运算。',422);
   const a=visit(node.args[0]!,depth+1),b=visit(node.args[1]!,depth+1);invariant(numeric(a.kind)&&numeric(b.kind),'VALUE_RULE_TYPE_INVALID','四则计算只能使用精确数值。',422);
   let unit:string|null;
   if(node.op==='DECIMAL_ADD'||node.op==='DECIMAL_SUBTRACT'){invariant(a.kind.unit===b.kind.unit,'VALUE_RULE_UNIT_MISMATCH','加减两侧单位须精确一致。',422);unit=a.kind.unit;}
   else if(node.op==='DECIMAL_MULTIPLY'){invariant(a.kind.unit===null||b.kind.unit===null,'VALUE_RULE_UNIT_UNSUPPORTED','当前不推断复合乘法单位。',422);unit=a.kind.unit??b.kind.unit;}
   else {invariant(b.kind.unit===null||a.kind.unit===b.kind.unit,'VALUE_RULE_UNIT_UNSUPPORTED','除法单位必须无量纲或精确抵消。',422);unit=b.kind.unit===null?a.kind.unit:null;}
   return {kind:{type:'DECIMAL',unit},get:(values,work)=>{spend(work);const x=a.get(values,work) as Rational,y=b.get(values,work) as Rational;
    return bounded(node.op==='DECIMAL_ADD'?{n:x.n*y.d+y.n*x.d,d:x.d*y.d}:node.op==='DECIMAL_SUBTRACT'?{n:x.n*y.d-y.n*x.d,d:x.d*y.d}:node.op==='DECIMAL_MULTIPLY'?{n:x.n*y.n,d:x.d*y.d}:{n:x.n*y.d,d:x.d*y.n},work);}};
  };
  const expression=visit(rule.expression,0);invariant(compatible(field,expression.kind),'VALUE_RULE_OUTPUT_MISMATCH','计算输出类型或单位与目标字段不同。',422);
  if(rule.mode==='DERIVE')invariant(deps.size>0,'VALUE_RULE_INPUT_REQUIRED','派生必须引用已验证字段；常量请用明确默认规则。',422);
  else {invariant(rule.mode==='DEFAULT'&&typeof rule.missing_text==='string'&&rule.missing_text.trim().length>0&&rule.missing_text.length<=1000&&rule.expression.op==='CONST','VALUE_RULE_DEFAULT_INVALID','默认只允许用户明确批准的常量。',422);shape(rule.when,['field_id','equals']);
   const source=fields.get(rule.source_field_id),guard=fields.get(rule.when.field_id);
   invariant(source&&guard&&source.field_id!==field.field_id&&guard.field_id!==field.field_id&&source.field_id!==guard.field_id&&!source.value_rule&&compatible(source,field),'VALUE_RULE_DEFAULT_INVALID','默认须指定兼容原字段与不同条件字段，不自指或借用派生缺失。',422);
   const constant=output(expression.get(new Map(),valueWork()),expression.kind,valueWork());validateValue(field,constant);invariant(rule.when.equals!==null&&rule.when.equals!==undefined,'VALUE_RULE_DEFAULT_INVALID','默认条件不能以未知值触发。',422);validateValue(guard,rule.when.equals);deps.add(source.field_id);deps.add(guard.field_id);
  }
  const hash=contentHash({version:VALUE_RULE_VERSION,field,rounding:schema.rounding});freeze(field);
  compiled.set(field.field_id,{field,rule,hash,dependencies:[...deps].sort(),evaluate:(values,work)=>output(expression.get(values,work),expression.kind,work),copy:(value,work)=>{
   invariant(rule.mode==='DEFAULT','VALUE_RULE_DEFAULT_INVALID','该规则没有默认原输入。',422);const source=fields.get(rule.source_field_id)!;return output(numeric(source)?rational(value,source.type,work):value,source,work);
  }});
 }
 const ordered:CompiledValueRule[]=[],active=new Set<string>(),done=new Set<string>();
 const order=(id:string)=>{if(done.has(id)||!compiled.has(id))return;invariant(!active.has(id),'VALUE_RULE_CYCLE','已批准计算存在循环，不能采用。',422);active.add(id);const item=compiled.get(id)!;for(const dep of item.dependencies)order(dep);active.delete(id);done.add(id);ordered.push(item);};
 for(const id of compiled.keys())order(id);return ordered;
}
export type ValueRuleStep=Schema['FieldValue']['transform_chain'][number];
export function valueRuleStep(item:CompiledValueRule,inputs:string[]):ValueRuleStep{return {rule_id:item.rule.rule_id,version:VALUE_RULE_VERSION,input_field_ids:[...inputs].sort(),description:'rule_sha256:'+item.hash};}
/** Preserve complete upstream normalization and calculation paths in stable dependency order. */
export function valueRuleChain(item:CompiledValueRule,inputs:string[],fields:ReadonlyMap<string,Schema['FieldValue']>):ValueRuleStep[]{
 const chain:ValueRuleStep[]=[];for(const id of [...inputs].sort())chain.push(...fields.get(id)!.transform_chain);
 const result=[...chain,valueRuleStep(item,inputs)];invariant(result.length<=VALUE_RULE_LIMITS.trace_steps,'VALUE_RULE_TRACE_LIMIT','推导链超出完整保留预算，不能截断。',422);return result;
}
export interface ValueRuleCheck {record_id:string;field_id:string;rule_id:string;rule_sha256:string;status:'VERIFIED'|'NOT_APPLIED'|'UNVERIFIED';mode:'DERIVE'|'DEFAULT';input_field_ids:string[];reason_code:string|null;}
/** Base field and record predicate checks must run first. Never fill or repair candidate values. */
export function verifyValueRules(record:Schema['Record'],compiled:CompiledValueRule[],issues:Schema['Issue'][],approved:ReadonlyMap<string,Scalar>,scopeReadable:boolean,evidenceTrusted:(ids:string[],exactExcerpt?:string)=>boolean,work:ValueWork,add:(field:string,code:string,message:string)=>void):ValueRuleCheck[]{
 const fields=new Map(record.fields.map(f=>[f.field_id,f])),values=new Map(record.fields.map(f=>[f.field_id,f.typed_value])),verified=new Set<string>(),checks:ValueRuleCheck[]=[],blocked=new Set<string>();
 for(const i of issues)if(i.status==='OPEN'&&i.severity==='BLOCKER'&&(i.record_id===null||i.record_id===record.record_id))blocked.add(i.field_id??'*');
 const isBlocked=(id:string)=>blocked.has('*')||blocked.has(id);
 const reliable=(id:string)=>{const value=fields.get(id);if(!value||value.typed_value===null||isBlocked(id))return false;
  if(value.status==='DERIVED'||value.status==='DEFAULTED')return verified.has(id);
  if(value.status==='USER_PROVIDED')return value.transform_chain.length===0&&approved.has(record.record_id+':'+id)&&approved.get(record.record_id+':'+id)===value.typed_value;
  return value.evidence_ids.length>0&&evidenceTrusted(value.evidence_ids)&&(value.status==='EXTRACTED'&&value.transform_chain.length===0||value.status==='NORMALIZED');
 };
 for(const item of compiled){spend(work);const target=fields.get(item.field.field_id)!;let inputs=item.dependencies,mode:'DERIVE'|'DEFAULT'='DERIVE';
  const check:ValueRuleCheck={record_id:record.record_id,field_id:item.field.field_id,rule_id:item.rule.rule_id,rule_sha256:item.hash,status:'UNVERIFIED',mode:item.rule.mode,input_field_ids:[...inputs],reason_code:null};
  try {let expected:Scalar;
   if(item.rule.mode==='DEFAULT'){const source=fields.get(item.rule.source_field_id)!,guard=fields.get(item.rule.when.field_id)!;
    if(source.typed_value!==null){invariant(reliable(source.field_id),'VALUE_RULE_DEPENDENCY_UNVERIFIED','默认原值不可靠。',422);inputs=[source.field_id];expected=item.copy(source.typed_value,work);}
    else {invariant(scopeReadable&&source.status==='MISSING'&&source.raw_text===null&&source.transform_chain.length===0&&source.evidence_ids.length>0&&evidenceTrusted(source.evidence_ids,item.rule.missing_text)&&!isBlocked(source.field_id)&&reliable(guard.field_id),'VALUE_RULE_DEFAULT_UNPROVEN','缺失未核实、原值冲突或条件依据不可靠，不能默认。',422);inputs=[source.field_id,guard.field_id];
     if(guard.typed_value!==item.rule.when.equals){invariant(!isBlocked(target.field_id)&&target.typed_value===null&&target.status==='MISSING'&&target.raw_text===null&&target.transform_chain.length===0&&target.evidence_ids.length===0,'VALUE_RULE_NOT_APPLICABLE','默认条件不成立。',422);check.status='NOT_APPLIED';check.input_field_ids=[...inputs].sort();checks.push(check);continue;}
     mode='DEFAULT';expected=item.evaluate(values,work);
    }
   }else {invariant(inputs.every(reliable),'VALUE_RULE_DEPENDENCY_UNVERIFIED','派生依赖尚未通过独立验收。',422);expected=item.evaluate(values,work);}
   check.input_field_ids=[...inputs].sort();spend(work,1+inputs.reduce((n,id)=>n+fields.get(id)!.evidence_ids.length+fields.get(id)!.transform_chain.length,0));
   const evidence=[...new Set(inputs.flatMap(id=>fields.get(id)!.evidence_ids))].sort(),chain=valueRuleChain(item,inputs,fields);
   invariant(target.status===(mode==='DEFAULT'?'DEFAULTED':'DERIVED')&&target.raw_text===null,'VALUE_RULE_STATUS_MISMATCH','推导或默认不得伪装成原文提取。',422);
   invariant(target.typed_value===expected,'VALUE_RULE_RESULT_MISMATCH','候选值与批准表达式的精确复算不同。',422);
   invariant(new Set(target.evidence_ids).size===target.evidence_ids.length&&contentHash([...target.evidence_ids].sort())===contentHash(evidence)&&contentHash(target.transform_chain)===contentHash(chain),'VALUE_RULE_TRACE_MISMATCH','规则版本、依赖、证据或完整推导链不同。',422);
   invariant(!isBlocked(target.field_id),'VALUE_RULE_TARGET_UNVERIFIED','目标仍有独立验收问题。',422);verified.add(target.field_id);check.status='VERIFIED';
  }catch(error){if(error instanceof AppError&&error.code==='VALUE_RULE_WORK_EXCEEDED')throw error;check.reason_code=error instanceof AppError?error.code:'VALUE_RULE_EVALUATION_FAILED';blocked.add(item.field.field_id);add(item.field.field_id,check.reason_code,'已批准推导或默认的依据、精确复算、状态或完整推导链不符；原值保留待确认。');}
  checks.push(check);
 }
 return checks;
}
