const fs=require('node:fs/promises'),{createReadStream}=require('node:fs');
const path=require('node:path'),os=require('node:os'),{createHash}=require('node:crypto'),{Readable}=require('node:stream');
const {organization,remotePath,inside,ZERO}=require('./core.cjs');
const {commitIdentity}=require('./identity.cjs');
const {objectId,treeBody,packet,packets,packetStream,writePack}=require('./git-pack.cjs');
const {parseAttributes,filterFor,literalAttributePath}=require('./git-attributes.cjs');
const {redactDiagnostics,lineOutput}=require('./diagnostics.cjs');
const LFS_THRESHOLD=50*1024*1024;
function safeGitPath(value){
 const result=remotePath(value).slice(1);
 if(!result||result.split('/').some(part=>/^\.git[. ]*$/i.test(part)||/^git~\d[. ]*$/i.test(part)||part.includes(':')))throw Error('A destination path overlaps Git metadata or is invalid on Windows.');
 return result;
}
function oid(value){if(!/^[a-f0-9]{40}$/.test(value))throw Error('Azure returned an invalid Git object identifier.');return value;}
function authHeader(token,bearer){return bearer?'Bearer '+token:'Basic '+Buffer.from(':'+token).toString('base64');}
async function http(transport,url,options,context='Azure transfer'){
 let response;try{response=await transport(url,{redirect:'error',...options});}
 catch(e){if(options.signal?.aborted)throw Error('Cancelled. Refresh the destination before retrying.');throw Error('The transfer connection failed. Refresh the destination before retrying.');}
 if(!response.ok){
  const ids=['x-vss-e2eid','x-tfs-session','x-ms-request-id','x-azure-ref'].map(name=>{
   const value=response.headers.get(name);return value&&/^[a-zA-Z0-9._:/+=-]{1,200}$/.test(value)?name+'='+value:null;
  }).filter(Boolean);
  await response.body?.cancel().catch(()=>{});
  const detail=ids.length?' Request identifiers: '+ids.join('; ')+'.':'';
  throw Error((response.status===413?`${context} returned HTTP 413: the server or an intermediary rejected the request size. This is not a DevOps Explorer upload limit. Refresh the destination before retrying.`:`${context} returned HTTP ${response.status}. Check access, branch policies, storage and service status; refresh before retrying.`)+detail);
 }
 return response;
}
function lfsAction(action,remote,authorization){
 const url=new URL(action.href),base=new URL(remote);
 const org=organization(decodeURIComponent(base.pathname.split('/')[1]));
 const sameOrg=url.origin===base.origin&&decodeURIComponent(url.pathname.split('/')[1]||'').toLowerCase()===org.toLowerCase();
 const storage=/\.(?:blob\.core\.windows\.net|vsblob\.visualstudio\.com|vsassets\.io)$/.test(url.hostname);
 if(url.protocol!=='https:'||url.password||(url.username&&(!sameOrg||decodeURIComponent(url.username).toLowerCase()!==org.toLowerCase()))||(url.port&&url.port!=='443')||(!sameOrg&&!storage))throw Error('Azure returned an untrusted LFS transfer host: '+url.hostname+'. No credentials were sent.');
 // Azure includes a decorative organization username in some action URLs.
 url.username='';
 const headers={};let chunked=false;
 for(const [key,value] of Object.entries(action.header||{})){
  if(/^transfer-encoding$/i.test(key)){
   if(!/^chunked$/i.test(String(value).trim()))throw Error('Azure requested an unsupported LFS transfer encoding.');
   chunked=true;continue;
  }
  if(/^content-length$/i.test(key))continue;
  if(/^(host|cookie|proxy-authorization|connection)$/i.test(key)||/[\r\n]/.test(String(value)))throw Error('Azure returned an unsafe LFS action header.');
  if(!sameOrg&&[authorization,authorization.split(' ')[1],authorization.startsWith('Basic ')?Buffer.from(authorization.slice(6),'base64').toString().slice(1):''].filter(Boolean).some(secret=>String(value).includes(secret)))throw Error('Azure credentials cannot be forwarded to another host.');
  headers[key]=String(value);
 }
 if(sameOrg&&!Object.keys(headers).some(key=>key.toLowerCase()==='authorization'))headers.Authorization=authorization;
 return {url,headers,chunked};
}
async function uploadLfs(objects,{remote,authorization,transport,signal,progress,branch}){
 const unique=[...new Map(objects.map(o=>[o.sha256,o])).values()];
 // Batches are transport scheduling, not a selection or upload quota.
 for(let start=0;start<unique.length;start+=100){
  const selected=unique.slice(start,start+100);
  const response=await http(transport,remote+'/info/lfs/objects/batch',{method:'POST',signal,headers:{Authorization:authorization,Accept:'application/vnd.git-lfs+json','Content-Type':'application/vnd.git-lfs+json'},body:JSON.stringify({operation:'upload',transfers:['basic'],ref:{name:branch},objects:selected.map(o=>({oid:o.sha256,size:o.size}))})});
  const batch=await response.json();if(batch.transfer&&batch.transfer!=='basic')throw Error('Azure requested an unsupported LFS transfer protocol.');
  if(!Array.isArray(batch.objects)||batch.objects.length!==selected.length)throw Error('Azure returned an incomplete LFS batch.');
  const wanted=new Map(selected.map(o=>[o.sha256,o]));
  for(const item of batch.objects){
   signal?.throwIfAborted();const source=wanted.get(item.oid);if(!source||item.size!==source.size)throw Error('Azure returned an unexpected LFS object.');wanted.delete(item.oid);
   if(item.error)throw Error('Azure rejected an LFS object: '+String(item.error.code||'unknown')+'. Check repository storage and permissions.');
   if(!item.actions?.upload){progress({phase:'preparing',bytes:0,total:0,message:'Large file already available in Azure storage.',detail:'LFS object already present: '+item.oid});continue;}
   const action=lfsAction(item.actions.upload,remote,authorization);let done=0,last=0;const checksum=createHash('sha256');
   progress({phase:'uploading',bytes:0,total:source.size,message:'Starting large file upload…',detail:`LFS ${source.name}: ${source.size} bytes; HTTP framing: ${action.chunked?'chunked (requested by server)':'Content-Length'}.`});
   const body=Readable.from((async function*(){for await(const chunk of createReadStream(source.file)){
    signal?.throwIfAborted();checksum.update(chunk);done+=chunk.length;
    if(Date.now()-last>700||done===source.size){last=Date.now();progress({phase:'uploading',bytes:done,total:source.size,message:'Uploading large file '+source.name+'…',detail:`LFS ${source.name}: ${done} / ${source.size} bytes sent.`});}yield chunk;
   }})());
   // A streamed body without Content-Length makes the HTTP client generate chunked framing.
   const headers={...action.headers,'Content-Type':'application/octet-stream',...(!action.chunked?{'Content-Length':String(source.size)}:{})};
   try{const result=await http(transport,action.url,{method:'PUT',signal,headers,body,duplex:'half'},'LFS object upload ('+source.name+')');await result.arrayBuffer();}finally{body.destroy();}
   if(done!==source.size||checksum.digest('hex')!==source.sha256)throw Error('Staged LFS content changed. No commit was sent.');
   if(item.actions.verify){
    const verify=lfsAction(item.actions.verify,remote,authorization);
    const result=await http(transport,verify.url,{method:'POST',signal,headers:{...verify.headers,Accept:'application/vnd.git-lfs+json','Content-Type':'application/vnd.git-lfs+json'},body:JSON.stringify({oid:item.oid,size:source.size})});await result.arrayBuffer();
   }
   progress({phase:'preparing',bytes:source.size,total:source.size,message:'Large file accepted by Azure storage.',detail:'LFS upload accepted: '+source.name});
  }
 }
}
async function builtInUpload(plan,{client,token,bearer,signal,progress=()=>{},useLfs=true,transport=fetch}){
 const actor=commitIdentity(plan.actor),org=organization(plan.organization);
 const remote=`https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(plan.project)}/_git/${encodeURIComponent(plan.repo)}`;
 const authorization=authHeader(token,bearer),repoRoute='git/repositories/'+encodeURIComponent(plan.repo);
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'devops-explorer-engine-'));
 const objects=new Map(),staged=new Map(),trees=new Map();let sequence=0,outgoing;
 const addBuffer=(type,buffer)=>{const id=objectId(type,buffer);objects.set(id,{type,size:buffer.length,buffer});return id;};
 async function tree(id){
  if(!id)return [];
  if(!trees.has(id))trees.set(id,(async()=>{
   const data=await client.request('dev',plan.project,repoRoute+'/trees/'+oid(id),{signal});
   if(data.truncated)throw Error('Azure returned an incomplete tree. No commit was sent.');
   return data.treeEntries.map(e=>({name:e.relativePath,mode:String(e.mode).replace(/^0+/,''),oid:oid(e.objectId)}));
  })());return trees.get(id);
 }
 let rootId;
 async function lookup(name){
  let entries=await tree(rootId),entry;
  const parts=name.split('/');for(let i=0;i<parts.length;i++){
   entry=entries.find(e=>e.name===parts[i]);if(!entry)return null;
   if(i<parts.length-1){if(entry.mode!=='40000')return null;entries=await tree(entry.oid);}
  }return entry;
 }
 async function attributeText(name){
  if(staged.has(name))return fs.readFile(staged.get(name).file,'utf8');
  const found=await lookup(name);if(!found)return '';
  if(!['100644','100755'].includes(found.mode))throw Error('Repository attributes must be regular files.');
  const url=`https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(plan.project)}/_apis/${repoRoute}/blobs/${found.oid}?api-version=7.1`;
  const response=await http(transport,url,{signal,headers:{Authorization:authorization,Accept:'application/octet-stream'}});
  const body=Buffer.from(await response.arrayBuffer());if(objectId('blob',body)!==found.oid)throw Error('Azure returned inconsistent repository attribute content.');return body.toString('utf8');
 }
 try{
  if(await client.head(plan.project,plan.repo,plan.branch,signal)!==plan.head)throw Error('The branch changed since review. Refresh and prepare again.');
  if(plan.head!==ZERO){const commit=await client.request('dev',plan.project,repoRoute+'/commits/'+oid(plan.head),{signal});rootId=oid(commit.treeId);}
  let done=0;
  for(const file of plan.files){
   signal?.throwIfAborted();const name=safeGitPath(file.destination),real=await fs.realpath(file.full),before=await fs.lstat(file.full);
   if(!inside(plan.source,real)||!before.isFile()||before.isSymbolicLink()||before.size!==file.size||before.mtimeMs!==file.mtimeMs)throw Error('A selected file changed. Review the upload again.');
   progress({phase:'preparing',bytes:done,total:plan.bytes,message:'Preparing '+file.relative+'…'});
   const snapshot=path.join(temporary,'file-'+sequence++);await fs.copyFile(file.full,snapshot);
   const after=await fs.stat(file.full);if(after.size!==file.size||after.mtimeMs!==file.mtimeMs)throw Error('A source file changed while staging. Review again.');
   const sha1=createHash('sha1').update(`blob ${file.size}\0`),sha256=createHash('sha256');let read=0,last=0;
   for await(const chunk of createReadStream(snapshot)){
    signal?.throwIfAborted();sha1.update(chunk);sha256.update(chunk);read+=chunk.length;
    if(Date.now()-last>700){last=Date.now();progress({phase:'preparing',bytes:done+read,total:plan.bytes,message:'Hashing '+file.relative+'…'});}
   }
   if(read!==file.size)throw Error('Staged content changed. Review again.');
   staged.set(name,{name,file:snapshot,size:file.size,oid:sha1.digest('hex'),sha256:sha256.digest('hex')});done+=file.size;
  }
  const attributePaths=new Set(['.gitattributes']);
  for(const name of staged.keys()){const parts=name.split('/');for(let i=1;i<parts.length;i++)attributePaths.add(parts.slice(0,i).join('/')+'/.gitattributes');}
  const texts=new Map();for(const name of [...attributePaths].sort())texts.set(name,await attributeText(name));
  const compileRules=()=>[...texts].sort((a,b)=>a[0].split('/').length-b[0].split('/').length||a[0].localeCompare(b[0])).flatMap(([name,text])=>parseAttributes(text,path.posix.dirname(name)==='.'?'':path.posix.dirname(name)));
  const previousRules=compileRules();
  const large=useLfs?[...staged.values()].filter(f=>f.size>=LFS_THRESHOLD&&path.posix.basename(f.name)!=='.gitattributes'):[];
  const toTrack=large.filter(file=>filterFor(file.name,previousRules)!=='lfs');
  if(toTrack.length){
   let text=texts.get('.gitattributes')||'';if(text&&!text.endsWith('\n'))text+='\n';
   text+=toTrack.map(f=>literalAttributePath(f.name)+' filter=lfs diff=lfs merge=lfs -text\n').join('');texts.set('.gitattributes',text);
   const buffer=Buffer.from(text),snapshot=path.join(temporary,'attributes');await fs.writeFile(snapshot,buffer);
   staged.set('.gitattributes',{name:'.gitattributes',file:snapshot,size:buffer.length,oid:objectId('blob',buffer),sha256:createHash('sha256').update(buffer).digest('hex')});
  }
  const rules=compileRules();
  const lfs=[];const changes={children:new Map()};
  for(const file of staged.values()){
   const filter=filterFor(file.name,rules);
   if(filter&&filter!=='lfs')throw Error('Custom Git clean filter "'+filter+'" is unsupported by the built-in uploader. No commit was sent. Use Artifacts or review .gitattributes.');
   if(large.includes(file)&&filter!=='lfs')throw Error('Nested repository attributes override LFS tracking for '+file.name+'. Review .gitattributes before retrying.');
   let blob=file.oid;
   if(filter==='lfs'){
    if(path.posix.basename(file.name)==='.gitattributes')throw Error('An attributes file cannot itself use LFS. Review .gitattributes.');
    if(file.size<=1024&&/^version https:\/\/git-lfs.github.com\/spec\/v1\r?\noid sha256:[a-f0-9]{64}\r?\nsize \d+\r?\n$/.test(await fs.readFile(file.file,'utf8')))throw Error('Selected file '+file.name+' is an LFS pointer. Upload its actual file contents instead.');
    blob=addBuffer('blob',Buffer.from(`version https://git-lfs.github.com/spec/v1\noid sha256:${file.sha256}\nsize ${file.size}\n`));lfs.push(file);
   }else objects.set(blob,{type:'blob',size:file.size,file:file.file});
   let node=changes;const parts=file.name.split('/');for(let i=0;i<parts.length;i++){
    if(!node.children)throw Error('Selected files contain conflicting paths.');
    if(i===parts.length-1){if(node.children.has(parts[i]))throw Error('Selected paths overlap.');node.children.set(parts[i],{oid:blob});}
    else{if(!node.children.has(parts[i]))node.children.set(parts[i],{children:new Map()});node=node.children.get(parts[i]);}
   }
  }
  async function rewrite(id,node){
   const entries=new Map((await tree(id)).map(e=>[e.name,{...e}]));
   for(const [name,change] of node.children){
    const old=entries.get(name);
    if(change.children){if(old&&old.mode!=='40000')throw Error('A remote file blocks an upload folder.');entries.set(name,{name,mode:'40000',oid:await rewrite(old?.oid,change)});}
    else{if(old?.mode==='40000'||old?.mode==='160000')throw Error('A remote folder or submodule blocks a selected file.');entries.set(name,{name,mode:old?.mode==='100755'?'100755':'100644',oid:change.oid});}
   }
   return addBuffer('tree',treeBody(entries.values()));
  }
  const nextRoot=await rewrite(rootId,changes);
  if(nextRoot===rootId)return {commit:plan.head,noChanges:true};
  const date=Math.floor(Date.now()/1000)+' +0000',identity=actor.name+' <'+actor.email+'> '+date;
  if(/[\0\r]/.test(plan.message))throw Error('The commit message contains an invalid control character.');
  const commit=addBuffer('commit',Buffer.from('tree '+nextRoot+'\n'+(plan.head!==ZERO?'parent '+plan.head+'\n':'')+'author '+identity+'\ncommitter '+identity+'\n\n'+plan.message+'\n'));
  const pack=path.join(temporary,'upload.pack');let lastPack=0;
  progress({phase:'preparing',bytes:0,total:plan.bytes,message:'Building repository objects with the built-in engine…'});
  const packSize=await writePack(pack,objects,{signal,progress:(count,total,size)=>{if(Date.now()-lastPack>700||count===total){lastPack=Date.now();progress({phase:'preparing',bytes:size,total:plan.bytes,message:`Building repository pack: ${count} / ${total} objects…`});}}});
  if(lfs.length)await uploadLfs(lfs,{remote,authorization,transport,signal,progress,branch:'refs/heads/'+plan.branch});
  if(await client.head(plan.project,plan.repo,plan.branch,signal)!==plan.head)throw Error('The branch changed before submission. Refresh and prepare again.');
  const advertisement=await http(transport,remote+'/info/refs?service=git-receive-pack',{signal,headers:{Authorization:authorization,Accept:'application/x-git-receive-pack-advertisement'}});
  const rows=packets(Buffer.from(await advertisement.arrayBuffer())).filter(Boolean);
  if(rows[0]?.toString()!=='# service=git-receive-pack\n')throw Error('Azure did not advertise the Git upload service.');
  const first=rows.find(row=>row.includes(0));if(!first)throw Error('Azure did not advertise upload capabilities.');
  const capabilities=first.subarray(first.indexOf(0)+1).toString().trim().split(' ');
  if(!capabilities.includes('report-status'))throw Error('Azure does not support confirmed Git upload status.');
  const ref='refs/heads/'+plan.branch;
  if(/[\x00-\x20\x7f~^:?*\[\\]/.test(ref)||ref.includes('..')||ref.includes('@{'))throw Error('Invalid branch name.');
  const advertised=rows.find(row=>row.toString().split(/[\0\n]/)[0].endsWith(' '+ref));
  if((advertised?.toString().slice(0,40)||ZERO)!==plan.head)throw Error('The advertised branch changed. Refresh and prepare again.');
  const sideband=capabilities.includes('side-band-64k'),command=Buffer.concat([packet(`${plan.head} ${commit} ${ref}\0report-status${sideband?' side-band-64k':''}\n`),Buffer.from('0000')]);
  // Match Git's small-request buffering convention; this selects framing, never an upload quota.
  const requestSize=command.length+packSize,chunked=requestSize>1024*1024;
  progress({phase:'uploading',bytes:0,total:packSize,message:'Starting repository pack upload…',detail:`Repository pack: ${packSize} bytes; ${objects.size} objects; HTTP framing: ${chunked?'chunked':'Content-Length'}.`});
  let sent=0,last=0;const body=Readable.from((async function*(){yield command;for await(const chunk of createReadStream(pack)){
   signal?.throwIfAborted();sent+=chunk.length;if(Date.now()-last>700||sent===packSize){last=Date.now();progress({phase:'uploading',bytes:sent,total:packSize,message:`Sending repository pack: ${sent} / ${packSize} bytes…`});}yield chunk;
  }})());
  outgoing=body;
  const result=await http(transport,remote+'/git-receive-pack',{method:'POST',signal,headers:{Authorization:authorization,'Content-Type':'application/x-git-receive-pack-request',Accept:'application/x-git-receive-pack-result',...(!chunked?{'Content-Length':String(requestSize)}:{})},body,duplex:'half'},`Repository pack upload (${packSize} bytes; ${objects.size} objects; ${chunked?'chunked':'Content-Length'})`);
  let status;
  if(sideband){
   const statusParts=[],fatal=[];
   const lines=lineOutput(detail=>progress({phase:'uploading',bytes:sent,total:packSize,message:'Azure is validating the upload…',detail}),[token]);
   for await(const part of packetStream(result.body)){if(!part)continue;if(part[0]===1)statusParts.push(part.subarray(1));else if(part[0]===2)lines.write(part.subarray(1));else if(part[0]===3)fatal.push(part.subarray(1));else throw Error('Invalid Azure upload status channel.');}
   lines.flush();
   if(fatal.length)throw Error('Azure rejected the upload: '+redactDiagnostics(Buffer.concat(fatal).toString(),[token]));
   status=packets(Buffer.concat(statusParts)).filter(Boolean).map(p=>p.toString().trim());
  }else{status=[];for await(const part of packetStream(result.body))if(part)status.push(part.toString().trim());}
  if(!status.includes('unpack ok')||!status.includes('ok '+ref))throw Error('Azure rejected the branch update: '+redactDiagnostics(status.join('\n'),[token])+'. Refresh before retrying.');
  if(await client.head(plan.project,plan.repo,plan.branch,signal)!==commit)throw Error('The upload response could not be confirmed. Refresh before retrying.');
  progress({phase:'complete',bytes:plan.bytes,total:plan.bytes,message:'Built-in engine upload confirmed by Azure DevOps.'});
  return {commit,lfsFiles:lfs.length};
 }finally{
  outgoing?.destroy();
  if(path.dirname(temporary)===os.tmpdir()&&path.basename(temporary).startsWith('devops-explorer-engine-'))await fs.rm(temporary,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});
 }
}
module.exports={LFS_THRESHOLD,safeGitPath,builtInUpload,uploadLfs,lfsAction};
