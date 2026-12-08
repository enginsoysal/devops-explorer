// Opt-in synthetic regression for the reported many-file repository-pack rejection.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {AzureClient,scanSelection}=require('../electron/core.cjs');const {cliCredential}=require('../electron/auth.cjs');const {builtInUpload}=require('../electron/upload-engine.cjs');
(async()=>{
 const org=process.env.DEX_TEST_ORG,project=process.env.DEX_TEST_PROJECT;if(!org||!project?.toLowerCase().includes('sandbox'))throw Error('Use an explicitly authorized sandbox.');
 const {token}=await cliCredential(org),client=new AzureClient(org,token,true),actor=await client.currentIdentity();const repo=(await client.repos(project)).find(r=>r.name==='Protocol-Engine-Sandbox');if(!repo)throw Error('Run protocol-azure-smoke.cjs to initialize the dedicated sandbox repository.');
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'dex-many-pack-'))),count=2880,total=780*1024*1024,stamp=Date.now(),expected=new Map();
 try{
  const base=Math.floor(total/count),remainder=total%count;
  for(let i=0;i<count;i++){
   const name=`Packages/App-${String(Math.floor(i/80)).padStart(2,'0')}/file-${String(i).padStart(4,'0')}.bin`,size=base+(i<remainder?1:0),payload=Buffer.alloc(size);crypto.randomFillSync(payload,0,Math.floor(size*0.48));
   const full=path.join(root,...name.split('/'));await fs.mkdir(path.dirname(full),{recursive:true});await fs.writeFile(full,payload);expected.set(name,crypto.createHash('sha1').update(`blob ${size}\0`).update(payload).digest('hex'));
  }
  const scan=await scanSelection(root,['Packages']);assert.equal(scan.files.length,count);assert.equal(scan.bytes,total);scan.files.forEach(f=>f.destination=`/pack-${stamp}/${f.relative}`);
  console.log('Generated 2880 synthetic files, 780 MiB; approximately 48% incompressible data.');let last=-1,packSize=0,framing;
  const plan={actor,organization:org,project,repo:repo.id,branch:repo.defaultBranch,head:await client.head(project,repo.id,repo.defaultBranch),source:root,files:scan.files,bytes:scan.bytes,message:'test: many-file streamed repository pack'};
  const result=await builtInUpload(plan,{client,token,bearer:true,useLfs:false,progress:p=>{
   if(p.detail?.startsWith('Repository pack:')){framing=p.detail;console.log(p.detail);}
   if(p.message.startsWith('Sending repository pack:')){packSize=p.total;const percent=Math.floor(p.bytes/p.total*100);if(percent>=last+20){last=percent;console.log('Pack streaming: '+percent+'%.');}}
  }});
  assert.ok(framing.includes('chunked'));assert.equal(result.lfsFiles,0);assert.ok(packSize>350*1024*1024);
  const items=await client.items(project,repo.id,repo.defaultBranch,`/pack-${stamp}`,true),files=items.filter(i=>!i.directory);assert.equal(files.length,count);
  for(const entry of files){const name=entry.path.slice(`/pack-${stamp}/`.length);assert.equal(entry.objectId,expected.get(name));}
  for(const index of [0,1439,2879]){
   const source=scan.files[index];const url=new URL(`https://dev.azure.com/${org}/${encodeURIComponent(project)}/_apis/git/repositories/${repo.id}/items`);url.search=new URLSearchParams({path:source.destination,'api-version':'7.1','versionDescriptor.version':result.commit,'versionDescriptor.versionType':'commit'}).toString();
   const response=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/octet-stream'},redirect:'error'});assert.ok(response.ok);assert.deepEqual(Buffer.from(await response.arrayBuffer()),await fs.readFile(source.full));
  }
  console.log(`PASS Azure accepted one ${packSize}-byte chunked repository pack; all 2880 remote blob IDs and three binary read-backs match. Commit ${result.commit.slice(0,8)}.`);
 }finally{if(path.dirname(root).toLowerCase()===(await fs.realpath(os.tmpdir())).toLowerCase()&&path.basename(root).startsWith('dex-many-pack-'))await fs.rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:200});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
