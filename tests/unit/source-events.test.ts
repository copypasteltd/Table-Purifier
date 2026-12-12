import {beforeAll,describe,expect,it} from 'vitest';
import {newId,contentHash,sha256} from '../../src/shared/crypto.js';
import {Contracts,type Schema} from '../../src/shared/contracts.js';
import {validateResult,type SourceUnit} from '../../src/validation/result.js';
import {assertEventReadings,assertIndependentEvents} from '../../src/validation/source-events.js';
import {sourceRecordLinks} from '../../src/validation/lineage.js';

const contracts=new Contracts();beforeAll(()=>contracts.initialize());
function equalEvents(count:number){
 const text='合成报名',digest=sha256(text),root=newId();
 const sources=Array.from({length:count},(_,i)=>({id:i===0?root:newId(),role:'SOURCE' as const,content_sha256:digest,duplicate_of:i===0?null:root}));
 const units:SourceUnit[]=sources.map(s=>({unit_id:newId(),source_id:s.id,ordinal:0,kind:'TEXT_SPAN',text,sha256:digest,readability:'READABLE',confidence:null,limitations:[],
  locator:{version:'P07-LOCATOR-1',kind:'TEXT_SPAN',page_or_ordinal:0,span:[0,4],bbox:null,path:null}}));
 const schema:Schema['SchemaDefinition']={schema_id:newId(),version:1,origin:'DISCOVERED',purpose:'合成重复事件',row_kind:'每次报名一行',fields:[{
  field_id:'item',label:'报名',order:0,type:'TEXT',required:true,nullable:false,unit:null,description:''}],identity_keys:[],rules:[],locale:'zh-CN',timezone:'Asia/Shanghai',rounding:'NONE',
  export_policy:{version:'1',formula_protection:true,csv_encoding:'UTF-8-BOM',csv_separator:','}};
 const evidence=units.map(u=>({evidence_id:newId(),unit_id:u.unit_id,locator:u.locator,excerpt:text}));
 const result=(incidence:number[][],identity=false)=>{
  const binding=identity?{...schema,identity_keys:['item']}:schema;
  return validateResult(contracts,binding,units,{protocol:'P07-CANDIDATE-1',schema_sha256:contentHash(binding),issues:[],limitations:[],evidence,
   records:incidence.map((ids,ordinal)=>({record_id:newId(),ordinal,disposition:'ACCEPTED',exclusion_reason:null,issue_ids:[],fields:[
    {field_id:'item',typed_value:text,raw_text:text,unit:null,status:'EXTRACTED',transform_chain:[],evidence_ids:ids.map(i=>evidence[i]!.evidence_id)}]})),
   coverage:units.map(u=>({unit_id:u.unit_id,disposition:'READ',reason:null}))});
 };
 return {sources,units,result};
}

describe('independent event evidence and candidate conservation',()=>{
 it('keeps supported counts 2–10 separately traceable in any cyclic order, never inferring equivalence by digest',()=>{
  for(let n=2;n<=10;n++){
   const {sources,units,result}=equalEvents(n);
   for(let shift=0;shift<n;shift++){
    const order=units.map((_,i)=>[(i+shift)%n]);const verified=result(order);
    assertEventReadings(sources,units);assertIndependentEvents(sources,verified);
    expect(new Set(sourceRecordLinks(verified).map(link=>link.source_id)).size).toBe(n);
    expect(verified.counts.accepted).toBe(n);
    expect(()=>assertEventReadings(sources,units.filter((_,i)=>i!==shift))).toThrow(/单独读取/);
    expect(()=>assertIndependentEvents(sources,result(order.slice(1)))).toThrow(/各自的记录/);
    expect(()=>assertIndependentEvents(sources,result([[...order[0]!,...order[1]!],...order.slice(2)]))).toThrow(/合并/);
   }
  }
 });
 it('allows multiple rows per occurrence without suppressing approved identity-key review',()=>{
  const {sources,result}=equalEvents(2),verified=result([[0],[1],[1]],true);assertIndependentEvents(sources,verified);
  expect(verified.records).toHaveLength(3);expect(verified.counts.needs_review).toBe(3);
  expect(verified.issues.some(i=>i.code==='DUPLICATE_IDENTITY')).toBe(true);
 });
 it('does not invent a relationship for ordinary sources, templates or a different digest',()=>{
  const {sources,result}=equalEvents(2),merged=result([[0,1]]);
  assertIndependentEvents(sources.map(s=>({...s,duplicate_of:null})),merged);
  assertIndependentEvents([sources[0]!,{...sources[1]!,role:'TEMPLATE'}],merged);
  assertIndependentEvents([{...sources[0]!,content_sha256:sha256('other')},sources[1]!],merged);
 });
 it('requires an active child even after the referenced original has been removed',()=>{
  const {sources,result}=equalEvents(3);
  assertIndependentEvents(sources.slice(1),result([[1],[2]]));
  expect(()=>assertIndependentEvents(sources.slice(1),result([[1,2]]))).toThrow(/合并/);
  expect(()=>assertIndependentEvents(sources.slice(1),result([[1]]))).toThrow(/各自的记录/);
 });
});

