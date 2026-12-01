import {AppError,invariant} from '../shared/errors.js';
import {TEXT_FORMAT_VERSION,type TextFormat} from '../shared/schema-contract.js';
export {TEXT_FORMAT_VERSION};
export const TEXT_FORMAT_LIMITS={pattern_units:256,atoms:64,class_ranges:64,max_codepoints:1024,max_repeat:1024,work_per_match:200_000,work_per_result:4_000_000} as const;
type Range=readonly [number,number];
interface Atom {ranges:Range[];negated:boolean;min:number;max:number;}
export interface FormatWork {remaining:number;}
export const formatWork=(remaining:number=TEXT_FORMAT_LIMITS.work_per_result):FormatWork=>({remaining});
const bad=():never=>{throw new AppError('TEXT_FORMAT_UNSUPPORTED',422,'文本格式超出安全子集：仅支持整值 ^…$、文字/字符类、? 或有界 {n}/{n,m}；不支持分组、分支、回溯或无界重复。');};
const limit=():never=>{throw new AppError('TEXT_FORMAT_COMPLEXITY_EXCEEDED',422,'文本格式超过长度、字符类或有界计算预算。');};
function scalars(value:string):number[]{const result:number[]=[];for(const ch of value){const n=ch.codePointAt(0)!;if(n>=0xd800&&n<=0xdfff)bad();result.push(n);}return result;}
const digits:Range[]=[[48,57]],word:Range[]=[[48,57],[65,90],[95,95],[97,122]],space:Range[]=[[9,13],[32,32]];
/** No dynamic RegExp, eval or recursive parser. Sequential atoms are evaluated by bounded DP. */
export function compileTextFormat(value:TextFormat):{format:Readonly<TextFormat>;test:(input:string,work?:FormatWork)=>boolean}{
 invariant(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===3&&Object.keys(value).every(k=>['version','pattern','max_codepoints'].includes(k))
  &&value.version===TEXT_FORMAT_VERSION&&typeof value.pattern==='string'&&Number.isInteger(value.max_codepoints)&&value.max_codepoints>=1&&value.max_codepoints<=TEXT_FORMAT_LIMITS.max_codepoints,
  'TEXT_FORMAT_INVALID','文本格式版本或长度预算无效。',422);
 if(value.pattern.length>TEXT_FORMAT_LIMITS.pattern_units)limit();const source=scalars(value.pattern);let i=1;
 if(source[0]!==94||source.at(-1)!==36)bad();const end=source.length-1,atoms:Atom[]=[];
 const escaped=():Range[]=>{
  if(i>=end)bad();const code=source[i++];if(code===100)return digits;if(code===119)return word;if(code===115)return space;
  const controls:Record<number,number>={116:9,110:10,114:13};if(code!==undefined&&controls[code]!==undefined)return [[controls[code]!,controls[code]!]];
  if(code===undefined)return bad();if(!'\\^$.*+?()[]{}|/-'.includes(String.fromCodePoint(code)))return bad();return [[code,code]];
 };
 const literal=(inClass=false):Range[]=>{
  if(i>=end)bad();const code=source[i++];if(code===92)return escaped();
  if(code===undefined)return bad();if(code<32||code===127||(inClass?'[]\\':'^$.*+?()[]{}|\\').includes(String.fromCodePoint(code)))return bad();return [[code,code]];
 };
 const number=()=>{
  const start=i;while(i<end&&source[i]!>=48&&source[i]!<=57)i++;
  if(i===start||i-start>4||(i-start>1&&source[start]===48))bad();const n=Number(String.fromCodePoint(...source.slice(start,i)));if(n>TEXT_FORMAT_LIMITS.max_repeat)limit();return n;
 };
 while(i<end){let ranges:Range[],negated=false;
  if(source[i]===91){i++;if(source[i]===94){negated=true;i++;}ranges=[];
   while(i<end&&source[i]!==93){const left=literal(true);
    if(source[i]===45&&source[i+1]!==93){i++;const right=literal(true);if(left.length!==1||right.length!==1||left[0]![0]!==left[0]![1]||right[0]![0]!==right[0]![1]||left[0]![0]>right[0]![0])bad();ranges.push([left[0]![0],right[0]![0]]);}
    else ranges.push(...left);if(ranges.length>TEXT_FORMAT_LIMITS.class_ranges)limit();
   }
   if(source[i]!==93||!ranges.length)bad();i++;
  }else if(source[i]===46){i++;ranges=[[10,10],[13,13],[0x2028,0x2029]];negated=true;}
  else ranges=literal();
  let min=1,max=1;if(source[i]===63){i++;min=0;}else if(source[i]===123){i++;min=number();max=min;if(source[i]===44){i++;max=number();}if(i>=end||source[i++]!==125||min>max)bad();}
  atoms.push({ranges,negated,min,max});if(atoms.length>TEXT_FORMAT_LIMITS.atoms)limit();
 }
 let minimum=0,maximum=0;for(const a of atoms){minimum+=a.min;maximum+=a.max;}if(minimum>value.max_codepoints)limit();
 const format=Object.freeze({...value});
 return {format,test(input,work){
  let used=0;const spend=(amount:number)=>{
   if(used+amount>TEXT_FORMAT_LIMITS.work_per_match||work&&(!Number.isSafeInteger(work.remaining)||work.remaining<amount))throw new AppError('TEXT_FORMAT_WORK_EXCEEDED',422,'本批文本格式计算超过有界预算，需确认后缩小格式或资料范围。');
   used+=amount;if(work)work.remaining-=amount;
  };
  spend(1);if(typeof input!=='string'||input.length>format.max_codepoints*2)return false;
  // Account for scalar scanning even when length/invalid-scalar checks reject before DP.
  spend(input.length+1);const points:number[]=[];for(const ch of input){const n=ch.codePointAt(0)!;if(n>=0xd800&&n<=0xdfff)return false;points.push(n);if(points.length>format.max_codepoints)return false;}
  const length=points.length;if(length<minimum||length>maximum)return false;
  // Range comparisons plus prefix construction and DP transitions are deterministic work units, not time claims.
  spend((length+1)*atoms.reduce((sum,a)=>sum+3+a.ranges.length,0));
  let before=new Uint8Array(length+1);before[0]=1;
  for(const atom of atoms){
   const next=new Uint8Array(length+1),prefix=new Uint16Array(length+2);for(let pos=0;pos<=length;pos++)prefix[pos+1]=prefix[pos]!+before[pos]!;
   let run=0;for(let pos=0;pos<=length;pos++){
    if(pos){const code=points[pos-1]!,inside=atom.ranges.some(([low,high])=>code>=low&&code<=high);run=inside!==atom.negated?run+1:0;}
    const low=Math.max(0,pos-atom.max,pos-run),high=pos-atom.min;
    if(high>=low&&prefix[high+1]!>prefix[low]!)next[pos]=1;
   }
   before=next;
  }
  return before[length]===1;
 }};
}
