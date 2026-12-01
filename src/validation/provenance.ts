import type { Schema } from '../shared/contracts.js';
import { invariant } from '../shared/errors.js';

type Locator=Schema['Locator'];
interface LocatedUnit {text:string;locator:Locator;}

/** Offsets are source-global Unicode code points, not UTF-16 indexes. */
export function validateEvidenceLocator(unit:LocatedUnit,locator:Locator,excerpt:string):void {
  const origin=unit.locator;
  invariant(locator.version===origin.version&&locator.kind===origin.kind
    &&(locator.page_or_ordinal??null)===(origin.page_or_ordinal??null)
    &&(locator.path??null)===(origin.path??null),
    'EVIDENCE_LOCATOR_MISMATCH','证据位置与可信读取结果不符。',422);
  const points=Array.from(unit.text);
  let base=0;
  if(origin.span!=null){
    invariant(origin.span.length===2,'SOURCE_LOCATOR_INVALID','可信字符范围必须有两个边界。',422);
    const start=origin.span[0]!,end=origin.span[1]!;
    invariant(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end>=start
      &&end-start===points.length,'SOURCE_LOCATOR_INVALID','可信资料单元的字符范围不一致。',422);
    base=start;
  }
  let scoped=unit.text;
  if(locator.span!=null){
    invariant(locator.span.length===2,'EVIDENCE_SPAN_INVALID','证据字符范围必须有两个边界。',422);
    const start=locator.span[0]!,end=locator.span[1]!;
    invariant(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=base&&end>start
      &&end<=base+points.length,'EVIDENCE_SPAN_INVALID','证据字符范围超出对应资料单元。',422);
    scoped=points.slice(start-base,end-base).join('');
  }
  const box=locator.bbox;
  if(box!=null){
    invariant(box.every(Number.isFinite)&&box.every(n=>n>=0&&n<=1)&&box[0]!<box[2]!&&box[1]!<box[3]!,
      'EVIDENCE_BBOX_INVALID','证据区域必须是有效的归一化矩形。',422);
    // A model cannot invent a tighter region. Until a trusted OCR-region object
    // exists, only the exact mechanically measured region can be claimed.
    invariant(origin.bbox!=null&&box.every((n,i)=>n===origin.bbox![i]),
      'EVIDENCE_BBOX_UNVERIFIED','证据区域未绑定可信识别或读取坐标。',422);
  }
  invariant(scoped.includes(excerpt),'EVIDENCE_NOT_FOUND','证据摘录未出现在对应资料字符范围中。',422);
}
