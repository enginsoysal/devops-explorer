// Explicit opt-in; generated fixtures only in an authorized private sandbox.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {AzureClient,scanSelection}=require('../electron/core.cjs');
const {cliCredential}=require('../electron/auth.cjs');
const {builtInUpload}=require('../electron/upload-engine.cjs');
(async()=>{
 const organization=process.env.DEX_TEST_ORG,project=process.env.DEX_TEST_PROJECT;
 if(!organization||!project?.toLowerCase().includes('sandbox'))throw Error('Set an explicitly authorized DEX_TEST_ORG and sandbox DEX_TEST_PROJECT.');
 const {token}=await cliCredential(organization),client=new AzureClient(organization,token,true);
 const actor=await client.currentIdentity(),repo=(await client.repos(project))[0];
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'dex-identity-test-')));
 try{
  const stamp=Date.now();
  for(const method of ['api','engine']){
   const name=method+'-attribution.txt';await fs.writeFile(path.join(root,name),'Synthetic attribution integration fixture.\n');
   const scan=await scanSelection(root,[name]);scan.files[0].destination=`/identity-${stamp}/${name}`;
   const plan={actor,organization,project,repo:repo.id,branch:repo.defaultBranch,head:await client.head(project,repo.id,repo.defaultBranch),source:root,files:scan.files,bytes:scan.bytes,existing:[],message:'Upload files with DevOps Explorer'};
   const result=method==='api'?await client.push(plan,plan.files,root,undefined,()=>{}):await builtInUpload(plan,{client,token,bearer:true,useLfs:false});
   const commit=await client.request('dev',project,`git/repositories/${encodeURIComponent(repo.id)}/commits/${result.commit}`);
   for(const role of ['author','committer']){assert.equal(commit[role].name,actor.name);assert.equal(commit[role].email.toLowerCase(),actor.email.toLowerCase());}
   const full=await client.request('dev',project,`git/repositories/${encodeURIComponent(repo.id)}/commits/${result.commit}`,{query:{includePushData:true}});
   assert.equal(full.push.pushedBy.id.toLowerCase(),actor.id.toLowerCase());
   console.log(`PASS ${method}: remote author, committer and authenticated pusher match the verified credential owner. Commit ${result.commit.slice(0,8)}.`);
  }
 }finally{await fs.rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:200});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
