// Explicit opt-in: drives the real application against an authorized private sandbox.
const { _electron: electron } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
(async () => {
  const org=process.env.DEX_TEST_ORG, project=process.env.DEX_TEST_PROJECT;
  if (!org || !project || !project.toLowerCase().includes('sandbox')) throw new Error('Set an explicitly authorized DEX_TEST_ORG and sandbox DEX_TEST_PROJECT.');
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'dex-real-ui-'));
  await fs.mkdir(path.join(root,'ExampleApp'));
  await fs.writeFile(path.join(root,'ExampleApp','package.bin'),require('node:crypto').randomBytes(16));
  const env={...process.env}; delete env.ELECTRON_RUN_AS_NODE;
  const app=await electron.launch({args:[path.resolve(__dirname,'..')],env});
  const page=await app.firstWindow(); page.setDefaultTimeout(120000);
  try {
    await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});},root);
    await page.getByLabel('Organization',{exact:true}).fill(org);
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await page.getByText('Connected to '+org).waitFor();
    await page.getByRole('button',{name:'Choose folder',exact:true}).first().click();
    await page.getByLabel('Select ExampleApp',{exact:true}).check();
    await page.getByLabel('Project').selectOption(project);
    await page.getByLabel('Repository').selectOption({label:project});
    await page.getByRole('button',{name:'Review upload',exact:true}).click();
    await page.getByRole('dialog',{name:'Review your upload'}).waitFor();
    await page.locator('.review-identity strong').waitFor();
    const overwrite=page.getByText('Replace the 1 existing files listed above.');
    if (await overwrite.isVisible()) await overwrite.click();
    await page.getByRole('button',{name:'Upload 1 files',exact:true}).click();
    await page.getByText(/^Commit [0-9a-f]{8}$/).waitFor();
    console.log('PASS real desktop app: CLI connection, local selection, destination browsing, review and Git upload confirmation.');
    await page.getByLabel('Select ExampleApp',{exact:true}).check();
    await page.getByRole('button',{name:'Artifacts packages',exact:true}).click();
    await page.getByLabel('Project').selectOption(project);
    await page.getByLabel('Feed').selectOption({label:'devops-explorer-test'});
    await page.getByLabel('Package name',{exact:true}).fill('devops-explorer-ui-smoke');
    await page.getByLabel('New version',{exact:true}).fill('0.1.'+Math.floor(Date.now()/1000));
    await page.getByRole('button',{name:'Review upload',exact:true}).click();
    await page.getByRole('dialog',{name:'Review your upload'}).waitFor();
    await page.getByRole('button',{name:'Upload 1 files',exact:true}).click();
    await page.getByText(/^devops-explorer-ui-smoke @ /).waitFor();
    console.log('PASS real desktop app: package review, local staging, Azure CLI publish, feed refresh and confirmed result.');
    await fs.mkdir(path.resolve(__dirname,'../work'),{recursive:true});
    await page.screenshot({path:path.resolve(__dirname,'../work/live-ui.png'),fullPage:true});
  } finally {
    let timer;await Promise.race([app.close(),new Promise(resolve=>{timer=setTimeout(()=>{try{require('node:child_process').execFileSync('taskkill.exe',['/PID',String(app.process().pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});}catch{}resolve();},10000);})]);clearTimeout(timer);
    await fs.rm(root,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
