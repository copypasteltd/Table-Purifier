import EmbeddedPostgres from 'embedded-postgres';
import { createServer } from 'node:net';
import { mkdir,realpath,rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import pg from 'pg';
import { PROJECT_ROOT } from '../../src/shared/config.js';
import { randomToken,newId } from '../../src/shared/crypto.js';
import { migrate } from '../../src/db/migrate.js';
import { Database } from '../../src/db/database.js';
import { inside } from '../../src/storage/local-store.js';

async function freePort():Promise<number> {
  const server=createServer();await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const address=server.address();if(!address||typeof address==='string')throw new Error('No local test port.');
  await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));return address.port;
}

export async function nativePostgres() {
  const root=join(PROJECT_ROOT,'runtime','tests','postgres-'+newId());await mkdir(root,{recursive:true});
  const password=randomToken();const port=await freePort();const messages:string[]=[];
  // Only cluster bootstrap skips the initial filesystem sync; actual server
  // fsync, transaction durability, all assertions and existing deadlines stay on.
  // The initialized cluster is disposable and never reused after a crash.
  const postgres=new EmbeddedPostgres({databaseDir:join(root,'data'),user:'p07_test_admin',password,port,persistent:true,
    authMethod:'scram-sha-256',createPostgresUser:false,initdbFlags:[process.platform==='win32'?'--encoding=SQL_ASCII':'--encoding=UTF8','--locale=C','--no-sync'],
    postgresFlags:['-h','127.0.0.1','-c','max_connections=30','-c','shared_buffers=16MB'],
    onLog:(line:string)=>{messages.push(line);if(messages.length>20)messages.shift();},
    onError:(line:unknown)=>{messages.push(String(line));if(messages.length>20)messages.shift();}});
  // Windows taskkill can orphan PG18 I/O workers after the postmaster exits.
  // pg_ctl owns exactly this temporary data directory, writes to a local log,
  // and waits for owned postmaster shutdown instead of killing a shared executable.
  // This disposable test cluster uses immediate shutdown after all client pools
  // close: no shutdown checkpoint or recoverable DB is needed before its deletion.
  // Production shutdown and durability tests are deliberately not changed.
  // pg_ctl start may leave a Windows launch helper holding its inherited cwd briefly.
  // Use the stable project root; all data/log paths stay absolute and cluster-private.
  // Never make the directory to be removed an inherited process working directory.
  let controlled=false;const execute=promisify(execFile);
  const binaryModule='@embedded-postgres/windows-x64';
  const windowsBinary=process.platform==='win32'?await import(binaryModule) as {pg_ctl:string}:null;
  const pgControl=windowsBinary?await realpath(windowsBinary.pg_ctl):null;
  if(pgControl&&!inside(PROJECT_ROOT,pgControl))throw new Error('Test pg_ctl must be project-local.');
  const start=async()=>{
    if(!pgControl){await postgres.start();return;}
    controlled=true;await execute(pgControl,['-D',join(root,'data'),'-l',join(root,'postgres.log'),'-w','-t','30','-o',`-p ${port} -h 127.0.0.1 -c max_connections=30 -c shared_buffers=16MB`,'start'],{cwd:PROJECT_ROOT,timeout:35_000,windowsHide:true,maxBuffer:64_000});
  };
  const stop=async()=>{
    if(!pgControl){await postgres.stop();return;}
    if(!controlled)return;
    try{await execute(pgControl,['-D',join(root,'data'),'status'],{cwd:PROJECT_ROOT,timeout:5_000,windowsHide:true,maxBuffer:64_000});}
    catch(error){if((error as {code?:unknown}).code===3){controlled=false;return;}throw error;}
    await execute(pgControl,['-D',join(root,'data'),'-m','immediate','-w','-t','30','stop'],{cwd:PROJECT_ROOT,timeout:35_000,windowsHide:true,maxBuffer:64_000});
    controlled=false;
  };
  const bootstrapUrl=`postgresql://p07_test_admin:${password}@127.0.0.1:${port}/postgres`;
  const adminUrl=bootstrapUrl.replace(/\/postgres$/,'/p07_test');
  let admin:pg.Pool|undefined;let app:Database|undefined;let worker:Database|undefined;
  try {
    await postgres.initialise();await start();
    const bootstrap=new pg.Client({connectionString:bootstrapUrl});await bootstrap.connect();
    try { await bootstrap.query("CREATE DATABASE p07_test TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'"); }
    finally { await bootstrap.end(); }
    await migrate(adminUrl,join(PROJECT_ROOT,'migrations'));
    admin=new pg.Pool({connectionString:adminUrl,max:3});
    await admin.query(`CREATE ROLE p07_test_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${password}';
      GRANT p07_app TO p07_test_app;
      CREATE ROLE p07_test_worker LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${password}';
      GRANT p07_worker TO p07_test_worker;`);
    app=new Database(`postgresql://p07_test_app:${password}@127.0.0.1:${port}/p07_test`,3);
    worker=new Database(`postgresql://p07_test_worker:${password}@127.0.0.1:${port}/p07_test`,3);
    return {admin,app,worker,adminUrl,root,async close(){
      await app!.close();await worker!.close();await admin!.end();await stop();
      if(!inside(join(PROJECT_ROOT,'runtime','tests'),root))throw new Error('Unsafe test cleanup path.');
      await rm(root,{recursive:true,force:true,maxRetries:8,retryDelay:150});
    }};
  } catch(error) {
    await app?.close();await worker?.close();await admin?.end();await stop().catch(()=>undefined);
    throw new Error(`Native PostgreSQL test failed: ${String(error)}\n${messages.join('\n').split(password).join('[redacted]')}`);
  }
}
