const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {objectId,objectHeader,treeBody,packet,packets,packetStream,writePack}=require('../electron/git-pack.cjs');
const {parseAttributes,filterFor,literalAttributePath}=require('../electron/git-attributes.cjs');
const {lfsAction,safeGitPath}=require('../electron/upload-engine.cjs');
test('Git packet framing rejects incomplete/malformed packets and preserves bytes',()=>{
 assert.deepEqual(packets(Buffer.concat([packet('abc\0\n'),Buffer.from('0000')])),[Buffer.from('abc\0\n'),null]);
 for(const body of ['zzzz','0003','0008ab','000'])assert.throws(()=>packets(Buffer.from(body)));
});
test('Git objects use canonical hashes, mode-aware tree order and large size headers',()=>{
 assert.equal(objectId('blob',Buffer.from('test content\n')),'d670460b4b4aece5915caf5c68d12f560a9fe3e4');
 const id='a'.repeat(40),body=treeBody([{name:'folder',mode:'40000',oid:id},{name:'folder.txt',mode:'100755',oid:id}]);assert.ok(body.indexOf(Buffer.from('folder.txt'))<body.indexOf(Buffer.from('folder\0')));
 const header=objectHeader('blob',8*1024**3+123);let size=BigInt(header[0]&15),shift=4n;for(let i=1;i<header.length;i++){size|=BigInt(header[i]&127)<<shift;shift+=7n;}assert.equal(size,BigInt(8*1024**3+123));
});
test('streamed packs preserve binary contents and validate checksum/object framing',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'dex-pack-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const payload=crypto.randomBytes(1024*1024),file=path.join(root,'payload');await fs.writeFile(file,payload);
 const objects=new Map([[objectId('blob',payload),{type:'blob',size:payload.length,file}]]),pack=path.join(root,'upload.pack');await writePack(pack,objects);
 const bytes=await fs.readFile(pack);assert.equal(bytes.subarray(0,4).toString(),'PACK');assert.equal(bytes.readUInt32BE(8),1);assert.deepEqual(bytes.subarray(-20),crypto.createHash('sha1').update(bytes.subarray(0,-20)).digest());
 let at=12,byte=bytes[at++];while(byte&128)byte=bytes[at++];assert.deepEqual(zlib.inflateSync(bytes.subarray(at,-20)),payload);
 await assert.rejects(()=>writePack(path.join(root,'bad.pack'),new Map([['0'.repeat(40),{type:'blob',size:payload.length,file}]])),/changed/);
});
test('LFS rules respect nested precedence, globstar, C quoting and literal bracket names',()=>{
 const literal='SOFTWARE/App [2]/file?.bin';const root=parseAttributes('*.bin filter=lfs\n'+literalAttributePath(literal)+' filter=lfs\n');
 assert.equal(filterFor('deep/a.bin',root),'lfs');assert.equal(filterFor(literal,root),'lfs');
 const nested=[...root,...parseAttributes('*.bin -filter\n', 'deep')];assert.equal(filterFor('deep/a.bin',nested),undefined);
 assert.equal(filterFor('a/b/c.dll',parseAttributes('a/**/c.dll filter=lfs')),'lfs');assert.equal(filterFor('a/c.dll',parseAttributes('a/**/c.dll filter=lfs')),'lfs');
 assert.equal(filterFor('nested/root.bin',parseAttributes('/root.bin filter=lfs')),undefined);
 assert.equal(filterFor('café.bin',parseAttributes('"caf\\303\\251.bin" filter=lfs')),'lfs');
 assert.throws(()=>parseAttributes('[attr]custom filter=custom\n*.bin custom'),/macro/);
});
test('LFS actions refuse hostile hosts, insecure transport and cross-host credential forwarding',()=>{
 const remote='https://dev.azure.com/example/project/_git/repo',authorization='Bearer synthetic';
 const decorated=lfsAction({href:'https://example@dev.azure.com/Example/project/_git/repo/info/lfs/upload',header:{'Transfer-Encoding':'chunked'}},remote,authorization);assert.equal(decorated.url.username,'');assert.equal(decorated.headers['Transfer-Encoding'],undefined);assert.equal(decorated.chunked,true);
 const allowed=lfsAction({href:remote+'/info/lfs/upload'},remote,authorization);assert.equal(allowed.headers.Authorization,authorization);
 const storage=lfsAction({href:'https://test.blob.core.windows.net/container/file?sig=private'},remote,authorization);assert.equal(storage.headers.Authorization,undefined);
 for(const href of ['http://dev.azure.com/example/x','https://evil.invalid/file','https://dev.azure.com/other/file','https://user:pass@dev.azure.com/example/file'])assert.throws(()=>lfsAction({href},remote,authorization));
 assert.throws(()=>lfsAction({href:'https://test.blob.core.windows.net/x',header:{Authorization:authorization}},remote,authorization));
 for(const name of ['/.git/config','/a/.GIT./config','/GIT~1/config','/file:stream','/../file'])assert.throws(()=>safeGitPath(name));
});

