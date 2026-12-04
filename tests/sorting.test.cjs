const test=require('node:test');const assert=require('node:assert/strict');const {AzureClient}=require('../electron/core.cjs');
const json=value=>new Response(JSON.stringify({value}),{headers:{'Content-Type':'application/json'}});
test('projects are sorted across all API pages, rather than page by page',async()=>{
  const client=new AzureClient('example','synthetic',false,async url=>url.searchParams.get('$skip')==='0'?json(Array.from({length:100},(_,i)=>({id:String(i),name:'Zulu '+(100-i)}))):json([{id:'alpha',name:'alpha'}]));
  const projects=await client.projects();assert.equal(projects.length,101);assert.equal(projects[0].name,'alpha');assert.equal(projects[1].name,'Zulu 1');assert.equal(projects[100].name,'Zulu 100');
});
test('destination selectors use case-insensitive natural alphabetical order',async()=>{
  const names=['zulu','Item 10','alpha','Item 2'];
  const client=new AzureClient('example','synthetic',false,async url=>json(names.map((name,i)=>({id:String(i),name:url.pathname.endsWith('/refs')?'refs/heads/'+name:name}))));
  for(const rows of [await client.repos('p'),await client.branches('p','r'),await client.feeds('p'),await client.packages('p','f')]) assert.deepEqual(rows.map(r=>r.name),['alpha','Item 2','Item 10','zulu']);
});
test('remote explorer lists folders first and sorts names within each group',async()=>{
  const client=new AzureClient('example','synthetic',false,async()=>json([{path:'/alpha.txt'},{path:'/Zulu',isFolder:true},{path:'/beta',isFolder:true},{path:'/Item 10.txt'},{path:'/Item 2.txt'}]));
  assert.deepEqual((await client.items('p','r','main')).map(i=>i.name),['beta','Zulu','alpha.txt','Item 2.txt','Item 10.txt']);
});
