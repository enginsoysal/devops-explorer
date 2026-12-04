// Generated fixtures only. Verifies initialization and ordinary binary pack streaming.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {AzureClient,scanSelection,ZERO}=require('../electron/core.cjs');const {cliCredential}=require('../electron/auth.cjs');const {builtInUpload}=require('../electron/upload-engine.cjs');
(async()=>{
 const organization=process.env.DEX_TEST_ORG,project=process.env.DEX_TEST_PROJECT;if(!organization||!project?.toLowerCase().includes('sandbox'))throw Error('Use an explicitly authorized sandbox.');
 const {token}=await cliCredential(organization),client=new AzureClient(organization,token,true),actor=await client.currentIdentity();
 let repo=(await client.repos(project)).find(r=>r.name==='Protocol-Engine-Sandbox');
 if(!repo)repo=await client.request('dev',project,'git/repositories',{body:{name:'Protocol-Engine-Sandbox'}});
 const branch=repo.defaultBranch?.replace('refs/heads/','')||'main';
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'dex-protocol-test-'))),stamp=Date.now();
 try{
  const name='ordinary-'+stamp+'.bin',file=path.join(root,name),handle=await fs.open(file,'w'),hash=crypto.createHash('sha256');
  for(let i=0;i<41;i++){const chunk=crypto.randomBytes(1024*1024);hash.update(chunk);await handle.write(chunk);}await handle.close();const expected=hash.digest('hex');
  const scan=await scanSelection(root,[name]),head=await client.head(project,repo.id,branch);scan.files[0].destination='/'+name;
  const result=await builtInUpload({actor,organization,project,repo:repo.id,branch,head,source:root,files:scan.files,bytes:scan.bytes,message:'test: built-in protocol binary round-trip'},{client,token,bearer:true,useLfs:false});
  assert.equal(result.lfsFiles,0);
  const url=new URL(`https://dev.azure.com/${organization}/${encodeURIComponent(project)}/_apis/git/repositories/${repo.id}/items`);url.search=new URLSearchParams({path:'/'+name,'api-version':'7.1','versionDescriptor.version':branch,'versionDescriptor.versionType':'branch'}).toString();
  const r=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/octet-stream'},redirect:'error'});assert.ok(r.ok);const actual=crypto.createHash('sha256');let size=0;for await(const chunk of r.body){actual.update(chunk);size+=chunk.length;}assert.equal(size,41*1024*1024);assert.equal(actual.digest('hex'),expected);
  const retry=await builtInUpload({actor,organization,project,repo:repo.id,branch,head:result.commit,source:root,files:scan.files,bytes:scan.bytes,message:'test: no change'},{client,token,bearer:true,useLfs:false});assert.equal(retry.noChanges,true);
  console.log('PASS '+(head===ZERO?'empty-repository initialization':'existing-repository append')+', 41 MiB ordinary Git blob read-back, SHA-256, and no-change detection. Commit '+result.commit.slice(0,8));
 }finally{await fs.rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:200});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
