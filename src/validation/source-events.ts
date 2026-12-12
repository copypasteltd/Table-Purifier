import type {SourceRow} from '../domain/models.js';
import {invariant} from '../shared/errors.js';
import {sourceRecordLinks} from './lineage.js';
import type {SourceUnit,ValidatedResult} from './result.js';

type SourceIdentity=Pick<SourceRow,'id'|'role'|'content_sha256'|'duplicate_of'>;

// Equality alone says nothing about business identity. An explicit declaration
// applies to all active occurrences of those bytes, even after removing a parent.
function eventSources(sources:SourceIdentity[]){
 const hashes=new Set(sources.filter(s=>s.role==='SOURCE'&&s.duplicate_of).map(s=>s.content_sha256));
 return sources.filter(s=>s.role==='SOURCE'&&hashes.has(s.content_sha256));
}
export function assertEventReadings(sources:SourceIdentity[],units:SourceUnit[]){
 const read=new Set(units.map(u=>u.source_id));
 invariant(eventSources(sources).every(s=>read.has(s.id)),'SOURCE_EVENT_NOT_READ','另计的每次业务都必须单独读取，不能按内容去重。',422);
}

/** Mechanical lower bound on evidence, not an assertion about semantic row counts. */
export function assertIndependentEvents(sources:SourceIdentity[],result:ValidatedResult){
 const active=eventSources(sources);
 if(!active.length)return;
 const hashes=new Map(active.map(s=>[s.id,s.content_sha256]));
 const seen=new Set<string>(),recordSources=new Map<string,string>();
 for(const link of sourceRecordLinks(result)){
  const digest=hashes.get(link.source_id);if(!digest)continue;
  const key=digest+':'+link.record_id;
  invariant(!recordSources.has(key)||recordSources.get(key)===link.source_id,
   'SOURCE_EVENTS_MERGED','同内容的独立业务事件不能合并为同一条记录。',422);
  recordSources.set(key,link.source_id);seen.add(link.source_id);
 }
 invariant(active.every(s=>seen.has(s.id)),'SOURCE_EVENT_EVIDENCE_MISSING','独立业务事件缺少各自的记录和字段证据，不能交付。',422);
}
