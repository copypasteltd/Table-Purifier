"""Build and independently verify versioned release archives from a clean tracked tree.
No services, provider calls, dependency installation or application deployment.
"""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BLOCKED_PARTS = {'.git', 'node_modules', 'runtime', 'coverage', '__pycache__', 'output'}
BLOCKED_NAMES = {'.env', 'config.local.json', 'douyin-product.json', 'processor-policy.json', 'isolation-profile.json', 'credentials.json', 'auth.json'}
BLOCKED_SUFFIXES = {'.pem', '.key', '.pfx', '.p12', '.pyc', '.exe', '.dll', '.zip'}
ARCHIVED_RECEIPTS = {
 'docs/背景/开发v1.0.0-固定流水线/files/output/development/package-receipt.json',
 'docs/背景/v3.1与开发v2.0-会话流程调整前/files/output/development/package-receipt.v2.0.0.json',
 'docs/背景/v3.1与开发v2.0-会话流程调整前/files/docs/背景/开发v1.0.0-固定流水线/files/output/development/package-receipt.json',
}
SECRET = re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|\bsk-(?:proj-)?[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16}')

def sha(data: bytes) -> str:
 return hashlib.sha256(data).hexdigest()

def git(*args: str) -> bytes:
 return subprocess.check_output(['git', *args], cwd=ROOT)

def json_bytes(value: object) -> bytes:
 return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode('utf-8')

def allowed(name: str, compiled=False) -> bool:
 p = PurePosixPath(name)
 if p.is_absolute() or '..' in p.parts or '\\' in name:
  return False
 if any(x in BLOCKED_PARTS for x in p.parts) and name not in ARCHIVED_RECEIPTS:
  return False
 if 'dist' in p.parts and not (compiled and p.parts[0] == 'dist'):
  return False
 if p.name in BLOCKED_NAMES or (p.name.startswith('.env.') and p.name != '.env.example'):
  return False
 if p.suffix.lower() in BLOCKED_SUFFIXES or p.name.endswith('.log'):
  return False
 if p.parts[:2] == ('config', 'release-evidence') and p.suffix == '.json' and not p.name.endswith('.example.json'):
  return False
 return True

def read_file(name: str, compiled=False) -> bytes:
 if not allowed(name, compiled):
  raise RuntimeError('Forbidden release path: ' + name)
 path = ROOT / name
 cursor = path
 while cursor != ROOT:
  if cursor.is_symlink() or (hasattr(cursor, 'is_junction') and cursor.is_junction()):
   raise RuntimeError('Linked release path: ' + name)
  cursor = cursor.parent
 if not path.is_file() or not path.resolve().is_relative_to(ROOT):
  raise RuntimeError('Not a regular project file: ' + name)
 data = path.read_bytes()
 if len(data) > 64 * 1024 * 1024:
  raise RuntimeError('Release member exceeds size bound: ' + name)
 if path.suffix.lower() in {'.ts','.js','.json','.md','.yml','.yaml','.txt','.py','.sh'} or path.name == '.env.example':
  if SECRET.search(data):
   raise RuntimeError('Potential secret in release member: ' + name)
 return data

