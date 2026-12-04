// Explicit opt-in; writes generated fixtures only to an authorized private sandbox.
const fs=require('node:fs/promises');const path=require('node:path');const os=require('node:os');const crypto=require('node:crypto');const assert=require('node:assert/strict');
const {AzureClient,runAz,scanSelection}=require('../electron/core.cjs');
const {nativeGitUpload,gitEnvironment,runGit}=require('../electron/git-upload.cjs');
const {cliCredential}=require('../electron/auth.cjs');
(async()=>{
  const organization=process.env.DEX_TEST_ORG,project=process.env.DEX_TEST_PROJECT;
  if(!organization||!project?.toLowerCase().includes('sandbox'))throw Error('Set an explicitly authorized DEX_TEST_ORG and sandbox DEX_TEST_PROJECT.');
  const identity=await cliCredential(organization),credential={accessToken:identity.token};
  const client=new AzureClient(organization,credential.accessToken,true),repo=(await client.repos(project))[0];
  const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'dex-native-test-'))),stamp=Date.now();
  try{
    await fs.mkdir(path.join(root,'ExampleApp'));
    const handle=await fs.open(path.join(root,'ExampleApp','large.bin'),'w');const hash=crypto.createHash('sha256');
    for(let i=0;i<51;i++){const chunk=crypto.randomBytes(1024*1024);hash.update(chunk);await handle.write(chunk);}await handle.close();const expected=hash.digest('hex');
    for(let start=0;start<1001;start+=32)await Promise.all(Array.from({length:Math.min(32,1001-start)},(_,offset)=>{const i=start+offset;return fs.writeFile(path.join(root,'ExampleApp',`file-${i}.txt`),'Synthetic fixture '+i+'\n');}));
    const scan=await scanSelection(root,['ExampleApp']);scan.files.forEach(f=>f.destination=`/native-${stamp}/${f.relative}`);
    const plan={organization,project,repo:repo.id,branch:repo.defaultBranch,head:await client.head(project,repo.id,repo.defaultBranch),source:root,files:scan.files,bytes:scan.bytes,message:'test: native upload and Git LFS synthetic fixtures'};
    const result=await nativeGitUpload(plan,{token:credential.accessToken,bearer:true});assert.equal(result.lfsFiles,1);
    console.log('PASS native Git: 1002 files and a 51 MiB binary uploaded in one reviewed commit.');
    const verify=path.join(root,'verify');await fs.mkdir(verify);await fs.mkdir(path.join(verify,'empty-hooks'));await fs.writeFile(path.join(verify,'empty-config'),'');
    const remote=`https://dev.azure.com/${organization}/${encodeURIComponent(project)}/_git/${repo.id}`;
    const env=gitEnvironment(process.env,organization,credential.accessToken,true,remote,verify);
    const git=args=>runGit(args,{cwd:verify,env,token:credential.accessToken});
    await git(['init','--template=']);await git(['remote','add','origin',remote]);await git(['fetch','--depth=1','origin','refs/heads/'+plan.branch]);
    const destination=`native-${stamp}/ExampleApp/large.bin`;
    const pointer=(await git(['show','FETCH_HEAD:'+destination])).output;assert.ok(pointer.includes('oid sha256:'+expected));
    console.log('PASS Git LFS: remote pointer contains the original binary SHA-256.');
    await git(['lfs','fetch','origin','FETCH_HEAD']);
    const object=path.join(verify,'.git','lfs','objects',expected.slice(0,2),expected.slice(2,4),expected);
    const downloadedHash=crypto.createHash('sha256');const file=await fs.open(object,'r');for await(const chunk of file.createReadStream())downloadedHash.update(chunk);assert.equal(downloadedHash.digest('hex'),expected);
    console.log('PASS Git LFS: fresh download matches the original 51 MiB binary SHA-256.');
    const after=await client.items(project,repo.id,plan.branch,`/native-${stamp}`,true);assert.equal(after.filter(f=>!f.directory).length,1002);
    await assert.rejects(()=>nativeGitUpload(plan,{token:credential.accessToken,bearer:true}),/branch changed/);
    console.log('PASS native Git: stale reviewed branch head rejected.');
  }finally{await fs.rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>console.log('Temporary test cleanup was deferred because Windows still holds a file handle.'));}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
