import {readFile,readdir} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const flags=Object.fromEntries(process.argv.slice(2).reduce((all,value,index,argv)=>{if(index%2===0)all.push([value,argv[index+1]]);return all;},[]));
const version=flags['--version'],folder=resolve(flags['--assets']??'');
if(!/^v\d+\.\d+\.\d+$/.test(version??''))throw new Error('Stable release version required.');
const repository=process.env.GITHUB_REPOSITORY;
if(repository!=='copypasteltd/Table-Purifier')throw new Error('Release repository is not the authorized repository.');
if(process.env.GITHUB_REF!=='refs/tags/'+version)throw new Error('Only the matching stable tag may publish.');
const token=process.env.GH_TOKEN;if(!token)throw new Error('Workflow token is unavailable.');
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifest=JSON.parse(await readFile(resolve(folder,'release-manifest.json'),'utf8'));
if(manifest.protocol!=='P07-RELEASE-1'||manifest.version!==version||manifest.source_commit!==head||manifest.draft!==false||manifest.prerelease!==false||manifest.production_admitted!==false||manifest.sales_enabled!==false||manifest.assets.length!==4)throw new Error('Release manifest or tag identity mismatch.');
const archives=new Map(manifest.assets.map(item=>[item.name,item]));
const checksumText=await readFile(resolve(folder,'SHA256SUMS.txt'),'utf8'),checks=checksumText.trim().split('\n').map(line=>line.split('  '));
const files=[...archives.keys(),'release-manifest.json','SHA256SUMS.txt'];
if(new Set(files).size!==6||checks.length!==5||checks.some(([digest,name])=>!/^([a-f0-9]{64})$/.test(digest)||!files.includes(name)||name==='SHA256SUMS.txt')||new Set(checks.map(([,name])=>name)).size!==5)throw new Error('Incomplete release checksum inventory.');
if((await readdir(folder)).sort().join('\n')!==[...files].sort().join('\n'))throw new Error('Unlisted release output files.');
const blobs=new Map();for(const name of files){if(name!==basename(name)||!/^[-A-Za-z0-9_.]+$/.test(name))throw new Error('Unsafe release asset filename.');const bytes=await readFile(resolve(folder,name)),digest=hash(bytes);if(checks.some(([expected,file])=>file===name&&expected!==digest))throw new Error('Checksum mismatch: '+name);const row=archives.get(name);if(row&&(row.sha256!==digest||row.bytes!==bytes.length))throw new Error('Archive digest mismatch: '+name);blobs.set(name,{bytes,digest});}
const api='https://api.github.com/repos/'+repository,headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Table-Purifier-release'};
async function request(url,options={}){if(!url.startsWith(api+'/')&&!url.startsWith('https://uploads.github.com/repos/'+repository+'/'))throw new Error('Unexpected publishing endpoint.');const response=await fetch(url,{...options,headers:{...headers,...options.headers},redirect:'error',signal:AbortSignal.timeout(120000)});const raw=await response.text();let value;try{value=JSON.parse(raw);}catch{value={};}if(!response.ok&&response.status!==404)throw new Error('GitHub release request failed: '+response.status+' '+(value.message??'No details'));return {status:response.status,value};}
const tag=await request(api+'/git/ref/tags/'+version);if(tag.status!==200)throw new Error('Requested tag is absent.');let object=tag.value.object;for(let depth=0;object.type==='tag'&&depth<5;depth++){object=(await request(api+'/git/tags/'+object.sha)).value.object;}if(object.type!=='commit'||object.sha!==head)throw new Error('Remote tag does not identify the built source.');
const body=await readFile(resolve('docs/releases/'+version+'.md'),'utf8');
let current=await request(api+'/releases/tags/'+version),release=current.value;
if(current.status===404){release=(await request(api+'/releases',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tag_name:version,target_commitish:head,name:'词元拾序 '+version,body,draft:true,prerelease:false,generate_release_notes:false})})).value;}
if(release.tag_name!==version||release.prerelease)throw new Error('Existing release identity differs.');
let remote=(await request(api+'/releases/'+release.id+'/assets?per_page=100')).value;if(!Array.isArray(remote))throw new Error('Release assets cannot be inspected.');
for(const name of files){const local=blobs.get(name),old=remote.find(item=>item.name===name);if(old){if(old.state!=='uploaded'||old.size!==local.bytes.length||old.digest!=='sha256:'+local.digest)throw new Error('Existing release asset conflicts; refusing overwrite: '+name);continue;}if(!release.draft)throw new Error('Published release is immutable; refusing to add missing assets.');const uploaded=await request('https://uploads.github.com/repos/'+repository+'/releases/'+release.id+'/assets?name='+encodeURIComponent(name),{method:'POST',headers:{'content-type':name.endsWith('.zip')?'application/zip':name.endsWith('.json')?'application/json':'text/plain','content-length':String(local.bytes.length)},body:local.bytes});if(uploaded.value.state!=='uploaded'||uploaded.value.size!==local.bytes.length||uploaded.value.digest!=='sha256:'+local.digest)throw new Error('Uploaded asset failed exact digest verification.');}
remote=(await request(api+'/releases/'+release.id+'/assets?per_page=100')).value;if(remote.length!==files.length||remote.some(item=>!files.includes(item.name)))throw new Error('Release asset set is not exact.');
if(release.draft)release=(await request(api+'/releases/'+release.id,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({name:'词元拾序 '+version,body,draft:false,prerelease:false,make_latest:'true'})})).value;
if(release.draft||release.prerelease)throw new Error('Release is not formally published.');
console.log(JSON.stringify({status:'PUBLISHED',tag:version,source_commit:head,url:release.html_url,draft:release.draft,prerelease:release.prerelease,assets:remote.map(item=>({name:item.name,bytes:item.size,digest:item.digest,url:item.browser_download_url}))},null,2));