def write_archive(out: Path, version: str, commit: str, kind: str, names: list[str], compiled=False) -> dict:
 selected = {name: read_file(name, compiled) for name in sorted(set(names))}
 rows = [{'path':name,'bytes':len(data),'sha256':sha(data)} for name,data in selected.items()]
 manifest = {'protocol':'P07-RELEASE-PACKAGE-1','version':version,'kind':kind,'source_commit':commit,
             'business_baseline':'v3.2','development_baseline':'P07-DEV 3.0.0','design_baseline':'B1.0.0',
             'scope':'CODE_BUILD_ONLY_NO_CREDENTIALS_RUNTIME_DEPENDENCIES_OR_DEPLOYMENT',
             'production_admitted':False,'sales_enabled':False,'files':rows}
 guide = ('词元拾序 ' + version + '\n\nSource commit: ' + commit + '\nPackage: ' + kind + '\n\n'
          'This is a verified code/build distribution, not platform submission or live-model/payment/device acceptance.\n'
          'Agent, commerce and platform flags remain disabled by default. Keep original channel/unit and seven-step lifecycle.\n'
          'Dependencies are not bundled. For backend use Node >=22.14.0 <27, npm ci, native PostgreSQL 18 and project-local Python tools.\n'
          'Full source contains scripts/migrate.ts and setup documents. Configure only your own approved credentials locally.\n'
          'Native projects have empty App IDs/API URL; import into the correct platform IDE after approved configuration.\n'
          'See docs/releases/' + version + '.md in the source package for validation, setup and known gaps.\n')
 prefix = 'ciyuan-shixu-' + version + '-' + kind + '/'
 path = out / (prefix[:-1] + '.zip')
 with zipfile.ZipFile(path, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as package:
  for name,data in [*selected.items(), ('RELEASE-MANIFEST.json',json_bytes(manifest)), ('RELEASE-README.txt',guide.encode('utf-8'))]:
   info=zipfile.ZipInfo(prefix+name,date_time=(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.create_system=3;info.external_attr=(stat.S_IFREG|0o644)<<16
   package.writestr(info,data)
 return {'name':path.name,'bytes':path.stat().st_size,'sha256':sha(path.read_bytes()),'kind':kind,'files':len(rows),'manifest_sha256':sha(json_bytes(manifest))}

def verify(out: Path, version: str, commit: str):
 receipt = json.loads((out/'release-manifest.json').read_text(encoding='utf-8'))
 if receipt['version'] != version or receipt['source_commit'] != commit or receipt['draft'] or receipt['prerelease']:
  raise RuntimeError('Release identity is not the requested formal tag')
 for row in receipt['assets']:
  path=out/row['name']
  if Path(row['name']).name != row['name'] or path.parent != out or path.name != row['name'] or path.stat().st_size != row['bytes'] or sha(path.read_bytes()) != row['sha256']:
   raise RuntimeError('Release archive identity mismatch')
  with zipfile.ZipFile(path) as package:
   names=package.namelist();prefix=path.stem+'/'
   if len(names)!=len(set(names)) or any(not name.startswith(prefix) for name in names):
    raise RuntimeError('Unsafe or duplicate archive names')
   raw=package.read(prefix+'RELEASE-MANIFEST.json');manifest=json.loads(raw)
   if sha(raw)!=row['manifest_sha256'] or manifest['source_commit']!=commit or manifest['version']!=version or manifest['kind']!=row['kind'] or len(manifest['files'])!=row['files'] or manifest['production_admitted'] or manifest['sales_enabled']:
    raise RuntimeError('Archive manifest identity mismatch')
   expected={prefix+item['path']:item for item in manifest['files']}
   if set(names)!=set(expected)|{prefix+'RELEASE-MANIFEST.json',prefix+'RELEASE-README.txt'}:
    raise RuntimeError('Unlisted archive data')
   for name,item in expected.items():
    if not allowed(item['path'],row['kind']=='backend') or stat.S_ISLNK(package.getinfo(name).external_attr>>16):
     raise RuntimeError('Forbidden packaged path')
    data=package.read(name)
    if len(data)!=item['bytes'] or sha(data)!=item['sha256'] or data!=read_file(item['path'],row['kind']=='backend'):
     raise RuntimeError('Packaged file changed: '+item['path'])
 checks=(out/'SHA256SUMS.txt').read_text(encoding='utf-8').splitlines()
 if len(checks)!=len(receipt['assets'])+1 or {line.split('  ',1)[1] for line in checks}!={row['name'] for row in receipt['assets']}|{'release-manifest.json'}:
  raise RuntimeError('Checksum inventory differs from release assets')
 for line in checks:
  digest,name=line.split('  ',1)
  if '/' in name or '\\' in name or sha((out/name).read_bytes())!=digest:
   raise RuntimeError('Release checksum mismatch')
 print(json.dumps({'status':'PASS','version':version,'source_commit':commit,'archives':len(receipt['assets']),
                   'files':sum(x['files'] for x in receipt['assets']),'scope':'ALL_ARCHIVE_BYTES_AND_CHECKSUMS_VERIFIED'},ensure_ascii=False))

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--version',required=True);parser.add_argument('--output',required=True);parser.add_argument('--verify-only',action='store_true');args=parser.parse_args()
 if not re.fullmatch(r'v[0-9]+\.[0-9]+\.[0-9]+',args.version):
  raise SystemExit('A stable vMAJOR.MINOR.PATCH version is required.')
 package=json.loads((ROOT/'package.json').read_text(encoding='utf-8'))
 if 'v'+package['version']!=args.version:
  raise SystemExit('Tag and package.json version differ.')
 out=(ROOT/args.output).resolve()
 if not out.is_relative_to(ROOT/'output'):
  raise SystemExit('Release outputs must be inside project output/.')
 commit=git('rev-parse','HEAD').decode().strip()
 if args.verify_only:
  verify(out,args.version,commit);return
 if git('status','--porcelain','--untracked-files=normal'):
  raise SystemExit('Commit the exact release tree before packaging.')
 if out.exists() and any(out.iterdir()):
  raise SystemExit('Output must be new/empty; existing assets are never overwritten.')
 out.mkdir(parents=True,exist_ok=True)
 tracked=[]
 for record in git('ls-files','-s','-z').decode('utf-8').split('\0'):
  if not record: continue
  meta,name=record.split('\t',1);mode=meta.split()[0]
  if mode not in {'100644','100755'}:
   raise RuntimeError('Unsupported tracked file mode: '+name)
  if allowed(name): tracked.append(name)
 source=[p for p in tracked if not p.startswith('dist/')]
 required=['package-lock.json','agent/skill/manifest.json','src/api/main.ts','src/mini-alipay/source-manifest.json','src/mini-douyin/source-manifest.json','docs/releases/'+args.version+'.md']
 if any(p not in source for p in required):
  raise RuntimeError('Required release source omitted.')
 native_config=json.loads((ROOT/'miniapp/config.generated.json').read_text(encoding='utf-8'))
 if native_config.get('apiBaseUrl') or any(native_config[p].get('appId') or native_config[p].get('approvedOfficePicker') for p in ['ALIPAY','DOUYIN']):
  raise RuntimeError('Configured personal/production native state must not be released.')
 for native in ['mini-alipay','mini-douyin']:
  m=json.loads((ROOT/'src'/native/'source-manifest.json').read_text(encoding='utf-8'))
  for item in m['source_inputs']:
   if sha(read_file(item['path']))!=item['sha256']: raise RuntimeError('Stale native source: '+item['path'])
  for item in m['files']:
   data=read_file('src/'+native+'/'+item['path'])
   if len(data)!=item['bytes'] or sha(data)!=item['sha256']: raise RuntimeError('Stale native output: '+item['path'])
 compiled=['dist/'+p.relative_to(ROOT/'dist').as_posix() for p in (ROOT/'dist').rglob('*') if p.is_file()]
 if not {'dist/api/main.js','dist/worker/main.js','dist/shared/execution.js'}.issubset(compiled):
  raise RuntimeError('Complete backend build is required.')
 common=[p for p in tracked if p in {'package.json','package-lock.json','.env.example','README.md','README.en.md','SOURCE_README.md'} or p.startswith(('agent/','migrations/','native/','config/','assets/','scripts/','docs/releases/','docs/deployment/','docs/实施/')) or p.startswith('src/') and not p.startswith(('src/mini-alipay/','src/mini-douyin/'))]
 assets=[write_archive(out,args.version,commit,'source',source),write_archive(out,args.version,commit,'backend',common+compiled,True)]
 for native in ['mini-alipay','mini-douyin']:
  names=[p for p in tracked if p.startswith('src/'+native+'/') or p in {'miniapp/config.example.json','docs/releases/'+args.version+'.md'}]
  assets.append(write_archive(out,args.version,commit,native,names))
 receipt={'protocol':'P07-RELEASE-1','version':args.version,'source_commit':commit,'draft':False,'prerelease':False,
          'release_type':'FORMAL_CODE_AND_BUILD_DISTRIBUTION','production_admitted':False,'sales_enabled':False,'assets':assets}
 (out/'release-manifest.json').write_bytes(json_bytes(receipt))
 checksum_names=[r['name'] for r in assets]+['release-manifest.json']
 (out/'SHA256SUMS.txt').write_text(''.join(sha((out/name).read_bytes())+'  '+name+'\n' for name in checksum_names),encoding='utf-8',newline='\n')
 verify(out,args.version,commit)
 print(json.dumps(receipt,ensure_ascii=False))

if __name__=='__main__': main()
