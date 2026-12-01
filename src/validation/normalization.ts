import type { Schema } from '../shared/contracts.js';
import { decimal,validateValue,type Scalar } from './schema.js';

type Field=Schema['SchemaField'];type Value=Schema['FieldValue'];
export const NORMALIZATION_VERSION='P07-NORMALIZE-1';
export const NORMALIZATION_RULES=Object.freeze(['TRIM','NFC','INTEGER_LITERAL','DECIMAL_LITERAL','BOOLEAN_LITERAL','DATE_ISO','DATETIME_ISO'] as const);

/** Finite, versioned, deterministic operations; descriptions are never code. */
export function verifiedNormalization(field:Field,value:Value):boolean {
  if(value.raw_text===null||value.transform_chain.length===0||value.transform_chain.length>8)return false;
  let current:Scalar=value.raw_text;
  try{
    for(const step of value.transform_chain){
      if(step.version!==NORMALIZATION_VERSION||step.input_field_ids.length!==1||step.input_field_ids[0]!==field.field_id)return false;
      switch(step.rule_id){
        case 'TRIM':if(typeof current!=='string')return false;current=current.trim();break;
        case 'NFC':if(typeof current!=='string')return false;current=current.normalize('NFC');break;
        case 'INTEGER_LITERAL':{
          if(field.type!=='INTEGER'||typeof current!=='string')return false;
          if(current.match(/^-?(?:0|[1-9]\d*)$/)?.[0]!==current)return false;
          const n:number=Number(current);if(!Number.isSafeInteger(n))return false;current=n;break;}
        case 'DECIMAL_LITERAL':if(field.type!=='DECIMAL'||typeof current!=='string')return false;current=decimal(current).toFixed();break;
        case 'BOOLEAN_LITERAL':if(field.type!=='BOOLEAN'||typeof current!=='string'||!['true','false'].includes(current))return false;current=current==='true';break;
        case 'DATE_ISO':if(field.type!=='DATE'||typeof current!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(current))return false;break;
        case 'DATETIME_ISO':if(field.type!=='DATETIME'||typeof current!=='string')return false;break;
        default:return false;
      }
    }
    validateValue(field,current);
    return current===value.typed_value;
  }catch{return false;}
}

/** Direct numeric/boolean extraction must be losslessly explained by raw text. */
export function verifiedExtraction(field:Field,value:Value):boolean {
  const raw=value.raw_text;if(raw===null)return false;
  if(typeof value.typed_value==='string')return value.typed_value===raw;
  if(field.type==='INTEGER'&&typeof value.typed_value==='number')return raw.match(/^-?(?:0|[1-9]\d*)$/)?.[0]===raw&&Number(raw)===value.typed_value&&Number.isSafeInteger(value.typed_value);
  if(field.type==='BOOLEAN'&&typeof value.typed_value==='boolean')return raw===(value.typed_value?'true':'false');
  return false;
}
