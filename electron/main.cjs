const { app, BrowserWindow, ipcMain, dialog, shell, clipboard } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { cliCredential } = require('./auth.cjs');
const { sameIdentity } = require('./identity.cjs');
const { redactDiagnostics, TransferLogs } = require('./diagnostics.cjs');
const { RELEASES_URL, checkForUpdates } = require('./updates.cjs');
const { sortNamed } = require('./core.cjs');
const { LFS_THRESHOLD, safeGitPath, builtInUpload } = require('./upload-engine.cjs');
const { AzureClient, organization, remotePath, inside, scanSelection, readUnchanged, runAz, packageIdentity, ZERO, id } = require('./core.cjs');

const webMode = process.argv.includes('--web');
const routes = new Map();
let lastProgress = null, webServer, actor, updateResult, activeTransferId;
const transferLogs=new TransferLogs();
let window, client, token = '', authMode = 'pat', root = '', selectedDirectory = '', busy = false, controller, prepared;
const plans = new Map();
function progress(data) {
  const message=redactDiagnostics(data.message,[token]);
  transferLogs.append(activeTransferId,redactDiagnostics(data.detail??data.message,[token]));
  lastProgress={phase:data.phase,bytes:data.bytes,total:data.total,message,transferId:activeTransferId};
  if (window && !window.isDestroyed()) window.webContents.send('transfer-progress', lastProgress);
}
function idle() { if (busy) throw new Error('Wait for the current transfer to finish.'); }
function connected() { if (!client) throw new Error('Connect to Azure DevOps first.'); return client; }
function handler(name, callback) {
  const invoke = async (...args) => {
    try { return { ok: true, data: await callback(...args) }; }
    catch (error) {
      let message = error?.message || 'Operation failed.';
      message=redactDiagnostics(message,[token]);
      return { ok: false, error: message };
    }
  };
  routes.set(name, invoke);
  ipcMain.handle(name, async (event, ...args) => {
    if (event.sender !== window?.webContents || event.senderFrame !== window?.webContents.mainFrame) return { ok: false, error: 'Untrusted request.' };
    return invoke(...args);
  });
}
function clearPlans() { plans.clear(); prepared = undefined; }
async function localList(folder) {
  if (!root) return { path: '', root: '', entries: [] };
  const resolved = await fs.realpath(folder);
  if (!inside(root, resolved)) throw new Error('Choose a new local root to browse outside this folder.');
  const entries = [];
  for (const dirent of await fs.readdir(resolved, { withFileTypes: true })) {
    if (dirent.isSymbolicLink() || dirent.name.toLowerCase() === '.git') continue;
    try {
      const stat = await fs.lstat(path.join(resolved, dirent.name));
      if (stat.isSymbolicLink()) continue;
      entries.push({ name: dirent.name, directory: stat.isDirectory(), size: stat.isFile() ? stat.size : null, modified: stat.mtime.toISOString() });
    } catch { /* A file removed while listing is omitted. */ }
  }
  sortNamed(entries, true);
  selectedDirectory = resolved;
  return { path: resolved, root, entries };
}
handler('info', () => ({ version: app.getVersion(), platform: process.platform, webMode }));
handler('transfer-logs', ({id,after=0}) => transferLogs.read(id,after));
handler('transfer-copy', ({id}) => {
  const text=transferLogs.read(id).entries.map(entry=>'['+entry.time+'] '+entry.text).join('\n');
  clipboard.writeText(text);return true;
});
handler('updates-check', async () => {updateResult=undefined;updateResult=await checkForUpdates(app.getVersion());return updateResult;});
handler('updates-open', async () => {await shell.openExternal(updateResult?.url||RELEASES_URL);return true;});
handler('quit', () => { idle(); setTimeout(() => app.quit(), 200); return true; });
handler('local-choose', async () => {
  idle();
  const options = { title: 'Choose your local applications folder', properties: ['openDirectory'], ...(root ? { defaultPath: root } : {}) };
  const result = webMode ? await dialog.showOpenDialog(options) : await dialog.showOpenDialog(window, options);
  if (result.canceled) return null;
  const nextRoot = await fs.realpath(result.filePaths[0]);
  root = nextRoot; clearPlans(); return localList(root);
});
handler('local-list', async folder => { idle(); clearPlans(); return localList(folder || root); });
async function connectSession(options, signal) {
  clearPlans();
  client=undefined;token='';actor=undefined;
  const org = organization(options.organization);
  let nextToken = String(options.token || '').trim(), bearer = false;
  if (options.auth === 'cli' || options.auth === 'login') {
    const credentials = await cliCredential(org, { interactive: options.auth === 'login', tenant: String(options.tenant || '').trim(), signal });
    nextToken = credentials.token;
    bearer = true;
  }
  if (!nextToken) throw new Error('Enter a Personal Access Token, or select an existing Azure CLI sign-in.');
  const candidate = new AzureClient(org, nextToken, bearer);
  let projects;
  try { projects = await candidate.projects(); }
  catch (e) {
    if (bearer && /expired|invalid|denied/.test(e.message)) throw new Error('This Microsoft account cannot access the selected organization. Choose "Sign in / switch Microsoft account" and use the correct work account. Organization membership and access policies still apply.');
    throw e;
  }
  const identity=await candidate.currentIdentity(signal);
  client = candidate; token = nextToken; actor=identity; authMode = bearer ? 'cli' : 'pat';
  return { organization: org, projects, actor:{...identity} };
}
handler('connect', async options => {
  idle(); busy = true; controller = new AbortController();
  try { return await connectSession(options, controller.signal); }
  finally { busy = false; controller = undefined; }
});
handler('disconnect', () => { idle(); client = undefined; token = ''; actor=undefined; clearPlans(); return true; });
handler('repos', project => { idle(); return connected().repos(project); });
handler('branches', (project, repo) => { idle(); return connected().branches(project, repo); });
handler('remote-list', async options => {
  idle(); const azure = connected();
  const head = await azure.head(options.project, options.repo, options.branch);
  if (head === ZERO) return [];
  return (await azure.items(options.project, options.repo, options.branch, options.path)).filter(i => i.path !== remotePath(options.path));
});
handler('feeds', project => { idle(); return connected().feeds(project); });
handler('packages', (project, feed) => { idle(); return connected().packages(project, feed); });
handler('prepare', async options => {
  idle(); connected(); clearPlans();
  if (!selectedDirectory) throw new Error('Choose a local folder first.');
  const source = selectedDirectory;
  const transferId=id();activeTransferId=transferId;transferLogs.start(transferId);
  busy = true; controller = new AbortController();
  try {
    const identity=await client.currentIdentity(controller.signal);
    if(!sameIdentity(actor,identity))throw new Error('The Azure DevOps identity changed. Reconnect before reviewing an upload.');
    progress({phase:'preparing',bytes:0,total:0,message:'Verified upload identity.',detail:`Uploading as ${identity.name} <${identity.email}> (Azure DevOps identity ${identity.id}).`});
    progress({ phase: 'preparing', bytes: 0, total: 0, message: 'Scanning selected files…' });
    const scan = await scanSelection(source, options.names, controller.signal);
    if (!scan.files.length) throw new Error('No files found. Empty folders are not uploaded.');
    const plan = { id: transferId, actor:{...identity},mode: options.mode, organization: client.org, project: String(options.project || ''), source, files: scan.files, bytes: scan.bytes, skipped: scan.skipped, existing: [] };
    if (!plan.project) throw new Error('Choose a project.');
    if (options.mode === 'artifacts') {
      packageIdentity(options.packageName, options.version);
      if (!options.feed) throw new Error('Choose an Artifacts feed.');
      await runAz(['extension', 'show', '--name', 'azure-devops', '--output', 'json'], { signal: controller.signal });
      Object.assign(plan, { feed: options.feed, feedProject: String(options.feedProject || ''), packageName: options.packageName, version: options.version });
    } else if (options.mode === 'repos') {
      if (!options.repo || !options.branch) throw new Error('Choose a repository and branch.');
      Object.assign(plan, { repo: options.repo, branch: options.branch, destination: remotePath(options.path), message: String(options.message || 'Upload files with DevOps Explorer').trim().slice(0, 500) });
      plan.head = await client.head(plan.project, plan.repo, plan.branch, controller.signal);
      const existing = plan.head === ZERO ? [] : await client.items(plan.project, plan.repo, plan.branch, '/', true, controller.signal);
      plan.uploadMethod = scan.files.length > 1000 || scan.bytes > 40 * 1024 * 1024 || scan.files.some(f => f.size > 20 * 1024 * 1024 || path.posix.basename(f.relative) === '.gitattributes') || existing.some(f => path.posix.basename(f.path) === '.gitattributes') ? 'engine' : 'api';
      plan.lfsCount = scan.files.filter(f => f.size >= LFS_THRESHOLD && path.posix.basename(f.relative) !== '.gitattributes').length;
      const index = new Map(existing.map(f => [f.path.toLowerCase(), f]));
      const targets = new Set();
      for (const f of plan.files) {
        f.destination = remotePath(plan.destination + '/' + f.relative);
        safeGitPath(f.destination);
        const folded = f.destination.toLowerCase();
        if (targets.has(folded)) throw new Error('Selected files contain duplicate destination paths.');
        targets.add(folded);
        const target = index.get(folded);
        if (target && target.path !== f.destination) throw new Error(`Destination differs only in letter case: ${target.path}`);
        if (target?.directory) throw new Error('A destination folder has the same name as a selected file.');
        const parts = f.destination.split('/').filter(Boolean);
        for (let i=1;i<parts.length;i++) if (index.get(('/'+parts.slice(0,i).join('/')).toLowerCase())?.directory === false) throw new Error('A destination file blocks a selected folder.');
        if (target) plan.existing.push(f.destination);
      }
    } else throw new Error('Invalid upload mode.');
    plans.set(plan.id, plan); prepared = plan.id;
    return { id: plan.id, actor:{...plan.actor}, count: plan.files.length, bytes: plan.bytes, overwrites: plan.existing.length, skipped: plan.skipped, uploadMethod: plan.uploadMethod, lfsCount: plan.lfsCount || 0, files: plan.files.slice(0, 100).map(f => ({ name: f.relative, size: f.size, overwrite: plan.existing.includes(f.destination) })), destination: plan.mode === 'repos' ? `${plan.organization} / ${plan.project} / ${plan.branch}${plan.destination}` : `${plan.organization} / ${plan.feedProject || '(organization)'} / ${plan.feed} / ${plan.packageName}@${plan.version}` };
  } catch(e) {
    progress({phase:'error',bytes:0,total:0,message:'Upload preparation stopped.',detail:e.message});throw e;
  } finally { busy = false; controller = undefined; }
});
handler('upload', async options => {
  idle(); connected();
  const plan = plans.get(options.id);
  if (!plan || plan.id !== prepared) throw new Error('Prepare the upload again.');
  if (plan.existing.length && options.allowOverwrite !== true) throw new Error('Confirm replacement of the existing files first.');
  if (plan.lfsCount && options.useLfs !== false && options.allowLfs !== true) throw new Error('Confirm Git LFS tracking and the .gitattributes update, or choose repository rules only.');
  activeTransferId=plan.id;
  busy = true; controller = new AbortController(); const signal = controller.signal;
  let staging;
  try {
    const identity=await client.currentIdentity(signal);
    if(!sameIdentity(plan.actor,identity))throw new Error('The Azure DevOps identity changed. Reconnect and review the upload again.');
    progress({phase:'preparing',bytes:0,total:plan.bytes,message:'Verified upload identity.',detail:`Uploading as ${identity.name} <${identity.email}> (Azure DevOps identity ${identity.id}).`});
    let result;
    if (plan.mode === 'repos') {
      result = plan.uploadMethod === 'engine' ? await builtInUpload(plan, { client, token, bearer: client.bearer, signal, progress, useLfs: options.useLfs !== false }) : await client.push(plan, plan.files, plan.source, signal, progress);
    } else {
      // Copy a frozen selection into an app-owned temp directory. Never run installers or scripts.
      staging = await fs.mkdtemp(path.join(os.tmpdir(), 'devops-explorer-'));
      let done = 0;
      for (const f of plan.files) {
        if (signal.aborted) throw new Error('Cancelled.');
        const real = await fs.realpath(f.full), stat = await fs.lstat(f.full);
        if (!inside(plan.source, real) || !stat.isFile() || stat.isSymbolicLink() || stat.size !== f.size || stat.mtimeMs !== f.mtimeMs) throw new Error('A local file changed. Prepare the upload again.');
        const dest = path.resolve(staging, ...f.relative.split('/'));
        if (!inside(staging, dest)) throw new Error('Invalid package path.');
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.copyFile(f.full, dest);
        const after = await fs.stat(f.full);
        if (after.size !== f.size || after.mtimeMs !== f.mtimeMs) throw new Error('A local file changed while staging. Prepare the upload again.');
        done += f.size; progress({ phase: 'preparing', bytes: done, total: plan.bytes, message: `Staging ${f.relative}` });
      }
      progress({ phase: 'uploading', bytes: 0, total: plan.bytes, message: 'Publishing package with Azure CLI. Waiting for server confirmation…' });
      const args = ['artifacts', 'universal', 'publish', '--organization', `https://dev.azure.com/${plan.organization}`, '--feed', plan.feed, '--name', plan.packageName, '--version', plan.version, '--path', staging, '--description', 'Uploaded with DevOps Explorer', '--scope', plan.feedProject ? 'project' : 'organization', '--output', 'json'];
      if (plan.feedProject) args.push('--project', plan.feedProject);
      await runAz(args, { token, signal, onLine: line => { if (line) progress({ phase: 'uploading', bytes: 0, total: plan.bytes, message: 'Publishing package with Azure CLI…', detail:line }); } });
      result = { package: plan.packageName, version: plan.version };
    }
    clearPlans(); progress({ phase: 'complete', bytes: plan.bytes, total: plan.bytes, message: 'Upload confirmed by Azure DevOps.' });
    return result;
  } catch (e) {
    // A request interrupted after submission may have succeeded. Do not retry automatically.
    clearPlans(); progress({ phase: 'error', bytes: 0, total: plan.bytes, message: 'Transfer stopped. Refresh the destination before retrying.',detail:e.message });
    throw e;
  } finally {
    if (staging && path.dirname(staging) === os.tmpdir() && path.basename(staging).startsWith('devops-explorer-')) await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
    busy = false; controller = undefined;
  }
});
handler('cancel', () => { controller?.abort(); return true; });

app.whenReady().then(async () => {
  if (webMode) {
    const { startWebServer } = require('./web-server.cjs');
    webServer = await startWebServer({ directory: path.join(__dirname, '..', 'dist'), getProgress: () => lastProgress, invoke: (method, args) => routes.has(method) ? routes.get(method)(...args) : { ok: false, error: 'Unknown operation.' } });
    await shell.openExternal(webServer.url);
    return;
  }
  window = new BrowserWindow({ width: 1400, height: 920, minWidth: 1000, minHeight: 720, backgroundColor: '#f5f7fb', title: 'DevOps Explorer', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, devTools: !app.isPackaged } });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  window.on('close', event => {
    if (busy) {
      const choice = dialog.showMessageBoxSync(window, { type: 'warning', buttons: ['Keep app open', 'Cancel transfer and exit'], defaultId: 0, cancelId: 0, title: 'Transfer in progress', message: 'Closing may interrupt an upload. If data has already reached Azure DevOps, it may still be saved. Check the destination before retrying.' });
      if (choice === 0) { event.preventDefault(); return; }
      controller?.abort();
    }
    token = ''; client = undefined;
  });
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { controller?.abort(); webServer?.server.close(); token = ''; client = undefined; actor=undefined; });
