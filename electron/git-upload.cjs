const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { organization, remotePath, inside, ZERO } = require('./core.cjs');
const LFS_THRESHOLD = 50 * 1024 * 1024;

function safeGitPath(value) {
  const result = remotePath(value).slice(1);
  if (!result || result.split('/').some(part => /^\.git[. ]*$/i.test(part) || /^git~\d[. ]*$/i.test(part) || part.includes(':'))) throw new Error('A destination path would overlap Git metadata or is invalid on Windows.');
  return result;
}
function gitEnvironment(base, org, token, bearer, remote, temporary) {
  const env = { ...base };
  for (const key of Object.keys(env)) if (/^GIT_|^GCM_|^SSH_ASKPASS$/i.test(key)) delete env[key];
  const settings = {
    [`http.https://dev.azure.com/${encodeURIComponent(organization(org))}/.extraheader`]: bearer ? `AUTHORIZATION: bearer ${token}` : `AUTHORIZATION: basic ${Buffer.from(':'+token).toString('base64')}`,
    'http.followRedirects': 'false', 'credential.helper': '', 'credential.interactive': 'false',
    'core.hooksPath': path.join(temporary,'empty-hooks'), 'core.attributesFile': path.join(temporary,'empty-config'),
    'core.autocrlf': 'false', 'core.safecrlf': 'false', 'core.longpaths': 'true', 'core.protectNTFS': 'true',
    'commit.gpgsign': 'false', 'user.name': 'DevOps Explorer', 'user.email': 'devops-explorer@users.noreply.github.com',
    'gc.auto': '0', 'maintenance.auto': 'false', 'fetch.writeCommitGraph': 'false',
    'protocol.allow': 'never', 'protocol.https.allow': 'always',
    'filter.lfs.clean': 'git-lfs clean -- %f', 'filter.lfs.smudge': 'git-lfs smudge -- %f',
    'filter.lfs.process': 'git-lfs filter-process', 'filter.lfs.required': 'true',
    'lfs.url': remote+'/info/lfs', 'lfs.pushurl': remote+'/info/lfs'
  };
  Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:path.join(temporary,'empty-config'),GIT_TERMINAL_PROMPT:'0',GIT_LFS_SKIP_SMUDGE:'1',GIT_LITERAL_PATHSPECS:'1',GIT_CONFIG_COUNT:String(Object.keys(settings).length)});
  Object.entries(settings).forEach(([key,value],i)=>{env['GIT_CONFIG_KEY_'+i]=key;env['GIT_CONFIG_VALUE_'+i]=value;});
  return env;
}
function runGit(args, {cwd,env=process.env,signal,input,onLine,token='',codes=[0]}={}) {
  return new Promise((resolve,reject)=>{
    const child=spawn('git',args,{cwd,env,shell:false,windowsHide:true,stdio:['pipe','pipe','pipe']});
    let output=[],error='';
    const redact=text=>text.split(token||'\0').join(token?'[redacted]':'\0').replace(/(https?:\/\/[^\s?]+)\?[^\s]+/g,'$1?[redacted]');
    child.stdout.on('data',chunk=>output.push(chunk));
    child.stderr.on('data',chunk=>{const line=redact(chunk.toString());error=(error+line).slice(-6000);onLine?.(line.trim().slice(-300));});
    const cancel=()=>{
      if(process.platform==='win32')spawn('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
      else child.kill('SIGTERM');
    };
    signal?.addEventListener('abort',cancel,{once:true});
    child.once('error',()=>{signal?.removeEventListener('abort',cancel);reject(new Error('Git could not start. Install Git for Windows with Git LFS, then restart the app.'));});
    child.once('close',code=>{
      signal?.removeEventListener('abort',cancel);
      if(signal?.aborted)reject(new Error('Cancelled. Refresh the destination before retrying.'));
      else if(!codes.includes(code))reject(new Error(redact(error||`Git exited with code ${code}.`).slice(-3000)));
      else {const data=Buffer.concat(output);resolve({output:data.toString('utf8'),data,code});}
    });
    child.stdin.on('error',()=>{});child.stdin.end(input);
    if(signal?.aborted)cancel();
  });
}
async function checkNativeGit(signal) {
  await runGit(['--version'],{signal});
  try { await runGit(['lfs','version'],{signal}); }
  catch { throw new Error('This upload requires Git for Windows with Git LFS. Install these separately, restart the app, and review the upload again.'); }
}

async function indexPointers(git, paths) {
  const rows=(await git(['cat-file','--batch-check'],{input:paths.map(p=>':'+p).join('\n')+'\n'})).output.trimEnd().split('\n');
  const candidates=[];
  rows.forEach((row,index)=>{const [oid,type,size]=row.split(' ');if(type==='blob'&&Number(size)<=1024)candidates.push({path:paths[index],oid});});
  const pointers=new Map();if(!candidates.length)return pointers;
  const data=(await git(['cat-file','--batch'],{input:candidates.map(c=>c.oid).join('\n')+'\n'})).data;
  let at=0;
  for(const candidate of candidates){
    const end=data.indexOf(10,at);if(end<0)throw new Error('Git returned an incomplete staged-object response.');
    const size=Number(data.subarray(at,end).toString('utf8').split(' ')[2]);
    if(!Number.isFinite(size))throw new Error('Git returned an invalid staged object.');
    const content=data.subarray(end+1,end+1+size).toString('utf8');at=end+1+size+1;
    const pointer=content.match(/^version https:\/\/git-lfs.github.com\/spec\/v1\r?\noid sha256:([a-f0-9]{64})\r?\nsize \d+\r?\n/);
    if(pointer)pointers.set(candidate.path,pointer[1]);
  }
  return pointers;
}

async function nativeGitUpload(plan,{token,bearer,signal,progress=()=>{},useLfs=true}) {
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'devops-explorer-git-'));
  const repository=path.join(temporary,'repository');
  const remote=`https://dev.azure.com/${encodeURIComponent(organization(plan.organization))}/${encodeURIComponent(plan.project)}/_git/${encodeURIComponent(plan.repo)}`;
  const env=gitEnvironment(process.env,plan.organization,token,bearer,remote,temporary);
  try {
    await fs.mkdir(repository);await fs.mkdir(path.join(temporary,'empty-hooks'));await fs.writeFile(path.join(temporary,'empty-config'),'');
    const git=(args,extra={})=>runGit(args,{cwd:repository,env,signal,token,onLine:line=>{if(line)progress({phase:'uploading',bytes:0,total:plan.bytes,message:line});},...extra});
    await git(['init','--initial-branch='+plan.branch,'--template=']);
    await git(['remote','add','origin',remote]);
    progress({phase:'uploading',bytes:0,total:plan.bytes,message:'Reading the branch tree without checking out existing application files…'});
    if(plan.head!==ZERO){
      await git(['fetch','--depth=1','--filter=blob:none','origin','refs/heads/'+plan.branch+':refs/remotes/origin/'+plan.branch]);
      const fetched=(await git(['rev-parse','FETCH_HEAD'])).output.trim();
      if(fetched!==plan.head)throw new Error('The branch changed since review. Refresh and prepare again.');
      await git(['reset','--soft',fetched]);
      await git(['read-tree',fetched]);
      // Restore attribute files only. Other existing files stay in the index, avoiding a full checkout.
      const tracked=(await git(['ls-files','-z'])).output.split('\0').filter(Boolean);
      const attributes=tracked.filter(name=>path.posix.basename(name)==='.gitattributes');
      for(const name of attributes) safeGitPath(name);
      if(attributes.length)await git(['checkout-index','--force','--stdin','-z'],{input:attributes.join('\0')+'\0'});
    }
    let done=0,next=0,stagingFailure;
    const staged=[];
    async function copyOne(file){
      if(signal?.aborted)throw new Error('Cancelled.');
      const target=safeGitPath(file.destination),real=await fs.realpath(file.full),stat=await fs.lstat(file.full);
      if(!inside(plan.source,real)||!stat.isFile()||stat.isSymbolicLink()||stat.size!==file.size||stat.mtimeMs!==file.mtimeMs)throw new Error('A selected local file changed. Prepare the upload again.');
      const destination=path.resolve(repository,...target.split('/'));
      if(!inside(repository,destination))throw new Error('Invalid destination.');
      await fs.mkdir(path.dirname(destination),{recursive:true});await fs.copyFile(file.full,destination);
      const after=await fs.stat(file.full);
      if(after.size!==file.size||after.mtimeMs!==file.mtimeMs)throw new Error('A selected file changed while staging. Prepare again.');
      staged.push(target);done+=file.size;
      progress({phase:'preparing',bytes:done,total:plan.bytes,message:'Staging '+file.relative});
    }
    async function copyWorker(){
      while(!stagingFailure){const index=next++;if(index>=plan.files.length)return;try{await copyOne(plan.files[index]);}catch(error){stagingFailure=error;}}
    }
    await Promise.all(Array.from({length:Math.min(8,plan.files.length)},()=>copyWorker()));
    if(stagingFailure)throw stagingFailure;
    const large=useLfs ? plan.files.filter(file=>file.size>=LFS_THRESHOLD) : [];
    for(const file of large)await git(['lfs','track','--filename','--',safeGitPath(file.destination)]);
    if(large.length&&!staged.includes('.gitattributes'))staged.push('.gitattributes');
    // Explicit selections are included even when repository ignore rules would normally exclude them.
    const pathspec=path.join(temporary,'paths');await fs.writeFile(pathspec,staged.join('\0')+'\0');
    await git(['add','--force','--pathspec-from-file='+pathspec,'--pathspec-file-nul']);
    const pointers=await indexPointers(git,staged);
    for(const file of large){
      const target=safeGitPath(file.destination);
      if(!pointers.has(target))throw new Error('Existing repository attributes override Git LFS for '+target+'. No commit was pushed. Choose repository rules only, review those attributes, or use Artifacts.');
    }
    if(plan.head!==ZERO){
      const diff=await git(['diff','--cached','--quiet','--exit-code'],{codes:[0,1]});
      if(diff.code===0)return{commit:plan.head,noChanges:true};
    }
    await git(['commit','--no-verify','-m',plan.message]);
    const commit=(await git(['rev-parse','HEAD'])).output.trim();
    if(plan.head!==ZERO)await git(['merge-base','--is-ancestor',plan.head,'HEAD']);
    const remoteHead=(await git(['ls-remote','origin','refs/heads/'+plan.branch])).output.trim().split(/\s/)[0]||ZERO;
    if(remoteHead!==plan.head)throw new Error('The destination branch changed. Refresh and prepare again.');
    progress({phase:'uploading',bytes:0,total:plan.bytes,message:'Uploading Git LFS objects and the reviewed commit…'});
    // Upload only LFS objects in this selection. Do not scan or download unrelated history in a partial clone.
    if(pointers.size)await git(['lfs','push','origin','--object-id','--stdin'],{input:[...new Set(pointers.values())].sort().join('\n')+'\n'});
    // The commit is a descendant of the reviewed head; the lease enforces exact concurrency, never a history rewrite.
    await git(['push','--porcelain','--force-with-lease=refs/heads/'+plan.branch+':'+(plan.head===ZERO?'':plan.head),'origin','HEAD:refs/heads/'+plan.branch]);
    const confirmed=(await git(['ls-remote','origin','refs/heads/'+plan.branch])).output.trim().split(/\s/)[0];
    if(confirmed!==commit)throw new Error('The push response could not be confirmed. Refresh the destination before retrying.');
    return{commit,lfsFiles:large.length};
  }finally{
    if(path.dirname(temporary)===os.tmpdir()&&path.basename(temporary).startsWith('devops-explorer-git-'))await fs.rm(temporary,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});
  }
}
module.exports={LFS_THRESHOLD,safeGitPath,gitEnvironment,runGit,checkNativeGit,nativeGitUpload,indexPointers};
