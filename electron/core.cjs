const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { commitIdentity, identityFromConnection } = require('./identity.cjs');
const { redactDiagnostics, lineOutput } = require('./diagnostics.cjs');

const enc = encodeURIComponent;
const ZERO = '0'.repeat(40);
const nameOrder = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
function sortNamed(entries, foldersFirst = false) {
  return entries.sort((a, b) => (foldersFirst ? Number(Boolean(b.directory)) - Number(Boolean(a.directory)) : 0) || nameOrder.compare(a.name, b.name));
}
function organization(value) {
  const raw = String(value || '').trim();
  let name = raw;
  if (raw.startsWith('https://')) {
    const url = new URL(raw);
    if (url.hostname === 'dev.azure.com') name = url.pathname.split('/').filter(Boolean)[0];
    else if (/^[a-zA-Z0-9-]+\.visualstudio\.com$/.test(url.hostname)) name = url.hostname.split('.')[0];
    else throw new Error('Use an organization name or https://dev.azure.com/organization.');
  }
  if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,49}$/.test(name)) throw new Error('Invalid Azure DevOps organization.');
  return name;
}
function remotePath(value) {
  const normalized = String(value || '/').replaceAll('\\', '/');
  if (normalized.includes('\0') || /[\r\n]/.test(normalized) || normalized.split('/').some(s => s === '..' || s === '.')) throw new Error('Invalid destination path.');
  return '/' + normalized.split('/').filter(Boolean).join('/');
}
function inside(root, target) {
  const rel = path.relative(root, target);
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}
function checkCancelled(signal) { if (signal?.aborted) throw new Error('Cancelled.'); }
async function scanSelection(root, names, signal) {
  const files = [], skipped = [];
  if (!Array.isArray(names) || !names.length) throw new Error('Select at least one file or folder.');
  async function walk(full, relative) {
    checkCancelled(signal);
    const stat = await fs.lstat(full);
    if (stat.isSymbolicLink()) { skipped.push(relative + ' (link)'); return; }
    if (path.basename(full).toLowerCase() === '.git') { skipped.push(relative + ' (Git metadata)'); return; }
    if (stat.isDirectory()) {
      for (const name of (await fs.readdir(full)).sort(nameOrder.compare)) await walk(path.join(full, name), relative + '/' + name);
    } else if (stat.isFile()) files.push({ full, relative, size: stat.size, mtimeMs: stat.mtimeMs });
  }
  for (const name of [...new Set(names)]) {
    if (typeof name !== 'string' || name !== path.basename(name) || name === '.' || name === '..') throw new Error('Invalid local selection.');
    const full = path.resolve(root, name);
    if (!inside(root, full)) throw new Error('Selection is outside the chosen folder.');
    await walk(full, name);
  }
  files.sort((a,b) => nameOrder.compare(a.relative,b.relative));
  skipped.sort(nameOrder.compare);
  return { files, skipped, bytes: files.reduce((n, f) => n + f.size, 0) };
}
async function readUnchanged(file, root) {
  root = await fs.realpath(root);
  const real = await fs.realpath(file.full);
  if (!inside(root, real)) throw new Error('A selected path now points outside the chosen folder.');
  const stat = await fs.lstat(file.full);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== file.size || stat.mtimeMs !== file.mtimeMs) throw new Error('A local file changed after preparation. Prepare the upload again.');
  const content = await fs.readFile(file.full);
  const after = await fs.stat(file.full);
  if (content.length !== file.size || after.size !== file.size || after.mtimeMs !== file.mtimeMs) throw new Error('A local file changed while reading. Prepare the upload again.');
  return content;
}

