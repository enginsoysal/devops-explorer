// Opt-in multi-gigabyte synthetic LFS regression. No customer files are read.
const fs=require('node:fs/promises'),{createReadStream}=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {cliCredential}=require('../electron/auth.cjs'),{AzureClient}=require('../electron/core.cjs'),{uploadLfs,lfsAction}=require('../electron/upload-engine.cjs');
(async()=>{
 const org=process.env.DEX_TEST_ORG,project=process.env.DEX_TEST_PROJECT,size=Number(process.env.DEX_LARGE_LFS_BYTES);
 if(!org||!project?.toLowerCase().includes('sandbox')||!Number.isSafeInteger(size)||size<=0)throw Error('Set authorized sandbox variables and explicit DEX_LARGE_LFS_BYTES.');
 const {token}=await cliCredential(org),client=new AzureClient(org,token,true),repo=(await client.repos(project))[0],authorization='Bearer '+token;
 const remote=`https://dev.azure.com/${org}/${encodeURIComponent(project)}/_git/${repo.id}`;
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'dex-large-lfs-')),file=path.join(root,'synthetic.bin');
 try{
  const handle=await fs.open(file,'wx'),hash=crypto.createHash('sha256');let written=0;
  try{while(written<size){const chunk=crypto.randomBytes(Math.min(4*1024*1024,size-written));await handle.write(chunk);hash.update(chunk);written+=chunk.length;}}finally{await handle.close();}
  const oid=hash.digest('hex');let last=-1,framing;
  console.log('Generated synthetic LFS fixture: '+size+' bytes.');
  await uploadLfs([{sha256:oid,size,file,name:'synthetic.bin'}],{remote,authorization,branch:'refs/heads/main',transport:fetch,progress:p=>{
   if(p.detail?.includes('HTTP framing:')){framing=p.detail;console.log(p.detail);}
   const percent=p.total?Math.floor(p.bytes/p.total*100):0;if(p.message.startsWith('Uploading large file')&&percent>=last+10){last=percent;console.log('Synthetic upload progress: '+percent+'%.');}
  }});
  assert.ok(framing.includes('chunked'));console.log('PASS multi-gigabyte LFS PUT accepted with server-requested chunked framing.');
  const response=await fetch(remote+'/info/lfs/objects/batch',{method:'POST',redirect:'error',headers:{Authorization:authorization,Accept:'application/vnd.git-lfs+json','Content-Type':'application/vnd.git-lfs+json'},body:JSON.stringify({operation:'download',transfers:['basic'],objects:[{oid,size}]})});assert.ok(response.ok);
  const batch=await response.json();let action=lfsAction(batch.objects[0].actions.download,remote,authorization),download=await fetch(action.url,{headers:action.headers,redirect:'manual'});
  for(let hop=0;download.status>=300&&download.status<400&&hop<5;hop++){action=lfsAction({href:new URL(download.headers.get('location'),action.url).href},remote,authorization);download=await fetch(action.url,{headers:action.headers,redirect:'manual'});}assert.ok(download.ok);
  const actual=crypto.createHash('sha256');let bytes=0;for await(const chunk of download.body){actual.update(chunk);bytes+=chunk.length;}assert.equal(bytes,size);assert.equal(actual.digest('hex'),oid);
  console.log('PASS multi-gigabyte LFS fresh download matches exact byte count and original SHA-256.');
 }finally{await fs.rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:200});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
