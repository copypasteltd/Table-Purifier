import {z} from 'zod';
import {statementRequest,statementComparisonResponse,comparisonCodes} from './statement-comparison.js';
import {contentHash,sha256} from './crypto.js';
import {invariant} from './errors.js';
export const STATEMENT_REPORT='P07-STATEMENT-REPORT-1' as const;
export const hashSchema=z.string().regex(/^[a-f0-9]{64}$/);
export const saveStatementReport=z.object({statement:statementRequest,expected_statement_sha256:hashSchema,expected_local_snapshot_sha256:hashSchema,confirm_save_unverified:z.literal(true)}).strict();
export const triageState=z.enum(['OPEN','INVESTIGATING','WAITING_SOURCE']);
export const triageCommand=z.object({owner_id:z.uuid(),expected_version:z.number().int().min(0).max(999),to_state:triageState,reason_code:z.enum(['CHECK_ORIGINAL_FACTS','REQUEST_SOURCE_EVIDENCE','RETURN_TO_QUEUE']),evidence_sha256:hashSchema,confirm_nonfinancial:z.literal(true)}).strict();
export type TriageState=z.infer<typeof triageState>;export type TriageCommand=z.infer<typeof triageCommand>;
export function allowedTriage(from:TriageState,to:TriageState,reason:TriageCommand['reason_code']){return from!==to&&({INVESTIGATING:'CHECK_ORIGINAL_FACTS',WAITING_SOURCE:'REQUEST_SOURCE_EVIDENCE',OPEN:'RETURN_TO_QUEUE'} as const)[to]===reason;}
export const discrepancySchema=z.object({side:z.enum(['STATEMENT','LOCAL']),source_row_sha256:hashSchema.nullable(),ledger_id:z.uuid().nullable(),original_order_id:z.uuid().nullable(),original_refund_id:z.uuid().nullable(),kind:z.enum(['PAYMENT','REFUND']),fact_key_sha256:hashSchema,codes:z.array(z.enum(comparisonCodes)).min(1).max(comparisonCodes.length)}).strict();
export type Discrepancy=z.infer<typeof discrepancySchema>;
/** Hash free-form source row IDs; retain no original normalized statement rows or provider keys. */
export function reportProjection(value:unknown){
 const report=statementComparisonResponse.parse(value),items:Discrepancy[]=[];
 for(const row of report.statement_results)if(row.codes.length)items.push({side:'STATEMENT',source_row_sha256:sha256(row.row_id),ledger_id:null,original_order_id:row.original_order_id,original_refund_id:row.original_refund_id,kind:row.kind,fact_key_sha256:row.fact_key_sha256,codes:row.codes});
 for(const row of report.local_results)items.push({side:'LOCAL',source_row_sha256:null,ledger_id:row.ledger_id,original_order_id:row.original_order_id,original_refund_id:null,kind:row.kind,fact_key_sha256:row.fact_key_sha256,codes:row.codes});
 items.sort((a,b)=>contentHash(a)<contentHash(b)?-1:contentHash(a)>contentHash(b)?1:0);
 const {statement_results:_,local_results:__,...metadata}=report;
 const body={protocol:STATEMENT_REPORT,comparison:metadata,discrepancy_count:items.length};
 invariant(items.length===report.counts.difference_rows&&new Set(items.map(contentHash)).size===items.length,'STATEMENT_REPORT_INVALID','差异报告条数或标识不可核对。',503);
 return {body,items,snapshot_identity:contentHash({statement_sha256:report.statement_sha256,local_snapshot_sha256:report.local_snapshot_sha256}),body_sha256:contentHash(body),evidence_sha256:contentHash({body,items})};
}
export const reportBodySchema=z.object({protocol:z.literal(STATEMENT_REPORT),comparison:statementComparisonResponse.omit({statement_results:true,local_results:true}),discrepancy_count:z.number().int().min(0).max(1500)}).strict();
export interface TriageEventFact {discrepancy_id:string;sequence:number;from_state:TriageState;to_state:TriageState;reason_code:TriageCommand['reason_code'];evidence_sha256:string;actor_sha256:string;action_key_sha256:string;previous_event_sha256:string|null;}
export const triageEventHash=(event:TriageEventFact)=>contentHash({protocol:STATEMENT_REPORT,...event});
