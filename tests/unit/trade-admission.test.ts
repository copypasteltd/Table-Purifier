import {expect,it} from 'vitest';
import {admissionSnapshot,originEnvironmentSchema,tradeAdmissionSchema} from '../../src/domain/trade-admission.js';
import {contentHash,newId} from '../../src/shared/crypto.js';
const release={id:newId(),capability_version:'synthetic',commercial_enabled:true,sku_id:'synthetic-sku',settlement_unit:'CNY_FEN',price_policy:null,flags:{file_input:true,template_input:false,preview:true,export:true,payment:true},evidence_index:{refs:['a.json'],files:[{path:'a.json',sha256:'a'.repeat(64)}]}},price={id:'synthetic-price',baseMinor:100,unitMinor:10,maxMinor:3000};
it('commits every dimension in a bounded four-environment Unicode/SDK/price domain independently of key insertion order',()=>{
 for(const provider of ['ALIPAY','DOUYIN'] as const)for(const os of ['ANDROID','IOS'] as const)for(const host of ['1','中文','😀','e\u0301'])for(const base of [1,100,999999]){
  const env={provider,app_alias:'synthetic',os,host_version:host,base_sdk:'sdk1',build_id:'build1'},p={...price,baseMinor:base,maxMinor:1000000};
  const snap=admissionSnapshot(release,env,p),digest=contentHash(snap);expect(tradeAdmissionSchema.parse(JSON.parse(JSON.stringify(snap)))).toEqual(snap);
  const reverse=Object.fromEntries(Object.entries(env).reverse());expect(contentHash(admissionSnapshot(release,reverse as typeof env,Object.fromEntries(Object.entries(p).reverse())))).toBe(digest);
  for(const patch of [{host_version:host+'!'},{base_sdk:'sdk2'},{build_id:'build2'},{app_alias:'other'},{os:os==='IOS'?'ANDROID':'IOS'},{provider:provider==='ALIPAY'?'DOUYIN':'ALIPAY'}])expect(contentHash(admissionSnapshot(release,{...env,...patch} as typeof env,p))).not.toBe(digest);
  for(const patch of [{id:newId()},{sku_id:'other'},{capability_version:'other'},{settlement_unit:'DOUYIN_DIAMOND'},{flags:{...release.flags,export:false}},{evidence_index:{refs:['b.json']}}])expect(contentHash(admissionSnapshot({...release,...patch},env,p))).not.toBe(digest);
  expect(contentHash(admissionSnapshot(release,env,{...p,baseMinor:base+1}))).not.toBe(digest);
 }
});
it('refuses unknown original-environment fields and partial snapshots rather than guessing historical facts',()=>{
 const environment={provider:'ALIPAY',app_alias:'synthetic',os:'ANDROID',host_version:'1',base_sdk:'1',build_id:'1'};
 for(const bad of [null,{}, {...environment,provider:'WEB'},{...environment,host_version:''},{...environment,token:'private'}])expect(originEnvironmentSchema.safeParse(bad).success).toBe(false);
 for(const bad of [null,{}, {protocol:'P07-TRADE-ADMISSION-1',environment},{...admissionSnapshot(release,environment as never,price),evidence_sha256:'bad'}])expect(tradeAdmissionSchema.safeParse(bad).success).toBe(false);
});