class AzureClient {
  constructor(org, token, bearer = false, transport = fetch) { this.org = organization(org); this.token = token; this.bearer = bearer; this.transport = transport; }
  async request(host, project, route, { query = {}, body, signal, apiVersion = '7.1' } = {}) {
    const hostname = host === 'dev' ? 'dev.azure.com' : `${host}.dev.azure.com`;
    const url = new URL(`https://${hostname}/${enc(this.org)}/${project ? enc(project) + '/' : ''}_apis/${route}`);
    if (apiVersion) url.searchParams.set('api-version', apiVersion);
    for (const [k,v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));
    let response;
    try { response = await this.transport(url, { method: body ? 'POST' : 'GET', redirect: 'error', signal: signal || AbortSignal.timeout(60000), headers: { Authorization: this.bearer ? `Bearer ${this.token}` : `Basic ${Buffer.from(':' + this.token).toString('base64')}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
    catch (e) { if (signal?.aborted) throw new Error('Cancelled.'); throw new Error('Could not reach Azure DevOps. Check your connection and organization.'); }
    if (!response.ok) {
      if (response.status === 401) throw new Error('Sign-in expired or token is invalid. Reconnect.');
      if (response.status === 403) throw new Error('Azure DevOps denied access. Check project permissions and token scopes.');
      if (response.status === 409 || response.status === 412) throw new Error('Destination changed or package version exists. Refresh and prepare again.');
      if (response.status === 404) throw new Error('Destination not found or unavailable to this account.');
      throw new Error(`Azure DevOps returned HTTP ${response.status}. No automatic retry was made.`);
    }
    if (!(response.headers.get('content-type') || '').includes('application/json')) throw new Error('Azure DevOps returned a sign-in page instead of data. Reconnect.');
    return response.json();
  }
  async currentIdentity(signal) {
    return identityFromConnection(await this.request('dev', '', 'connectionData', {apiVersion:null, query:{connectOptions:1},signal}));
  }
  async projects() {
    let result = [], skip = 0;
    for (;;) {
      const data = await this.request('dev', '', 'projects', { query: { '$top': 100, '$skip': skip } });
      result.push(...data.value.map(p => ({ id: p.id, name: p.name })));
      if (data.value.length < 100) return sortNamed(result);
      skip += 100;
    }
  }
  async repos(project) {
    const data = await this.request('dev', project, 'git/repositories');
    return sortNamed(data.value.map(r => ({ id: r.id, name: r.name, defaultBranch: (r.defaultBranch || 'refs/heads/main').replace('refs/heads/', '') })));
  }
  async branches(project, repo) {
    const result = await this.request('dev', project, `git/repositories/${enc(repo)}/refs`, { query: { filter: 'heads/' } });
    return sortNamed(result.value.map(r => ({ name: r.name.replace('refs/heads/', ''), objectId: r.objectId })));
  }
  async items(project, repo, branch, folder = '/', recursive = false, signal) {
    try {
      const result = await this.request('dev', project, `git/repositories/${enc(repo)}/items`, { query: { scopePath: remotePath(folder), recursionLevel: recursive ? 'Full' : 'OneLevel', 'versionDescriptor.version': branch, 'versionDescriptor.versionType': 'branch', includeContentMetadata: true }, signal });
      return sortNamed(result.value.map(i => ({ path: i.path, name: i.path.split('/').pop(), directory: Boolean(i.isFolder), objectId: i.objectId })), true);
    } catch (e) { throw e; }
  }
  async head(project, repo, branch, signal) {
    const result = await this.request('dev', project, `git/repositories/${enc(repo)}/refs`, { query: { filter: 'heads/' + branch }, signal });
    const found = result.value.find(r => r.name === 'refs/heads/' + branch);
    if (found) return found.objectId;
    if (result.value.length) throw new Error('The selected branch no longer exists. Refresh.');
    const all = await this.branches(project, repo);
    if (all.length) throw new Error('The selected branch no longer exists. Refresh.');
    return ZERO;
  }
  async push(plan, files, root, signal, progress) {
    const actor = commitIdentity(plan.actor);
    const changes = [];
    let done = 0;
    for (const f of files) {
      checkCancelled(signal);
      const content = await readUnchanged(f, root);
      changes.push({ changeType: plan.existing.includes(f.destination) ? 'edit' : 'add', item: { path: f.destination }, newContent: { content: content.toString('base64'), contentType: 'base64encoded' } });
      done += f.size; progress({ phase: 'preparing', bytes: done, total: plan.bytes, message: `Reading ${f.relative}` });
    }
    checkCancelled(signal);
    progress({ phase: 'uploading', bytes: plan.bytes, total: plan.bytes, message: 'Sending one atomic commit to Azure DevOps…' });
    // Keep the response attached to this request. A cancelled/lost response can still mean the server accepted the commit.
    const result = await this.request('dev', plan.project, `git/repositories/${enc(plan.repo)}/pushes`, { body: { refUpdates: [{ name: 'refs/heads/' + plan.branch, oldObjectId: plan.head }], commits: [{ comment: plan.message, author:{name:actor.name,email:actor.email},committer:{name:actor.name,email:actor.email},changes }] }, signal });
    if (result.refUpdates?.some(r => r.success === false || (r.updateStatus && r.updateStatus !== 'succeeded'))) throw new Error('Azure DevOps rejected the branch update. Refresh the destination.');
    return { commit: result.commits?.[0]?.commitId, pushId: result.pushId };
  }
  async feeds(project) {
    const data = await this.request('feeds', project, 'packaging/feeds');
    return sortNamed(data.value.map(f => ({ id: f.id, name: f.name, project: f.project?.name || '' })));
  }
  async packages(project, feed) {
    const data = await this.request('feeds', project, `packaging/feeds/${enc(feed)}/packages`, { query: { protocolType: 'upack', '$top': 100, includeAllVersions: false } });
    return sortNamed(data.value.map(p => ({ id: p.id, name: p.name, version: p.versions?.[0]?.version || '' })));
  }
}

function runAz(args, { token, signal, onLine } = {}) {
  return new Promise((resolve, reject) => {
    // Arguments are JSON in the child environment, never interpolated into shell code.
    const windows = process.platform === 'win32';
    const script = "$ErrorActionPreference='Stop'; $a = @(ConvertFrom-Json -InputObject $env:DEX_AZ_ARGS); $az = (Get-Command az -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source; if ([IO.Path]::GetExtension($az) -eq '.cmd') { $python = Join-Path (Split-Path (Split-Path $az -Parent) -Parent) 'python.exe'; if (!(Test-Path -LiteralPath $python)) { throw 'Azure CLI Python runtime was not found. Install the official Azure CLI for Windows.' }; & $python -IBm azure.cli @a } else { & $az @a }; if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }";
    const executable = windows ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'az';
    const child = spawn(executable, windows ? ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script] : args, { windowsHide: true, shell: false, env: { ...process.env, DEX_AZ_ARGS: JSON.stringify(args), ...(token ? { AZURE_DEVOPS_EXT_PAT: token } : {}), AZURE_EXTENSION_USE_DYNAMIC_INSTALL: 'no', AZURE_CORE_COLLECT_TELEMETRY: 'no' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '', errors = '';
    const stdoutLines=lineOutput(onLine,[token]),stderrLines=lineOutput(onLine,[token]);
    const capture = (chunk, error) => {
      const clean = chunk.toString().split(token || '\0').join(token ? '[redacted]' : '\0');
      if (error) errors = (errors + clean).slice(-16000); else output = (output + clean).slice(-100000);
      if(onLine)(error?stderrLines:stdoutLines).write(chunk);
    };
    child.stdout.on('data', c => capture(c, false)); child.stderr.on('data', c => capture(c, true));
    const cancel = () => {
      if (windows) spawn('taskkill.exe', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      else child.kill('SIGTERM');
    };
    signal?.addEventListener('abort', cancel, { once: true });
    child.once('error', () => { signal?.removeEventListener('abort', cancel); reject(new Error('Azure CLI could not start. Install Azure CLI and its azure-devops extension, then restart the app.')); });
    child.once('close', code => {
      stdoutLines.flush(); stderrLines.flush();
      signal?.removeEventListener('abort', cancel);
      if (signal?.aborted) reject(new Error('Cancelled. Refresh the destination before retrying.'));
      else if (code !== 0) reject(new Error(redactDiagnostics((errors || output || 'Azure CLI failed.').slice(-2000),[token])));
      else resolve(output);
    });
    if (signal?.aborted) cancel();
  });
}
function packageIdentity(name, version) {
  if (!/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(name)) throw new Error('Package name must be lowercase letters/numbers, separated by a single dash, dot or underscore.');
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9a-z-]+(?:\.[0-9a-z-]+)*)?$/.test(version)) throw new Error('Use a version such as 1.0.0 or 1.0.0-beta.1.');
  if (version.length >= 128 || version.split('-')[0].split('.').some(n => Number(n) > 2147483647)) throw new Error('Version components must not exceed 2147483647 and the version must be shorter than 128 characters.');
  const prerelease = version.indexOf('-') < 0 ? [] : version.slice(version.indexOf('-') + 1).split('.');
  if (prerelease.some(s => /^\d+$/.test(s) && s.length > 1 && s.startsWith('0'))) throw new Error('Numeric prerelease components must not have leading zeroes.');
}
module.exports = { AzureClient, organization, remotePath, inside, scanSelection, readUnchanged, runAz, packageIdentity, sortNamed, ZERO, id: () => crypto.randomUUID() };
