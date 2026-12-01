import {z} from 'zod';
const hash=z.string().regex(/^[a-f0-9]{64}$/);
export const uploadIdentitySchema=z.object({expected_sha256:hash,expected_bytes:z.number().int().min(1).max(20_000_000)}).strict();
export const uploadReceiptSchema=z.object({protocol:z.literal('P07-UPLOAD-RECEIPT-1'),upload_id:z.uuid(),task_id:z.uuid(),session_id:z.uuid(),role:z.enum(['SOURCE','TEMPLATE']),
 status:z.enum(['ISSUED','BUSY','RECEIVED','COMPLETED','ABANDONED','CLOSED','CORRUPT','EXPIRED']),expected_sha256:hash,expected_bytes:z.number().int().positive().max(20_000_000),
 mime:z.string().min(1).max(200),source_id:z.uuid().nullable(),linked:z.boolean(),removed:z.boolean(),editable:z.boolean(),can_resume:z.boolean(),can_complete:z.boolean(),expires_at:z.iso.datetime(),observed_at:z.iso.datetime()}).strict();
export const uploadListSchema=z.object({protocol:z.literal('P07-UPLOAD-LIST-1'),task_id:z.uuid(),items:z.array(uploadReceiptSchema).max(11),complete:z.literal(true)}).strict();
