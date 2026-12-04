const test=require('node:test'),assert=require('node:assert/strict');
const {compareVersions,parseVersion,checkForUpdates,RELEASES_URL}=require('../electron/updates.cjs');
test('update comparison uses semantic numbers and prerelease precedence',()=>{
 assert.equal(compareVersions('1.10.0','1.9.9'),1);assert.equal(compareVersions('v0.3.0','0.3.0'),0);assert.equal(compareVersions('1.0.0-beta.10','1.0.0-beta.2'),1);assert.equal(compareVersions('1.0.0','1.0.0-rc.1'),1);assert.equal(compareVersions('1.0.0-alpha','1.0.0-beta'),-1);
 for(const version of ['01.0.0','vfoo','1.0.0-a..b','1.0.0-01','1.0.0+build..x'])assert.throws(()=>parseVersion(version));
});
test('manual update check uses only public GitHub and a trusted release link',async()=>{
 let count=0;
 const result=await checkForUpdates('0.3.0',async(url,options)=>{
 count++;assert.equal(url,'https://api.github.com/repos/enginsoysal/devops-explorer/releases/latest');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,undefined);
 return new Response(JSON.stringify({tag_name:'v1.0.0',html_url:'https://untrusted.invalid',draft:false,prerelease:false}));});
 assert.equal(count,1);assert.equal(result.available,true);assert.equal(result.url,'https://github.com/enginsoysal/devops-explorer/releases/tag/v1.0.0');
 const noDowngrade=await checkForUpdates('0.3.0',async()=>new Response(JSON.stringify({tag_name:'v0.2.1'})));assert.equal(noDowngrade.available,false);
});
test('update check explains network, throttling, missing and unsuitable releases',async()=>{
 await assert.rejects(()=>checkForUpdates('0.3.0',async()=>{throw Error('private response');}),/Could not reach GitHub/);
 for(const status of [403,429])await assert.rejects(()=>checkForUpdates('0.3.0',async()=>new Response('',{status})),/Try again later/);
 assert.equal((await checkForUpdates('0.3.0',async()=>new Response('',{status:404}))).url,RELEASES_URL);
 for(const release of [{tag_name:'invalid'},{tag_name:'v0.4.0',draft:true},{tag_name:'v0.4.0',prerelease:true}])await assert.rejects(()=>checkForUpdates('0.3.0',async()=>new Response(JSON.stringify(release))));
});
