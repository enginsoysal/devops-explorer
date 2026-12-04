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
    await app.evaluate(({dialog,shell}, folder) => {
      global.__updateChecks=0;
      shell.openExternal=async url=>{global.__openedUrl=url;};
      dialog.showOpenDialog = async () => ({canceled:false,filePaths:[folder]});
      const ZERO='0'.repeat(40);
      global.fetch = async (input, options) => {
        const url = new URL(String(input)); let data;
        if(url.hostname==='api.github.com'){global.__updateChecks++;data={tag_name:'v9.0.0',draft:false,prerelease:false,html_url:'https://untrusted.invalid'};}
        else if(url.pathname.endsWith('/connectionData'))data={authenticatedUser:{id:global.__differentIdentity?'different':'synthetic-user',providerDisplayName:'Example Uploader',properties:{Account:{$value:'uploader@example.invalid'}}}};
        else if (url.pathname.endsWith('/projects')) data={value:[{id:'p',name:'Example project'}]};
        else if (url.pathname.endsWith('/repositories')) data={value:[{id:'r',name:'Example repository',defaultBranch:'refs/heads/main'}]};
        else if (url.pathname.endsWith('/refs')) data={value:[]};
        else if (url.pathname.endsWith('/pushes')) { await new Promise((resolve,reject)=>{global.__finishPush=resolve;options.signal?.addEventListener('abort',()=>{global.__pushAborted=true;reject(new Error('Synthetic upload aborted.'));},{once:true});}); global.__lastPush=JSON.parse(options.body); data={pushId:1,commits:[{commitId:'abcdef123456'}]}; }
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
    await page.locator('.signed-in').getByText('Example Uploader',{exact:true}).waitFor();
    assert.equal(await page.locator('.rail-version').count(),0);
    assert.equal(await app.evaluate(()=>global.__updateChecks),0);
    await page.getByRole('button',{name:'About',exact:true}).click();
    await page.getByText('Version '+require('../package.json').version+' · MIT License',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Check for updates',exact:true}).click();
    await page.getByText('An update is available.',{exact:false}).waitFor();
    await page.getByRole('button',{name:'Open release',exact:true}).click();
    assert.equal(await app.evaluate(()=>global.__openedUrl),'https://github.com/enginsoysal/devops-explorer/releases/tag/v9.0.0');
    await page.getByRole('button',{name:'Got it',exact:true}).click();
    await page.getByRole('button',{name:'Choose folder',exact:true}).first().click();
    await page.getByLabel('Select ExampleApp',{exact:true}).check();
    await page.getByLabel('Project').selectOption('Example project');
    await page.getByLabel('Repository').selectOption('r');
    await page.getByRole('button',{name:'Review upload',exact:true}).click();
    await page.getByRole('dialog',{name:'Review your upload'}).waitFor();
    await page.locator('.review-identity').getByText('Example Uploader',{exact:true}).waitFor();
    await page.locator('.review-identity').getByText('uploader@example.invalid',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Upload 1 files',exact:true}).click();
    await page.locator('.active-transfer .progress-text').getByText('Sending one atomic commit to Azure DevOps…',{exact:true}).waitFor();
    await page.getByRole('button',{name:'About',exact:true}).click();
    await page.getByRole('dialog',{name:'DevOps Explorer',exact:true}).waitFor();
    assert.equal(await app.evaluate(()=>Boolean(global.__finishPush)),true);
    assert.equal(await app.evaluate(()=>Boolean(global.__pushAborted)),false);
    assert.equal(await app.evaluate(()=>global.__updateChecks),1,'Opening About does not start an update request.');
    await page.getByRole('button',{name:'Got it',exact:true}).click();
    const activeDetails=page.locator('.active-transfer details');
    await activeDetails.waitFor();assert.equal(await activeDetails.evaluate(el=>el.open),false);
    await activeDetails.locator('summary').click();
    await activeDetails.getByLabel('Transfer diagnostic log').getByText('Uploading as Example Uploader',{exact:false}).waitFor();
    await app.evaluate(()=>global.__finishPush());
    await page.getByText('Commit abcdef12',{exact:true}).waitFor();
    const completedDetails=page.locator('.history-item details').first();
    assert.equal(await completedDetails.evaluate(el=>el.open),false);
    await completedDetails.locator('summary').click();
    await completedDetails.getByLabel('Transfer diagnostic log').getByText('Upload confirmed by Azure DevOps.',{exact:false}).waitFor();
    const diagnosticText=await completedDetails.getByLabel('Transfer diagnostic log').innerText();
    await completedDetails.getByRole('button',{name:'Copy logs',exact:true}).click();
    await completedDetails.getByText('Copied',{exact:true}).waitFor();
    assert.equal(await app.evaluate(({clipboard})=>clipboard.readText()),diagnosticText);
    assert.equal(await completedDetails.getByLabel('Auto-scroll',{exact:true}).isChecked(),true);
    assert.ok(!diagnosticText.includes('synthetic-test-token'));assert.ok(!diagnosticText.includes(Buffer.from(':synthetic-test-token').toString('base64')));
    assert.equal(await app.evaluate(()=>Boolean(global.__pushAborted)),false);
    const push = await app.evaluate(() => global.__lastPush);
    assert.deepEqual(push.commits[0].author,{name:'Example Uploader',email:'uploader@example.invalid'});assert.deepEqual(push.commits[0].committer,push.commits[0].author);
    assert.equal(push.commits[0].changes[0].item.path,'/ExampleApp/package.bin');
    assert.equal(push.commits[0].changes[0].newContent.content,Buffer.from([0,255,1,128]).toString('base64'));
    assert.equal(errors.length,0,errors.join('\n'));
    await page.screenshot({path:path.resolve(__dirname,'../work/desktop-smoke.png'),fullPage:true});
    console.log('PASS identity, collapsed active/completed verbose details, redacted logs, single version, manual update check.');
    console.log('PASS desktop UI: connect, choose folder, select destination, review, upload, binary payload, confirmed result.');

    // Changing the credential owner after review must stop submission.
    await page.getByLabel('Select ExampleApp',{exact:true}).check();
    await page.getByRole('button',{name:'Review upload',exact:true}).click();
    await page.getByRole('dialog',{name:'Review your upload'}).waitFor();
    await app.evaluate(()=>{global.__differentIdentity=true;global.__lastPush=undefined;});
    await page.getByRole('button',{name:'Upload 1 files',exact:true}).click();
    await page.getByRole('alert').getByText('The Azure DevOps identity changed.',{exact:false}).waitFor();
    assert.equal(await app.evaluate(()=>global.__lastPush),undefined);
    const failedDetails=page.locator('.history-item').filter({hasText:'Stopped'}).locator('details');
    assert.equal(await failedDetails.evaluate(el=>el.open),false);await failedDetails.locator('summary').click();
    await failedDetails.getByLabel('Transfer diagnostic log').getByText('The Azure DevOps identity changed.',{exact:false}).waitFor();
    await app.evaluate(()=>{global.__differentIdentity=false;});
    console.log('PASS identity changed after review: submission stopped; failed transfer diagnostics retained.');

    await app.evaluate(()=>{global.__differentIdentity=true;});
    await page.getByRole('button',{name:'Review upload',exact:true}).click();
    await page.getByRole('alert').getByText('Reconnect before reviewing an upload.',{exact:false}).waitFor();
    const preparationDetails=page.locator('.active-transfer details');
    assert.equal(await preparationDetails.evaluate(el=>el.open),false);await preparationDetails.locator('summary').click();
    await preparationDetails.getByLabel('Transfer diagnostic log').getByText('Reconnect before reviewing an upload.',{exact:false}).waitFor();
    await app.evaluate(()=>{global.__differentIdentity=false;});
    console.log('PASS failed preparation: collapsed diagnostics remain available.');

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
    const browserActor={id:'synthetic-user',name:'Example Uploader',email:'uploader@example.invalid'};
    let browserCopied='',browserLogCount=120;
    const methods = {
      info:()=>({version:require('../package.json').version,webMode:true}),
      connect:()=>({organization:'example-org',projects:[{id:'p',name:'Example project'}],actor:browserActor}),
      'local-choose':()=>({path:'C:/Synthetic',root:'C:/Synthetic',entries:[{name:'package.bin',directory:false,size:4}]}),
      repos:()=>[{id:'r',name:'Example repository',defaultBranch:'main'}],branches:()=>[{name:'main'}],'remote-list':()=>[],
      prepare:()=>({id:'browser-transfer',actor:browserActor,count:1,bytes:4,overwrites:0,skipped:[],lfsCount:0,uploadMethod:'api',files:[{name:'package.bin',size:4,overwrite:false}],destination:'Example repository / main'}),
      upload:()=>({commit:'fedcba123456'}),
      'transfer-logs':({after=0})=>{const entries=Array.from({length:browserLogCount},(_,i)=>({time:'synthetic-time',text:'Synthetic browser transfer confirmed. Line '+i}));return {entries:entries.slice(after),cursor:entries.length};},
      'updates-check':()=>({currentVersion:require('../package.json').version,latestVersion:'9.0.0',available:true,url:'https://github.com/enginsoysal/devops-explorer/releases/tag/v9.0.0'}),
      'transfer-copy':()=>{browserCopied=Array.from({length:browserLogCount},(_,i)=>'[synthetic-time] Synthetic browser transfer confirmed. Line '+i).join('\n');return true;},
      quit:()=>true
    };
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
    await bp.locator('.signed-in').getByText('Example Uploader',{exact:true}).waitFor();
    await bp.getByRole('button',{name:'Choose folder',exact:true}).first().click();
    await bp.getByLabel('Select package.bin',{exact:true}).check();
    await bp.getByLabel('Project').selectOption('Example project');
    await bp.getByLabel('Repository').selectOption('r');
    await bp.getByRole('button',{name:'Review upload',exact:true}).click();
    await bp.locator('.review-identity').getByText('Example Uploader',{exact:true}).waitFor();
    await bp.getByRole('button',{name:'Upload 1 files',exact:true}).click();
    await bp.getByText('Commit fedcba12',{exact:true}).waitFor();
    const browserDetails=bp.locator('.history-item details');
    assert.equal(await browserDetails.evaluate(el=>el.open),false);await browserDetails.locator('summary').click();
    await bp.getByLabel('Transfer diagnostic log').getByText('Synthetic browser transfer confirmed.',{exact:false}).waitFor();
    const log=bp.getByLabel('Transfer diagnostic log');
    await bp.waitForFunction(()=>{const el=document.querySelector('[aria-label="Transfer diagnostic log"]');return el&&el.scrollHeight>el.clientHeight&&el.scrollTop+el.clientHeight>=el.scrollHeight-2;});
    await browserDetails.getByRole('button',{name:'Copy logs',exact:true}).click();await browserDetails.getByText('Copied',{exact:true}).waitFor();
    assert.equal(browserCopied,await log.innerText());
    await browserDetails.getByLabel('Auto-scroll',{exact:true}).uncheck();
    await log.evaluate(el=>{el.scrollTop=0;});
    browserLogCount=121;await log.getByText('Line 120',{exact:false}).waitFor();
    assert.equal(await log.evaluate(el=>el.scrollTop),0);
    await browserDetails.getByLabel('Auto-scroll',{exact:true}).check();
    browserLogCount=125;await log.getByText('Line 124',{exact:false}).waitFor();
    await bp.waitForFunction(()=>{const el=document.querySelector('[aria-label="Transfer diagnostic log"]');return el&&el.scrollTop+el.clientHeight>=el.scrollHeight-2;});
    await browserDetails.locator('summary').click();await browserDetails.locator('summary').click();
    assert.equal((await bp.getByLabel('Transfer diagnostic log').innerText()).match(/Synthetic browser transfer confirmed/g).length,125);
    await bp.getByRole('button',{name:'About',exact:true}).click();
    await bp.getByRole('button',{name:'Check for updates',exact:true}).click();
    await bp.getByText('An update is available.',{exact:false}).waitFor();
    await bp.getByRole('button',{name:'Got it',exact:true}).click();
    await bp.getByRole('button',{name:'Stop app',exact:true}).click();
    await bp.getByText('DevOps Explorer has stopped.',{exact:true}).waitFor();
    console.log('PASS browser UI: authenticated loopback, identity/review/upload, collapsed retained logs without duplicates, manual update check, stop.');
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