const {eventBody,eventReview,eventRows,checkEventReceipt}=await import('../../miniapp/src/source-events.js' as string);
function nativeFixture(){
 const session_id=newId(),source={role:'SOURCE',source_id:newId(),name:'合成姓名.txt',sha256:sha256('合成姓名'),status:'RECEIVED',bytes:12};
 const task={task_id:newId(),agent_session_id:session_id,version:4,source_set_version:3,sources:[source]};
 const state={accountId:newId(),task,session:{session_id,status:'INPUT_RECEIVED'},correction:false};
 const review=eventReview(state,task,source.source_id),body=eventBody(review,eventReview(state,task,source.source_id));
 const response={task_version:5,source_set_version:4,received_source:{...source,source_id:newId(),duplicate_relation:{protocol:'P07-SOURCE-EVENT-1',kind:'INDEPENDENT_EVENT',original_source_id:source.source_id}}};
 return {state,task,review,source,body,response};
}
describe('native source-event review scope',()=>{
 it('sends no body, filename or path, and requires explicit confirmation on the original version',()=>{
  const {body,review,response}=nativeFixture();contracts.validate('Request06',body);
  expect(body.duplicate_relation.confirm).toBe(true);expect(JSON.stringify(body)).not.toContain('合成姓名');
  checkEventReceipt(review,response);
  for(const key of Object.keys(review))expect(()=>eventBody(review,{...review,[key]:null})).toThrow(/失效/);
  expect(()=>eventBody(null,review)).toThrow();
 });
 it('refuses stale, reused, unrelated or incomplete successful responses',()=>{
  const {review,source,response}=nativeFixture();
  for(const change of [{task_version:6},{source_set_version:5},{reused_existing:true},{received_source:null},
   ...[{source_id:source.source_id},{sha256:sha256('changed')},{role:'TEMPLATE'},{status:'DELETED'},{duplicate_relation:null},
     {duplicate_relation:{...response.received_source.duplicate_relation,original_source_id:newId()}}].map(patch=>({received_source:{...response.received_source,...patch}}))]){
   expect(()=>checkEventReceipt(review,{...response,...change})).toThrow(/未核实/);
  }
 });
 it('does not offer independent copies of a template, inactive source, correction, or a full list',()=>{
  const {task,state,source}=nativeFixture();
  expect(eventRows(task.sources,false)[0].canRepeat).toBe(true);
  for(const changes of [{role:'TEMPLATE'},{status:'DELETED'},{sha256:'invalid'}])expect(eventRows([{...source,...changes}],false)[0].canRepeat).toBe(false);
  expect(eventRows(task.sources,true)[0].canRepeat).toBe(false);
  expect(()=>eventReview({...state,correction:true},task,source.source_id)).toThrow();
  expect(()=>eventReview({...state,session:{...state.session,status:'CLOSED'}},task,source.source_id)).toThrow();
  const sources=[source,...Array.from({length:9},()=>({...source,source_id:newId()}))];
  expect(eventRows(sources,false).every((item:{canRepeat:boolean})=>!item.canRepeat)).toBe(true);
  expect(()=>eventReview({...state,task:{...task,sources}},task,source.source_id)).toThrow(/上限/);
 });
});
