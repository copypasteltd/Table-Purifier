import {z} from 'zod';
import type {Schema} from '../shared/contracts.js';
import {contentHash} from '../shared/crypto.js';
import type {EvidenceRelease} from './release-evidence.js';
import type {Transaction} from '../db/database.js';
const text=z.string().min(1).max(200),hash=z.string().regex(/^[a-f0-9]{64}$/);
export const capabilityFlagsSchema=z.object({file_input:z.boolean(),template_input:z.boolean(),preview:z.boolean(),export:z.boolean(),payment:z.boolean()}).strict();
export const originEnvironmentSchema=z.object({provider:z.enum(['ALIPAY','DOUYIN']),app_alias:text,os:z.enum(['ANDROID','IOS']),host_version:text,base_sdk:text,build_id:text}).strict();
export const tradeAdmissionSchema=z.object({protocol:z.literal('P07-TRADE-ADMISSION-1'),environment:originEnvironmentSchema,release_id:z.uuid(),capability_version:text,
 sku_id:text,settlement_unit:z.enum(['CNY_FEN','DOUYIN_DIAMOND']),flags_sha256:hash,evidence_sha256:hash,price_policy_sha256:hash}).strict();
export type TradeAdmission=z.infer<typeof tradeAdmissionSchema>;
export interface AdmissionRelease extends EvidenceRelease {id:string;commercial_enabled:boolean;}
export function admissionSnapshot(release:AdmissionRelease,environment:Schema['Environment'],pricePolicy:unknown):TradeAdmission{
 return tradeAdmissionSchema.parse({protocol:'P07-TRADE-ADMISSION-1',environment,release_id:release.id,capability_version:release.capability_version,sku_id:release.sku_id,settlement_unit:release.settlement_unit,
  flags_sha256:contentHash(capabilityFlagsSchema.parse(release.flags)),evidence_sha256:contentHash(release.evidence_index),price_policy_sha256:contentHash(pricePolicy)});
}
/** Application observations are shared; migration 0017 serializes operator changes to this exact scope. */
export async function lockTradeRelease(tx:Transaction,environment:Schema['Environment']):Promise<void>{
 await tx.query("SELECT pg_advisory_xact_lock_shared(hashtextextended(jsonb_build_array('p07-trade-release',$1::text,$2::text,$3::text,$4::text)::text,0))",[environment.provider,environment.app_alias,environment.os,environment.build_id]);
}
