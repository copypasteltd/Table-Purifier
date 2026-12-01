export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
    public readonly details: Record<string, unknown> = {},
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function invariant(
  condition: unknown,
  code: string,
  message: string,
  statusCode = 409,
  details: Record<string, unknown> = {},
): asserts condition {
  if (!condition) throw new AppError(code, statusCode, message, details);
}

export function assertVersion(current: number, expected: number, name = 'version'): void {
  invariant(current === expected, 'VERSION_CONFLICT', '内容已更新，请重新读取后比较修改。', 409, {
    current_versions: { [name]: current },
  });
}

export function notFound(): never {
  throw new AppError('RESOURCE_NOT_FOUND', 404, '该内容不存在或当前账号无法访问。');
}

const VERSION_KEYS=new Set(['version','session_version','task_version','source_set_version','goal_version','proposal_version','plan_version','result_version','run_version','template_version']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REQUEST_FIELDS=new Set(['agent_session_id','session_id','client_request_id','skill_release_id','mode','optional_goal','role','text','name','bytes','mime','sha256','expected_task_version','expected_version','source_set_version','goal_version','contract_id','order_id','quote_id','plan_id','binding_id','plan_hash','plan_version','expected_versions','task_version','source_set_version','goal_version','expected_proposal_version','expected_source_set_version','expected_goal_version','field_id','fields','label','type','required','nullable','unit','scale','description','schema','rules','op','args','value','expected_run_version','expected_result_version','expected_template_version','result_version','provider','app_alias','os','host_version','base_sdk','build_id']);
/** Partial versions are an additive implementation contract, not guessed full tuples. */
export function publicError(error:AppError){
 const projected:{code:string;message:string;retryable:boolean;operation_id?:string;current_versions?:Record<string,number>;details?:{field:string;code:string;message:string}[]}=
  {code:error.code,message:error.message,retryable:error.retryable};
 const operation=error.details.operation_id;if(typeof operation==='string'&&UUID.test(operation))projected.operation_id=operation;
 const versions=error.details.current_versions;
 if(versions&&typeof versions==='object'&&!Array.isArray(versions)){
  const safe:Record<string,number>={};for(const [key,value]of Object.entries(versions))if(VERSION_KEYS.has(key)&&Number.isSafeInteger(value)&&Number(value)>=1)safe[key]=Number(value);
  if(Object.keys(safe).length)projected.current_versions=safe;
 }
 const violations=error.details.violations;
 if(error.code==='INVALID_REQUEST'&&Array.isArray(violations)){
  const details=violations.slice(0,12).flatMap(raw=>{
   if(!raw||typeof raw!=='object')return [];
   const v=raw as {path?:unknown;rule?:unknown};if(typeof v.path!=='string'||v.path.length>160||!/^\/(?:[A-Za-z_][A-Za-z0-9_]*|[0-9]+)(?:\/(?:[A-Za-z_][A-Za-z0-9_]*|[0-9]+))*$/.test(v.path))return [];
   if(v.path.split('/').slice(1).some(part=>!/^\d+$/.test(part)&&!REQUEST_FIELDS.has(part)))return [];
   if(typeof v.rule!=='string'||!['type','required','enum','const','format','minimum','maximum','minLength','maxLength','minItems','maxItems','additionalProperties'].includes(v.rule))return [];
   return [{field:v.path,code:'INVALID_VALUE',message:'该字段不符合当前请求合同。'}];
  });
  if(details.length)projected.details=details;
 }
 return projected;
}

export function safeErrorCode(error: unknown): string {
  return error instanceof AppError ? error.code : 'INTERNAL_ERROR';
}
