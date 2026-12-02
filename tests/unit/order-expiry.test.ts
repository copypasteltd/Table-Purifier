import {describe,expect,it} from 'vitest';
import {orderRecoveryDecision,orderReconfirmSchema,type ExpiryState} from '../../src/shared/order-recovery.js';
const baseline:ExpiryState={quoteExpired:true,runtimeLive:true,scopeMatches:true,retired:false,payment:'NOT_CREATED',refundedOrReserved:false,reconciliation:false,attempts:0,closureFresh:false,hasRun:false};
describe('original order expiry is never payment or unpaid closure proof',()=>{
 it('allows only explicit never-submitted or verified-recent unpaid closure while original scope remains live',()=>{
  expect(orderRecoveryDecision(baseline)).toMatchObject({can_reconfirm:true,reason_code:'NEVER_SUBMITTED'});
  expect(orderRecoveryDecision({...baseline,payment:'CLOSED',attempts:1,closureFresh:true})).toMatchObject({can_reconfirm:true,reason_code:'VERIFIED_CLOSED'});
 });
 it.each(['PENDING','UNKNOWN','FAILED','CONFIRMED','NOT_REQUIRED','invalid'])('does not treat %s as unpaid because a local quote expired',payment=>{
  expect(orderRecoveryDecision({...baseline,payment,attempts:1,closureFresh:true}).can_reconfirm).toBe(false);
 });
 it('exhausts a finite boolean/status domain with an independently expressed recovery invariant',()=>{
  let cases=0;for(const payment of ['NOT_CREATED','PENDING','UNKNOWN','CLOSED','FAILED','CONFIRMED'])for(let mask=0;mask<256;mask++)for(const attempts of [0,1,2]){
   const s={...baseline,payment,attempts,quoteExpired:!!(mask&1),runtimeLive:!!(mask&2),scopeMatches:!!(mask&4),retired:!!(mask&8),refundedOrReserved:!!(mask&16),reconciliation:!!(mask&32),closureFresh:!!(mask&64),hasRun:!!(mask&128)};
   const expected=s.quoteExpired&&s.runtimeLive&&s.scopeMatches&&!s.retired&&!s.refundedOrReserved&&!s.reconciliation&&!s.hasRun&&(payment==='NOT_CREATED'&&attempts===0||payment==='CLOSED'&&s.closureFresh);
   expect(orderRecoveryDecision(s).can_reconfirm).toBe(expected);cases++;
  }expect(cases).toBe(4608);
 });
 it('requires exact original versions and explicit confirmation without accepting other write controls',()=>{
  const body={expected_order_version:1,expected_task_version:2,expected_session_version:3,confirm:true};expect(orderReconfirmSchema.parse(body)).toEqual(body);
  for(const patch of [{confirm:false},{expected_order_version:0},{expected_task_version:0.5},{new_quote:true}])expect(()=>orderReconfirmSchema.parse({...body,...patch})).toThrow();
 });
});
