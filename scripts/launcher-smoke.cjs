const fs=require('node:fs/promises');const path=require('node:path');const {spawn,execFileSync}=require('node:child_process');const assert=require('node:assert/strict');
(async()=>{
  const version=require('../package.json').version;
  const root=path.resolve(process.env.DEX_PORTABLE_DIR||path.join(__dirname,'../release/portable-'+version));
  const files=(await fs.readdir(root,{withFileTypes:true})).filter(f=>f.isFile()).map(f=>f.name);
  assert.deepEqual(files.sort(),['DevOps Explorer.exe','Open in browser.cmd']);
  assert.ok((await fs.stat(path.join(root,'DevOps Explorer.exe'))).size<1024*1024);
  const runtime=path.join(root,'app','DevOps Explorer.exe');
  const child=spawn(path.join(root,'DevOps Explorer.exe'),[],{cwd:root,windowsHide:true,stdio:'ignore'});
  await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Launcher failed')));});
  const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  let ids=[];
  try{
    for(let i=0;i<10;i++){
      await new Promise(r=>setTimeout(r,500));
      const out=execFileSync(ps,['-NoProfile','-NonInteractive','-Command',"@(Get-CimInstance Win32_Process -Filter \"name='DevOps Explorer.exe'\" | Where-Object { $_.ExecutablePath -eq $env:DEX_RUNTIME } | Select-Object -ExpandProperty ProcessId) | ConvertTo-Json -Compress"],{env:{...process.env,DEX_RUNTIME:runtime},encoding:'utf8',windowsHide:true});
      if(out.trim()){const value=JSON.parse(out);ids=Array.isArray(value)?value:[value];}
      if(ids.length)break;
    }
    assert.ok(ids.length,'Root launcher must start the runtime in app/.');
    console.log('PASS native launcher: sole root executable, small launcher, runtime launched from app/.');
  }finally{for(const pid of ids){try{execFileSync('taskkill.exe',['/PID',String(pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});}catch{}}}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
