const test=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');
const {safeGitPath,gitEnvironment}=require('../electron/git-upload.cjs');
const {indexPointers}=require('../electron/git-upload.cjs');
test('native upload cannot target Git internals or Windows metadata aliases',()=>{
  assert.equal(safeGitPath('/SOFTWARE/Example/file.bin'),'SOFTWARE/Example/file.bin');
  for(const name of ['/.git/config','/folder/.GIT./config','/GIT~1/config','/file:stream','/../file'])assert.throws(()=>safeGitPath(name));
});
test('LFS object lookup reads only staged small blobs and handles binary framing safely',async()=>{
  const oid='a'.repeat(64),pointer=Buffer.from('version https://git-lfs.github.com/spec/v1\noid sha256:'+oid+'\nsize 53477376\n');
  const binary=Buffer.from([255,10,0]);const calls=[];
  const pointers=await indexPointers(async(args,options)=>{
    calls.push({args,input:options.input});
    if(args[1]==='--batch-check')return{output:`big blob 999999999\nptr blob ${pointer.length}\nbin blob 3\n`};
    return{data:Buffer.concat([Buffer.from(`ptr blob ${pointer.length}\n`),pointer,Buffer.from('\nbin blob 3\n'),binary,Buffer.from('\n')])};
  },['huge ordinary.bin','large LFS.bin','small.bin']);
  assert.equal(pointers.get('large LFS.bin'),oid);assert.equal(pointers.size,1);assert.equal(calls[1].input,'ptr\nbin\n');
});
test('real Git staged-object lookup preserves filenames with spaces and brackets',async t=>{
  const fs=require('node:fs/promises'),os=require('node:os');const {runGit}=require('../electron/git-upload.cjs');
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'dex-index-test-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true,maxRetries:10,retryDelay:100}).catch(()=>{}));
  await fs.mkdir(path.join(root,'empty-hooks'));await fs.writeFile(path.join(root,'empty-config'),'');
  const env=gitEnvironment(process.env,'example','synthetic',true,'https://dev.azure.com/example/project/_git/repo',root);
  const git=(args,extra={})=>runGit(args,{cwd:root,env,...extra});
  await git(['init','--template=']);await fs.mkdir(path.join(root,'folder'));
  const name='folder/installer [2].bin',oid='b'.repeat(64);
  await fs.writeFile(path.join(root,name),'version https://git-lfs.github.com/spec/v1\noid sha256:'+oid+'\nsize 53477376\n');
  await git(['add','--',name]);assert.equal((await indexPointers(git,[name])).get(name),oid);
});
test('Git credentials stay in host-scoped environment configuration with hooks and inherited tracing disabled',()=>{
  const env=gitEnvironment({PATH:'existing',GIT_TRACE_CURL:'1',GIT_CONFIG_COUNT:'999'},'example','private-token',true,'https://dev.azure.com/example/project/_git/repo',path.resolve('temp'));
  assert.equal(env.GIT_TRACE_CURL,undefined);assert.equal(env.PATH,'existing');assert.equal(env.GIT_CONFIG_NOSYSTEM,'1');assert.equal(env.GIT_TERMINAL_PROMPT,'0');
  const entries=Array.from({length:Number(env.GIT_CONFIG_COUNT)},(_,i)=>[env['GIT_CONFIG_KEY_'+i],env['GIT_CONFIG_VALUE_'+i]]);
  const settings=Object.fromEntries(entries);
  assert.equal(settings['http.https://dev.azure.com/example/.extraheader'],'AUTHORIZATION: bearer private-token');
  assert.equal(settings['http.extraheader'],undefined);assert.equal(settings['http.followRedirects'],'false');assert.equal(settings['credential.helper'],'');assert.equal(settings['protocol.file.allow'],undefined);assert.equal(settings['protocol.allow'],'never');
  assert.ok(settings['core.hooksPath'].endsWith('empty-hooks'));
});
