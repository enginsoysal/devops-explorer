const test=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');
const {safeGitPath,gitEnvironment}=require('../electron/git-upload.cjs');
test('native upload cannot target Git internals or Windows metadata aliases',()=>{
  assert.equal(safeGitPath('/SOFTWARE/Example/file.bin'),'SOFTWARE/Example/file.bin');
  for(const name of ['/.git/config','/folder/.GIT./config','/GIT~1/config','/file:stream','/../file'])assert.throws(()=>safeGitPath(name));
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
