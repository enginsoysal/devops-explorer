// Explicit opt-in; writes generated fixtures only to an authorized private sandbox.
const fs=require('node:fs/promises');const path=require('node:path');const os=require('node:os');const crypto=require('node:crypto');const assert=require('node:assert/strict');
const {AzureClient,runAz,scanSelection}=require('../electron/core.cjs');
const {builtInUpload}=require('../electron/upload-engine.cjs');
const {cliCredential}=require('../electron/auth.cjs');
(async()=>{
  const organization=process.env.DEX_TEST_ORG,project=process.env.DEX_TEST_PROJECT;
  if(!organization||!project?.toLowerCase().includes('sandbox'))throw Error('Set an explicitly authorized DEX_TEST_ORG and sandbox DEX_TEST_PROJECT.');
  const identity=await cliCredential(organization),credential={accessToken:identity.token};
  const client=new AzureClient(organization,credential.accessToken,true),repo=(await client.repos(project))[0];
  const originalPath=process.env.PATH;process.env.PATH='';
  const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'dex-native-test-'))),stamp=Date.now();
  try{
    console.log('Preparing synthetic large-upload fixture in the authorized private sandbox.');
    await fs.mkdir(path.join(root,'ExampleApp'));
    const handle=await fs.open(path.join(root,'ExampleApp','large.bin'),'w');const hash=crypto.createHash('sha256');
    for(let i=0;i<51;i++){const chunk=crypto.randomBytes(1024*1024);hash.update(chunk);await handle.write(chunk);}await handle.close();const expected=hash.digest('hex');
    for(let start=0;start<1001;start+=32)await Promise.all(Array.from({length:Math.min(32,1001-start)},(_,offset)=>{const i=start+offset;return fs.writeFile(path.join(root,'ExampleApp',`file-${i}.txt`),'Synthetic fixture '+i+'\n');}));
    const scan=await scanSelection(root,['ExampleApp']);scan.files.forEach(f=>f.destination=`/native-${stamp}/${f.relative}`);
    const plan={actor:await client.currentIdentity(),organization,project,repo:repo.id,branch:repo.defaultBranch,head:await client.head(project,repo.id,repo.defaultBranch),source:root,files:scan.files,bytes:scan.bytes,message:'test: native upload and Git LFS synthetic fixtures'};
    console.log('Fixture ready: '+scan.files.length+' files. Starting built-in engine transfer.');
    let phase='';
    const result=await builtInUpload(plan,{client,token:credential.accessToken,bearer:true,progress:p=>{if(p.phase!==phase){phase=p.phase;console.log('Built-in transfer phase: '+phase);}}});assert.equal(result.lfsFiles,1);
    console.log('PASS built-in engine: 1002 files and a 51 MiB binary uploaded in one reviewed commit.');
    const destination=`native-${stamp}/ExampleApp/large.bin`;
    const itemUrl=new URL(`https://dev.azure.com/${encodeURIComponent(organization)}/${encodeURIComponent(project)}/_apis/git/repositories/${repo.id}/items`);
    itemUrl.search=new URLSearchParams({path:'/'+destination,'api-version':'7.1','versionDescriptor.version':plan.branch,'versionDescriptor.versionType':'branch',download:'true',resolveLfs:'false'}).toString();
    async function readItem(){
      let response=await fetch(itemUrl,{headers:{Authorization:'Bearer '+credential.accessToken,Accept:'application/octet-stream'},redirect:'manual'});
      for(let hop=0;response.status>=300&&response.status<400&&hop<5;hop++){
        const redirect=new URL(response.headers.get('location'),itemUrl);if(redirect.protocol!=='https:')throw Error('Non-HTTPS download redirect.');
        response=await fetch(redirect,{redirect:'manual'});
      }
      if(!response.ok)throw Error('Azure download returned HTTP '+response.status);return response;
    }
    const pointer=await (await readItem()).text();assert.ok(pointer.includes('oid sha256:'+expected));
    console.log('PASS Git LFS: remote pointer contains the original binary SHA-256.');
    itemUrl.searchParams.set('resolveLfs','true');
    const downloadedHash=crypto.createHash('sha256');let downloaded=0;
    for await(const chunk of (await readItem()).body){downloadedHash.update(chunk);downloaded+=chunk.length;}
    assert.equal(downloaded,51*1024*1024);assert.equal(downloadedHash.digest('hex'),expected);
    console.log('PASS Git LFS: fresh download matches the original 51 MiB binary SHA-256.');
    const after=await client.items(project,repo.id,plan.branch,`/native-${stamp}`,true);assert.equal(after.filter(f=>!f.directory).length,1002);
    await assert.rejects(()=>builtInUpload(plan,{client,token:credential.accessToken,bearer:true}),/branch changed/);
    console.log('PASS built-in engine: stale reviewed branch head rejected.');
  }finally{process.env.PATH=originalPath;await fs.rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>console.log('Temporary test cleanup was deferred because Windows still holds a file handle.'));}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