test('built-in engine preserves untouched tree modes and sends a validated descendant without subprocesses',async t=>{
 const {builtInUpload}=require('../electron/upload-engine.cjs');
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'dex-engine-test-')));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const payload=Buffer.from([0,255,1,128]),file=path.join(root,'git.exe');await fs.writeFile(file,payload);const stat=await fs.stat(file);
 const prior='b'.repeat(40),existing=[{name:'keep.sh',mode:'100755',oid:'c'.repeat(40)},{name:'link',mode:'120000',oid:'d'.repeat(40)},{name:'module',mode:'160000',oid:'e'.repeat(40)}],rootOid=objectId('tree',treeBody(existing));let head=prior,received;
 const client={head:async()=>head,request:async(_host,_project,route)=>{
  if(route.endsWith('/commits/'+prior))return {treeId:rootOid};
  if(route.endsWith('/trees/'+rootOid))return {treeEntries:existing.map(e=>({relativePath:e.name,mode:e.mode,objectId:e.oid}))};
  throw Error('Unexpected API route');
 }};
 const transport=async(url,options)=>{
  assert.equal(new URL(url).hostname,'dev.azure.com');assert.equal(options.redirect,'error');
  if(String(url).includes('info/refs'))return new Response(Buffer.concat([packet('# service=git-receive-pack\n'),Buffer.from('0000'),packet(prior+' refs/heads/main\0report-status\n'),Buffer.from('0000')]));
  const chunks=[];for await(const chunk of options.body)chunks.push(chunk);received=Buffer.concat(chunks);
  const size=parseInt(received.subarray(0,4).toString(),16);head=received.subarray(4,size).toString().split(' ')[1];
  return new Response(Buffer.concat([packet('unpack ok\n'),packet('ok refs/heads/main\n'),Buffer.from('0000')]));
 };
 const actor={id:'synthetic',name:'Example Uploader',email:'uploader@example.invalid'};
 const plan={actor,organization:'example',project:'sandbox',repo:'repo',branch:'main',head:prior,source:root,files:[{full:file,destination:'/git.exe',relative:'git.exe',size:4,mtimeMs:stat.mtimeMs}],bytes:4,message:'Synthetic upload'};
 const result=await builtInUpload(plan,{client,token:'synthetic',bearer:true,transport});assert.equal(result.commit,head);
 let offset=parseInt(received.subarray(0,4).toString(),16)+4;const pack=received.subarray(offset);assert.equal(pack.subarray(0,4).toString(),'PACK');
 const decoded=[];offset=12;
 for(let i=0;i<pack.readUInt32BE(8);i++){
  let value=pack[offset++],type=(value>>4)&7;while(value&128)value=pack[offset++];
  const inflated=zlib.inflateSync(pack.subarray(offset,-20),{info:true});offset+=inflated.engine.bytesWritten;decoded.push({type,body:inflated.buffer});
 }
 const tree=decoded.find(o=>o.type===2).body;assert.deepEqual(tree,treeBody([...existing,{name:'git.exe',mode:'100644',oid:objectId('blob',payload)}]));
 const commit=decoded.find(o=>o.type===1).body.toString();assert.ok(commit.includes('parent '+prior+'\n'));assert.ok(commit.includes('author Example Uploader <uploader@example.invalid>'));assert.ok(commit.includes('committer Example Uploader <uploader@example.invalid>'));
 assert.equal(objectId('commit',Buffer.from(commit)),head);assert.deepEqual(decoded.find(o=>o.type===3).body,payload);
 await assert.rejects(()=>builtInUpload(plan,{client,token:'synthetic',bearer:true,transport}),/branch changed/);
});

test('Git server packets stream across arbitrary byte boundaries',async()=>{
 const input=Buffer.concat([packet('é packet\n'),Buffer.from('0000')]),output=[];
 for await(const part of packetStream((async function*(){for(const byte of input)yield Buffer.from([byte]);})()))output.push(part);
 assert.deepEqual(output,[Buffer.from('é packet\n'),null]);
 await assert.rejects(async()=>{for await(const _ of packetStream((async function*(){yield Buffer.from('0008ab');})())){}},/Incomplete/);
});

