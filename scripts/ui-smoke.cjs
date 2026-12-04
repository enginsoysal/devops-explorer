const { _electron: electron, chromium } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { startWebServer } = require('../electron/web-server.cjs');

(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dex-ui-'));
  await fs.mkdir(path.resolve(__dirname,'../work'),{recursive:true});
  await fs.mkdir(path.join(root, 'ExampleApp'));
  await fs.writeFile(path.join(root, 'ExampleApp', 'package.bin'), Buffer.from([0,255,1,128]));
  let app, browser, web;
  try {
    const env = {...process.env}; delete env.ELECTRON_RUN_AS_NODE;
    app = await electron.launch({ ...(process.env.DEX_PACKAGED_EXE ? { executablePath: process.env.DEX_PACKAGED_EXE, args: [] } : {args: [path.resolve(__dirname, '..')]}), env });
    await app.evaluate(({dialog}, folder) => {
      dialog.showOpenDialog = async () => ({canceled:false,filePaths:[folder]});
      const ZERO='0'.repeat(40);
      global.fetch = async (input, options) => {
        const url = new URL(String(input)); let data;
        if (url.pathname.endsWith('/projects')) data={value:[{id:'p',name:'Example project'}]};
        else if (url.pathname.endsWith('/repositories')) data={value:[{id:'r',name:'Example repository',defaultBranch:'refs/heads/main'}]};
        else if (url.pathname.endsWith('/refs')) data={value:[]};
        else if (url.pathname.endsWith('/pushes')) { global.__lastPush=JSON.parse(options.body); data={pushId:1,commits:[{commitId:'abcdef123456'}]}; }
        else throw new Error('Unexpected mocked route: '+url.pathname);
        return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
      };
    }, root);
    const page = await app.firstWindow();
    page.setDefaultTimeout(120000);
    await page.getByLabel('Organization',{exact:true}).waitFor();
    if (process.env.DEX_SCREENSHOT) {
      await fs.mkdir(path.dirname(process.env.DEX_SCREENSHOT),{recursive:true});
      await page.screenshot({path:process.env.DEX_SCREENSHOT,fullPage:true});
    }
    const errors=[]; page.on('pageerror', e => errors.push(e.message));
    await page.getByLabel('Organization',{exact:true}).fill('example-org');
    await page.getByLabel('Sign-in method').selectOption('pat');
    await page.getByLabel('Access token',{exact:true}).fill('synthetic-test-token');
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await page.getByText('Connected to example-org').waitFor();
    await page.getByRole('button',{name:'Choose folder',exact:true}).first().click();
    await page.getByLabel('Select ExampleApp',{exact:true}).check();
    await page.getByLabel('Project').selectOption('Example project');
    await page.getByLabel('Repository').selectOption('r');
    await page.getByRole('button',{name:'Review upload',exact:true}).click();
    await page.getByRole('dialog',{name:'Review your upload'}).waitFor();
    await page.getByRole('button',{name:'Upload 1 files',exact:true}).click();
    await page.getByText('Commit abcdef12',{exact:true}).waitFor();
    const push = await app.evaluate(() => global.__lastPush);
    assert.equal(push.commits[0].changes[0].item.path,'/ExampleApp/package.bin');
    assert.equal(push.commits[0].changes[0].newContent.content,Buffer.from([0,255,1,128]).toString('base64'));
    assert.equal(errors.length,0,errors.join('\n'));
    await page.screenshot({path:path.resolve(__dirname,'../work/desktop-smoke.png'),fullPage:true});
    console.log('PASS desktop UI: connect, choose folder, select destination, review, upload, binary payload, confirmed result.');

    // A large selection must be reviewed, rather than rejected by the former upload-size cap.
    await fs.truncate(path.join(root,'ExampleApp','package.bin'),51*1024*1024);
    await page.getByLabel('Select ExampleApp',{exact:true}).check();
    await page.getByRole('button',{name:'Review upload',exact:true}).click();
    await page.getByRole('dialog',{name:'Review your upload'}).waitFor();
    const largeUpload=page.getByRole('button',{name:'Upload 1 files',exact:true});
    assert.equal(await largeUpload.isDisabled(),true);
    await page.getByLabel('Large file storage').selectOption('repository');
    assert.equal(await largeUpload.isEnabled(),true);
    await page.getByLabel('Large file storage').selectOption('lfs');
    await page.getByText('Use Git LFS for 1 large files and update /.gitattributes.',{exact:false}).click();
    assert.equal(await largeUpload.isEnabled(),true);
    await page.getByRole('button',{name:'Close review',exact:true}).click();
    console.log('PASS large-upload UI: 51 MiB accepted; LFS configuration needs explicit confirmation before upload.');

    // Test the production HTTP transport and React browser adapter with synthetic backend data.
    const methods = {info:()=>({version:'0.1.0',webMode:true}), connect:()=>({organization:'example-org',projects:[]}),quit:()=>true};
    web = await startWebServer({directory:path.resolve(__dirname,'../dist'),getProgress:()=>null,invoke:async(method,args)=>({ok:true,data:methods[method]?.(...args)})});
    browser = await chromium.launch({channel:'msedge',headless:true});
    const bp = await browser.newPage({viewport:{width:1400,height:920}});
    await bp.goto(web.url);
    await bp.getByText('Local browser mode',{exact:false}).waitFor();
    await bp.getByLabel('Organization',{exact:true}).fill('example-org');
    await bp.getByLabel('Sign-in method').selectOption('pat');
    await bp.getByLabel('Access token',{exact:true}).fill('synthetic-test-token');
    await bp.getByRole('button',{name:'Connect',exact:true}).click();
    await bp.getByText('Connected to example-org').waitFor();
    await bp.getByRole('button',{name:'Stop app',exact:true}).click();
    await bp.getByText('DevOps Explorer has stopped.',{exact:true}).waitFor();
    console.log('PASS browser UI: authenticated loopback transport, connect, stop.');
  } finally {
    await browser?.close();
    if (web) {web.server.closeAllConnections();await new Promise(r=>web.server.close(r));}
    if (app) {
      let timeout;
      const closing=app.close();
      await Promise.race([closing,new Promise(resolve=>{timeout=setTimeout(()=>{
        // Windows can leave Electron's debug wrapper waiting after the window has closed.
        const child=app.process();
        try { require('node:child_process').execFileSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'}); } catch {}
        resolve();
      },10000);})]);
      clearTimeout(timeout);
    }
    await fs.rm(root,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
