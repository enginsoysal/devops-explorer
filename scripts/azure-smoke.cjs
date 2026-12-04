// Opt-in integration test. Only use an authorized, dedicated PRIVATE sandbox.
const { cliCredential } = require('../electron/auth.cjs');
const { AzureClient, runAz, scanSelection } = require('../electron/core.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

(async () => {
  const org=process.env.DEX_TEST_ORG, project=process.env.DEX_TEST_PROJECT;
  if (!org || !project || !project.toLowerCase().includes('sandbox')) throw new Error('Set DEX_TEST_ORG and DEX_TEST_PROJECT to an authorized sandbox project.');
  const credentials={accessToken:(await cliCredential(org)).token};
  const client=new AzureClient(org,credentials.accessToken,true);
  const repos=await client.repos(project); if (!repos.length) throw new Error('Sandbox needs an empty Git repository.');
  const repo=repos[0].id, branch=repos[0].defaultBranch;
  const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'dex-live-')));
  const stamp=Date.now();
  try {
    await fs.mkdir(path.join(root,'ExampleApp'));
    await fs.writeFile(path.join(root,'ExampleApp','README.txt'),'Synthetic integration fixture. No customer files.\n');
    await fs.writeFile(path.join(root,'ExampleApp','package.bin'),Buffer.from([0,255,17,128]));
    const {files,bytes}=await scanSelection(root,['ExampleApp']);
    files.forEach(f=>f.destination=`/smoke-${stamp}/${f.relative}`);
    const head=await client.head(project,repo,branch);
    const plan={actor:await client.currentIdentity(),project,repo,branch,head,existing:[],bytes,message:'test: synthetic DevOps Explorer upload'};
    const result=await client.push(plan,files,root,undefined,()=>{});
    assert.ok(result.commit);
    const listed=await client.items(project,repo,branch,`/smoke-${stamp}`,true);
    assert.equal(listed.filter(f=>!f.directory).length,2);
    // Read content back using the official endpoint and verify exact binary bytes.
    const url=new URL(`https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(project)}/_apis/git/repositories/${repo}/items`);
    const binary=files.find(f=>f.relative.endsWith('/package.bin'));
    url.search=new URLSearchParams({path:binary.destination,'api-version':'7.1','versionDescriptor.version':branch,'versionDescriptor.versionType':'branch'}).toString();
    const response=await fetch(url,{headers:{Authorization:`Bearer ${credentials.accessToken}`,Accept:'application/octet-stream'},redirect:'error'});
    assert.ok(response.ok); assert.deepEqual(Buffer.from(await response.arrayBuffer()),await fs.readFile(binary.full));
    console.log('PASS Azure Repos: initial/add upload, nested folder listing, byte-for-byte binary read-back. Commit '+result.commit.slice(0,8));
    await assert.rejects(()=>client.push(plan,files,root,undefined,()=>{}));
    console.log('PASS Azure Repos: stale branch head rejected.');
    const overwrite={...plan,head:await client.head(project,repo,branch),existing:files.map(f=>f.destination),message:'test: synthetic replacement verification'};
    await client.push(overwrite,files,root,undefined,()=>{});
    console.log('PASS Azure Repos: existing files updated in one commit.');
    const feeds=await client.feeds(project);
    let feed=feeds.find(f=>f.name==='devops-explorer-test');
    if (!feed) {
      const created=await client.request('feeds',project,'packaging/feeds',{body:{name:'devops-explorer-test',description:'Synthetic integration fixtures for DevOps Explorer.',upstreamSources:[]}});
      feed={id:created.id,name:created.name,project};
    }
    const version=`0.1.${Math.floor(stamp / 1000)}`;
    await runAz(['artifacts','universal','publish','--organization',`https://dev.azure.com/${org}`,'--project',project,'--scope','project','--feed',feed.id,'--name','devops-explorer-smoke','--version',version,'--path',root,'--description','Synthetic integration fixture only','--output','json']);
    const packages=await client.packages(project,feed.id);
    assert.ok(packages.some(p=>p.name==='devops-explorer-smoke'));
    const download=path.join(root,'downloaded');
    await runAz(['artifacts','universal','download','--organization',`https://dev.azure.com/${org}`,'--project',project,'--scope','project','--feed',feed.id,'--name','devops-explorer-smoke','--version',version,'--path',download,'--output','json']);
    assert.deepEqual(await fs.readFile(path.join(download,'ExampleApp','package.bin')),Buffer.from([0,255,17,128]));
    console.log('PASS Azure Artifacts: feed listing, Universal Package publish, listing, download and exact binary verification. Version '+version);
  } finally { await fs.rm(root,{recursive:true,force:true}); }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