test('LFS honors server-selected HTTP framing on the wire and reports 413 with upload context',async t=>{
 const http=require('node:http'),{uploadLfs}=require('../electron/upload-engine.cjs');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'dex-lfs-framing-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const payload=crypto.randomBytes(1024*1024),file=path.join(root,'payload.bin');await fs.writeFile(file,payload);const sha256=crypto.createHash('sha256').update(payload).digest('hex');
 const received=[];let rejected=false;
 const server=http.createServer(async(req,res)=>{const chunks=[];for await(const chunk of req)chunks.push(chunk);received.push({headers:req.headers,body:Buffer.concat(chunks)});res.writeHead(rejected?413:200);res.end();});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const remote='https://dev.azure.com/example/project/_git/repo';let chunked=true;
 const transport=async(url,options)=>{
  if(String(url).endsWith('/batch'))return new Response(JSON.stringify({objects:[{oid:sha256,size:payload.length,actions:{upload:{href:remote+'/info/lfs/upload',header:chunked?{'Transfer-Encoding':'chunked'}:{}}}}]}));
  return fetch('http://127.0.0.1:'+server.address().port+'/upload',options);
 };
 const options={remote,authorization:'Bearer synthetic',transport,progress:()=>{},branch:'refs/heads/main'};
 const objects=[{sha256,size:payload.length,file,name:'payload.bin'}];
 await uploadLfs(objects,options);assert.equal(received[0].headers['transfer-encoding'],'chunked');assert.equal(received[0].headers['content-length'],undefined);assert.deepEqual(received[0].body,payload);
 chunked=false;await uploadLfs(objects,options);assert.equal(received[1].headers['content-length'],String(payload.length));assert.equal(received[1].headers['transfer-encoding'],undefined);assert.deepEqual(received[1].body,payload);
 rejected=true;await assert.rejects(()=>uploadLfs(objects,options),/LFS object upload \(payload.bin\) returned HTTP 413/);assert.equal(received.length,3,'No automatic retry after rejection.');
});

test('large repository packs use chunked wire framing, preserve one commit and never auto-retry 413',async t=>{
 const http=require('node:http'),{builtInUpload}=require('../electron/upload-engine.cjs');
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'dex-pack-http-')));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const file=path.join(root,'payload.bin');await fs.writeFile(file,crypto.randomBytes(2*1024*1024));const stat=await fs.stat(file);let head='0'.repeat(40),reject=false,calls=0;
 const server=http.createServer(async(req,res)=>{
  calls++;assert.equal(req.headers['content-length'],undefined);assert.equal(req.headers['transfer-encoding'],'chunked');
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const data=Buffer.concat(chunks);assert.equal(data.subarray(parseInt(data.subarray(0,4).toString(),16)+4,parseInt(data.subarray(0,4).toString(),16)+8).toString(),'PACK');
  if(reject){res.writeHead(413,{'x-vss-e2eid':'11111111-2222-3333-4444-555555555555',Authorization:'private-header'});res.end('private response body');return;}
  head=data.subarray(4,parseInt(data.subarray(0,4).toString(),16)).toString().split(' ')[1];res.end(Buffer.concat([packet('unpack ok\n'),packet('ok refs/heads/main\n'),Buffer.from('0000')]));
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r);}));
 const client={head:async()=>head,request:async()=>{throw Error('An empty repo needs no tree download');}};
 const transport=async(url,options)=>String(url).includes('info/refs')?new Response(Buffer.concat([packet('# service=git-receive-pack\n'),Buffer.from('0000'),packet('0'.repeat(40)+' capabilities^{}\0report-status\n'),Buffer.from('0000')])):fetch('http://127.0.0.1:'+server.address().port+'/git-receive-pack',options);
 const plan={actor:{id:'demo',name:'Demo',email:'demo@example.invalid'},organization:'example',project:'sandbox',repo:'repo',branch:'main',head:'0'.repeat(40),source:root,files:[{full:file,destination:'/payload.bin',relative:'payload.bin',size:stat.size,mtimeMs:stat.mtimeMs}],bytes:stat.size,message:'Synthetic pack framing test'};
 const result=await builtInUpload(plan,{client,token:'synthetic',bearer:true,transport});assert.equal(result.commit,head);assert.equal(calls,1);
 head='0'.repeat(40);reject=true;await assert.rejects(()=>builtInUpload(plan,{client,token:'synthetic',bearer:true,transport}),error=>{assert.match(error.message,/Repository pack upload .*chunked.*HTTP 413/);assert.ok(error.message.includes('x-vss-e2eid=11111111-2222-3333-4444-555555555555'));assert.ok(!error.message.includes('private-header'));assert.ok(!error.message.includes('private response body'));return true;});assert.equal(calls,2);assert.equal(head,'0'.repeat(40));
});
