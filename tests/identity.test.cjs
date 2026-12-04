const test=require('node:test'),assert=require('node:assert/strict');
const {commitIdentity,identityFromConnection,sameIdentity}=require('../electron/identity.cjs');
const {AzureClient}=require('../electron/core.cjs');
const actor={id:'synthetic-id',name:'Example Uploader',email:'uploader@example.invalid'};
test('attribution uses authenticated credential owner, not another authorized identity',async()=>{
 const connection={authenticatedUser:{id:actor.id,providerDisplayName:actor.name,properties:{Account:{$value:actor.email}}},authorizedUser:{id:'other',providerDisplayName:'Wrong user'}};
 assert.deepEqual(identityFromConnection(connection),actor);
 let requested;
 const client=new AzureClient('example','synthetic',false,async url=>{requested=url;return new Response(JSON.stringify(connection),{headers:{'Content-Type':'application/json'}});});
 assert.deepEqual(await client.currentIdentity(),actor);assert.equal(requested.pathname,'/example/_apis/connectionData');assert.equal(requested.searchParams.has('api-version'),false);
 assert.equal(sameIdentity(actor,{...actor,id:'SYNTHETIC-ID',email:actor.email.toUpperCase()}),true);
 assert.equal(sameIdentity(actor,{...actor,id:'other'}),false);
});
test('missing or unsafe commit identity fails without guessing a Windows or Git user',()=>{
 for(const value of [undefined,{}, {...actor,name:'Bad\nName'},{...actor,email:'bad'},{...actor,email:'a@b@c'},{...actor,name:'User <mail>'}])assert.throws(()=>commitIdentity(value),/will not guess/);
 assert.throws(()=>identityFromConnection({authorizedUser:{id:'other'}}),/authenticated/);
 assert.throws(()=>identityFromConnection({authenticatedUser:{isContainer:true}}),/authenticated/);
 assert.deepEqual(identityFromConnection({authenticatedUser:{id:actor.id,providerDisplayName:actor.name,properties:{Mail:actor.email,Account:'different@example.invalid'}}}),actor);
});
