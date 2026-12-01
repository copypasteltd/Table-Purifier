import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),dir=path.join(root,'docs/实施/2026-12-01-缺口盘点');
// Read-only structure/coverage checker; run from the project root.
const get=async name=>JSON.parse(await readFile(path.join(dir,name),'utf8'));
const ledger=await get('gaps.json'),progress=await get('progress.json'),probe=await get('probe-results.json');
const text=await readFile(path.join(dir,'README.md'),'utf8');
const errors=[];function check(ok,message){if(!ok)errors.push(message);}
const expected=n=>Array.from({length:n},(_,i)=>String(i+1).padStart(2,'0'));
check(progress.requirements.length===42,'requirements length');
check(new Set(progress.requirements.map(x=>x.id)).size===42,'unique requirements');
check(expected(42).every(n=>progress.requirements.some(x=>x.id==='P07-F'+n)),'all F01-F42');
check(progress.requirements.filter(x=>x.priority==='P0').length===38,'38 P0');
check(progress.backlog.length===66&&new Set(progress.backlog.map(x=>x.id)).size===66,'66 unique backlog');
check(ledger.gaps.length===37&&new Set(ledger.gaps.map(x=>x.id)).size===37,'37 unique gaps');
check(ledger.external.length===15&&new Set(ledger.external.map(x=>x.id)).size===15,'15 external');
const ids=new Set([...ledger.gaps,...ledger.external].map(x=>x.id));
for(const row of [...progress.requirements,...progress.backlog])for(const id of [...row.gap_ids,...row.verification_ids])check(ids.has(id),'unresolved id '+id);
for(const row of [...ledger.gaps,...ledger.external]){check(text.includes('id="'+row.id.toLowerCase()+'"'),'anchor '+row.id);check(row.work_status==='OPEN','not open '+row.id);}
const anchors=new Set([...text.matchAll(/<a id="([^"]+)"/g)].map(m=>m[1]));let links=0;
for(const m of text.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)){let target=m[1].replace(/^<|>$/g,'');if(/^[a-z][\w+.-]*:/i.test(target))continue;if(target.startsWith('#')){check(anchors.has(target.slice(1)),'internal '+target);continue;}const [p,a]=target.split('#'),full=path.resolve(dir,decodeURIComponent(p)),relative=path.relative(root,full);check(relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative),'outside '+target);try{const s=await stat(full);check(s.isFile()||s.isDirectory(),'not file '+target);if(a?.startsWith('L')){const n=Number(a.slice(1).split('-')[0]);const lines=(await readFile(full,'utf8')).split('\n');check(n>=1&&n<=lines.length,'line anchor '+target);}}catch{errors.push('missing '+target);}links++;}
check(probe.results.length===5&&probe.scope==='SYNTHETIC_PURE_FUNCTION_ONLY'&&!probe.database&&!probe.model&&!probe.payment&&!probe.browser,'probe boundary');
console.log(JSON.stringify({scope:'REPORT_STRUCTURE_AND_LINKS_ONLY',requirements:42,backlog:66,gaps:37,external:15,checked_links:links,errors},null,2));if(errors.length)process.exitCode=1;
