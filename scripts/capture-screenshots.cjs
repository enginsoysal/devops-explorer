// Reproducible product screenshots. All Azure responses and local packages are synthetic.
const {_electron:electron,chromium}=require('@playwright/test');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
(async()=>{
 const images=path.resolve(__dirname,'../docs/images'),root=await fs.mkdtemp(path.join(os.tmpdir(),'dex-public-demo-'));
 await fs.mkdir(images,{recursive:true});
 for(const name of ['ExampleApp','PDFViewer','VPNClient']){await fs.mkdir(path.join(root,name));await fs.writeFile(path.join(root,name,'package.bin'),'Synthetic screenshot fixture. Not an installer.\n');await fs.writeFile(path.join(root,name,'install.ps1'),'# Synthetic example for screenshots only.\n');}
 let app,browser;
 try{
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 app=await electron.launch({args:[path.resolve(__dirname,'..')],env});
 await app.evaluate(({dialog},folder)=>{
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});
  global.fetch=async input=>{
   const url=new URL(String(input));let data;
   if(url.pathname.endsWith('/connectionData'))data={authenticatedUser:{id:'demo-user',providerDisplayName:'Demo Uploader',properties:{Account:{$value:'demo@example.invalid'}}}};
   else if(url.pathname.endsWith('/projects'))data={value:[{id:'p',name:'Application Management'}]};
   else if(url.pathname.endsWith('/repositories'))data={value:[{id:'r',name:'Software Packages',defaultBranch:'refs/heads/main'}]};
   else if(url.pathname.endsWith('/refs'))data={value:[{name:'refs/heads/main',objectId:'a'.repeat(40)}]};
   else if(url.pathname.endsWith('/items'))data={value:[{path:'/SOFTWARE',isFolder:true,objectId:'b'.repeat(40)},{path:'/SOFTWARE/ExistingApp',isFolder:true,objectId:'c'.repeat(40)},{path:'/SOFTWARE/README.md',isFolder:false,objectId:'d'.repeat(40)}]};
   else if(url.pathname.endsWith('/pushes'))data={pushId:1,commits:[{commitId:'abcdef123456'}]};
   else throw Error('Unexpected demo endpoint: '+url.pathname);
   return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
  };
 },root);
 const page=await app.firstWindow();await page.setViewportSize({width:1440,height:1000});page.setDefaultTimeout(30000);
 await page.getByLabel('Organization',{exact:true}).fill('demo-organization');await page.getByLabel('Sign-in method').selectOption('pat');await page.getByLabel('Access token',{exact:true}).fill('synthetic-demo-credential');await page.getByRole('button',{name:'Connect',exact:true}).click();
 await page.getByText('Connected to demo-organization').waitFor();await page.getByRole('button',{name:'Choose folder',exact:true}).first().click();
 await page.getByLabel('Project').selectOption('Application Management');await page.getByLabel('Repository').selectOption('r');
 await page.getByRole('button',{name:'SOFTWARE',exact:true}).click();
 await page.getByLabel('Select ExampleApp',{exact:true}).check();
 // The renderer displays a public demo path. No real user path is published.
 await page.locator('.local-pane .pathbar > span').evaluate(el=>{el.textContent='C:\\Packages';el.setAttribute('title','C:\\Packages');});
 await page.screenshot({path:path.join(images,'desktop.png'),fullPage:true});
 await page.getByRole('button',{name:'Review upload',exact:true}).click();await page.getByRole('dialog',{name:'Review your upload'}).waitFor();
 await page.screenshot({path:path.join(images,'upload-review.png'),fullPage:true});
 await page.getByRole('button',{name:'Upload 2 files',exact:true}).click();await page.getByText('Commit abcdef12',{exact:true}).waitFor();
 await page.locator('.history-item details summary').click();await page.getByLabel('Transfer diagnostic log').getByText('Upload confirmed by Azure DevOps.',{exact:false}).waitFor();
 await page.screenshot({path:path.join(images,'transfer-details.png'),fullPage:true});
 const screen=await fs.readFile(path.join(images,'desktop.png'));
 browser=await chromium.launch({channel:'msedge',headless:true});const card=await browser.newPage({viewport:{width:1280,height:640},deviceScaleFactor:1});
 const html=await fs.readFile(path.join(images,'social-preview.html'),'utf8');await card.setContent(html.replace('SCREENSHOT_DATA','data:image/png;base64,'+screen.toString('base64')));await card.locator('img').waitFor();await card.evaluate(()=>document.fonts.ready);
 await card.screenshot({path:path.join(images,'social-preview.png')});
 const info=await fs.stat(path.join(images,'social-preview.png'));if(info.size>=1000000)throw Error('Social preview must remain under 1 MB.');
 console.log('Captured public demo screenshots and 1280×640 social preview ('+info.size+' bytes).');
 }finally{
 await browser?.close();if(app){let timer;await Promise.race([app.close(),new Promise(resolve=>{timer=setTimeout(()=>{try{require('node:child_process').execFileSync('taskkill.exe',['/PID',String(app.process().pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});}catch{}resolve();},10000);})]);clearTimeout(timer);}
 await fs.rm(root,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
