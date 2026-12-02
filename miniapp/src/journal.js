import {sha256} from './sha256.js';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,HASH=/^[a-f0-9]{64}$/;
const states=['UNKNOWN','COMMITTED','RETIRED','CANCELED','NOT_OBSERVED','BUSY','LEGACY_UNAVAILABLE','ORDER_REFERENCE'];
export function utf8(text){const out=[];for(let i=0;i<text.length;i++){let p=text.charCodeAt(i);if(p>=0xd800&&p<=0xdbff){const q=text.charCodeAt(++i);if(!(q>=0xdc00&&q<=0xdfff))throw new Error('输入包含无效字符。');p=0x10000+((p-0xd800)<<10)+(q-0xdc00);}else if(p>=0xdc00&&p<=0xdfff)throw new Error('输入包含无效字符。');if(p<128)out.push(p);else if(p<2048)out.push(192|(p>>6),128|(p&63));else if(p<65536)out.push(224|(p>>12),128|((p>>6)&63),128|(p&63));else out.push(240|(p>>18),128|((p>>12)&63),128|((p>>6)&63),128|(p&63));}return new Uint8Array(out);}
export function canonical(value){
 if(value===null)return 'null';if(typeof value==='string'){utf8(value);return JSON.stringify(value);}if(typeof value==='boolean')return String(value);
 if(typeof value==='number'){if(!Number.isSafeInteger(value))throw new Error('数值必须为安全整数，精确小数请使用文字。');return Object.is(value,-0)?'0':String(value);}
 if(Array.isArray(value))return '['+Array.from(value,canonical).join(',')+']';
 if(value&&typeof value==='object'){const compare=(a,b)=>{const aa=Array.from(a),bb=Array.from(b);for(let i=0;i<Math.min(aa.length,bb.length);i++){const d=aa[i].codePointAt(0)-bb[i].codePointAt(0);if(d)return d;}return aa.length-bb.length;};return '{'+Object.keys(value).sort(compare).map(k=>canonical(k)+':'+canonical(value[k])).join(',')+'}';}
 throw new Error('提交内容不是有效JSON。');
}
export const digestText=text=>sha256(utf8(text));
export const requestDigest=(method,path,body,key)=>digestText('P07-INTENT-1\n'+key+'\n'+method+'\n'+path+'\n'+canonical(body??null));
export function safeRequestPath(path){
 if(typeof path!=='string'||path.length>1400||path.includes('%')||path.includes('..')||path.includes('#')||path.includes('\\'))return false;
 const parts=path.split('?');if(parts.length>2||!/^\/(v1\/p07|transport\/v1)\//.test(path))return false;
 const staticParts=new Set(['v1','p07','transport','tasks','agent-sessions','close','sources','standard','upload-sessions','uploads','resume','abandon','complete','preflight','confirmations','schema-adoptions','schema-proposal','revisions','quotes','orders','checkout','reconfirm','runs','cancel','decision-previews','bulk-decision-previews','bulk-decisions','issue-review-previews','issue-reviews','decisions','artifacts','download-link','export-attempts','private-templates','copies','versions','privacy','consents','data-deletion-requests','support','tickets','rework-sessions','correction-sessions','corrections','retry','refund-requests']);
 if(!parts[0].split('/').slice(1).every(s=>staticParts.has(s)||UUID.test(s)))return false;
 return !parts[1]||parts[1].split('&').every(q=>/^expected_(?:task|template)_version=[1-9][0-9]{0,15}$/.test(q));
}
export function journalContext(owner,provider,alias,base){if(!UUID.test(owner)||!['ALIPAY','DOUYIN'].includes(provider))throw new Error('缺少已核实的当前账号，不能提交。');return digestText(provider+'|'+alias+'|'+base+'|'+owner);}
export function validateEntry(raw,scope,owner){
 if(!raw||raw.protocol!=='P07-REQUEST-JOURNAL-1'||raw.scope!==scope||raw.owner_id!==owner||!UUID.test(raw.key)||!HASH.test(raw.intent_sha256)||!['POST','DELETE'].includes(raw.method)||!safeRequestPath(raw.path)||!Number.isSafeInteger(raw.created_at)||raw.created_at<0||!states.includes(raw.status))return null;
 const keys=['protocol','scope','owner_id','key','intent_sha256','method','path','created_at','status'];if(Object.keys(raw).some(k=>!keys.includes(k)))return null;
 return Object.fromEntries(keys.map(k=>[k,raw[k]]));
}
export function createJournal(storage,scope,owner){
 const name='p07-request-'+scope;
 const current=()=>{const raw=storage.get(name);if(raw===null||raw===undefined)return null;const parsed=validateEntry(raw,scope,owner);if(!parsed){const e=new Error('本机原请求凭据异常，已停止新提交。请在原账号核对任务与订单后联系售后。');e.code='RECOVERY_STORAGE_INVALID';throw e;}return parsed;};
 return {current,
  begin(method,path,body,key){if(current()){const e=new Error('上次提交结果尚未核对。请先查询原动作，不要重复提交。');e.code='RECOVERY_REQUIRED';throw e;}
   if(!UUID.test(key)||!safeRequestPath(path))throw new Error('请求标识或路径无效，未发送。');
   const entry={protocol:'P07-REQUEST-JOURNAL-1',scope,owner_id:owner,key,intent_sha256:requestDigest(method,path,body,key),method,path,created_at:Date.now(),status:'UNKNOWN'};
   storage.set(name,entry);const observed=validateEntry(storage.get(name),scope,owner);if(!observed||canonical(observed)!==canonical(entry))throw new Error('原请求凭据未可靠保存，未发送。');return entry;
  },
  mark(status){const old=current();if(!old||!states.includes(status))throw new Error('原请求凭据不可更新。');const expected={...old,status};storage.set(name,expected);const observed=current();if(!observed||canonical(observed)!==canonical(expected))throw new Error('原请求核对结果尚未可靠保存。');return observed;},
  clear(){storage.remove(name);if(storage.get(name)!==undefined&&storage.get(name)!==null)throw new Error('原请求凭据尚未移除，不能新提交。');}
 };
}
