const test=require('node:test');const assert=require('node:assert/strict');
const {discoverTenant,cliCredential}=require('../electron/auth.cjs');
const tenant='12345678-1234-1234-1234-123456789abc';
const challenge=async()=>new Response(null,{status:302,headers:{'x-vss-resourcetenant':tenant}});
test('discovers organization tenant without sending credentials or following redirects',async()=>{
  const value=await discoverTenant('example-org',async(url,options)=>{assert.equal(options.redirect,'manual');assert.equal(options.headers,undefined);assert.ok(url.startsWith('https://dev.azure.com/example-org/'));return challenge();});assert.equal(value,tenant);
});
test('cached sign-in requests the organization tenant rather than the default tenant',async()=>{
  const calls=[];const result=await cliCredential('example-org',{transport:challenge,az:async args=>{calls.push(args);return JSON.stringify({accessToken:'synthetic-token'});}});
  assert.equal(result.tenant,tenant);assert.equal(calls.length,1);assert.equal(calls[0][calls[0].indexOf('--tenant')+1],tenant);
});
test('account switching explicitly signs into the target tenant without requiring a subscription',async()=>{
  const calls=[];await cliCredential('example-org',{interactive:true,transport:challenge,az:async args=>{calls.push(args);return args[0]==='login'?'':JSON.stringify({accessToken:'synthetic-token'});}});
  assert.equal(calls[0][0],'login');assert.ok(calls[0].includes('--allow-no-subscriptions'));assert.equal(calls[1][calls[1].indexOf('--tenant')+1],tenant);
});
test('missing cached identity explains account switching and does not expose CLI output',async()=>{
  await assert.rejects(()=>cliCredential('example-org',{transport:challenge,az:async()=>{throw Error('private account details');}}),e=>e.message.includes('switch Microsoft account')&&!e.message.includes('private account'));
});
test('tenant override is validated before starting a process',async()=>{
  await assert.rejects(()=>cliCredential('example-org',{tenant:'tenant; command'}),/valid tenant/);
});
test('a different default account falls back only to cached profiles in the organization tenant',async()=>{
  const calls=[];
  const identity=await cliCredential('example-org',{transport:challenge,az:async args=>{
    calls.push(args);
    if(args[1]==='list')return JSON.stringify([{tenantId:'different-tenant',id:'unrelated'},{tenantId:tenant,id:'matching-profile'}]);
    if(args.includes('--subscription'))return JSON.stringify({accessToken:'synthetic-matching-token'});
    throw Error('Wrong active account');
  }});
  assert.equal(identity.token,'synthetic-matching-token');assert.equal(calls[2][calls[2].indexOf('--subscription')+1],'matching-profile');assert.ok(!calls.some(args=>args.includes('unrelated')));
});
