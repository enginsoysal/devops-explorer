const actor={id:'synthetic-user',name:'Example Uploader',email:'uploader@example.invalid'};
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { AzureClient, organization, remotePath, inside, scanSelection, readUnchanged, packageIdentity, ZERO } = require('../electron/core.cjs');

test('organization parsing never sends credentials to a supplied host', () => {
  assert.equal(organization('https://dev.azure.com/ProSysTech/project'), 'ProSysTech');
  assert.equal(organization('https://example.visualstudio.com/'), 'example');
  for (const value of ['https://evil.example/org', '../other', 'https://dev.azure.com.evil.example/org', 'foo/bar', 'https://user:pass@evil.example/org']) assert.throws(() => organization(value));
});
test('remote paths preserve nested folders and reject traversal', () => {
  assert.equal(remotePath('apps\\test//file.bin'), '/apps/test/file.bin');
  for (const value of ['/apps/../secret', '/./file', '/file\0name', '/file\nname']) assert.throws(() => remotePath(value));
  assert.equal(inside(path.resolve('root'), path.resolve('root-other/file')), false);
});
test('scanning preserves binary files, excludes Git metadata, and detects edits', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dex-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'App', '.git'), { recursive: true });
  await fs.writeFile(path.join(root, 'App', '.git', 'config'), 'private');
  await fs.writeFile(path.join(root, 'App', 'package.bin'), Buffer.from([0,255,1,128]));
  const scan = await scanSelection(root, ['App']);
  assert.equal(scan.files.length, 1); assert.equal(scan.bytes, 4); assert.equal(scan.files[0].relative, 'App/package.bin'); assert.equal(scan.skipped.length, 1);
  assert.deepEqual(await readUnchanged(scan.files[0], root), Buffer.from([0,255,1,128]));
  await fs.writeFile(scan.files[0].full, 'changed');
  await assert.rejects(() => readUnchanged(scan.files[0], root), /changed/);
  await assert.rejects(() => scanSelection(root, ['..']), /Invalid/);
});
test('scanning cannot follow a junction out of the selected root', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dex-links-'));
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'dex-outside-'));
  t.after(async () => { await fs.rm(root, { recursive: true, force: true }); await fs.rm(outside, { recursive: true, force: true }); });
  await fs.writeFile(path.join(outside, 'secret.txt'), 'not uploadable');
  await fs.symlink(outside, path.join(root, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  const scan = await scanSelection(root, ['linked']);
  assert.equal(scan.files.length, 0); assert.equal(scan.skipped.length, 1);
});
test('API targets official Azure hosts, encodes projects, and refuses redirects', async () => {
  const calls = [];
  const client = new AzureClient('ProSysTech', 'test-token', false, async (url, options) => {
    calls.push({url, options}); return new Response(JSON.stringify({ value: [] }), { headers: { 'Content-Type': 'application/json' } });
  });
  await client.repos('Project with spaces'); await client.feeds('Project with spaces');
  assert.equal(calls[0].url.hostname, 'dev.azure.com'); assert.equal(calls[1].url.hostname, 'feeds.dev.azure.com');
  assert.ok(calls[0].url.pathname.includes('Project%20with%20spaces'));
  assert.equal(calls[0].options.redirect, 'error');
  assert.equal(calls[0].options.headers.Authorization, 'Basic ' + Buffer.from(':test-token').toString('base64'));
});
test('server permission failures produce useful errors without response data', async () => {
  for (const [status, pattern] of [[401,/Reconnect/],[403,/permissions/],[409,/changed/]]) {
    const client = new AzureClient('org', 'private', false, async () => new Response('private response text', { status }));
    await assert.rejects(() => client.projects(), pattern);
  }
});
test('binary upload is one commit with optimistic branch concurrency', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dex-push-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.writeFile(path.join(root, 'data.bin'), Buffer.from([0,255,127]));
  const { files, bytes } = await scanSelection(root, ['data.bin']); files[0].destination = '/apps/data.bin';
  let payload;
  const client = new AzureClient('org', 'private', false, async (_url, options) => { payload=JSON.parse(options.body); return new Response(JSON.stringify({ pushId: 1, commits: [{commitId:'abc'}] }), { headers: {'Content-Type':'application/json'} }); });
  const result = await client.push({actor,project:'p',repo:'r',branch:'main',head:ZERO,existing:[],bytes,message:'test'}, files, root, undefined, () => {});
  assert.deepEqual(payload.commits[0].author,{name:actor.name,email:actor.email});assert.deepEqual(payload.commits[0].committer,payload.commits[0].author);
  assert.equal(result.commit, 'abc'); assert.equal(payload.refUpdates[0].oldObjectId, ZERO); assert.equal(payload.commits.length, 1);
  assert.deepEqual(Buffer.from(payload.commits[0].changes[0].newContent.content, 'base64'), Buffer.from([0,255,127]));
});
test('package identity rejects shell-looking names and invalid versions', () => {
  packageIdentity('my-app', '1.0.0-beta.1');
  for (const pair of [['App','1.0.0'],['x;exit','1.0.0'],['app','1.0.0+build'],['app','01.0.0'],['app','$(command)'],['app','0.1.2147483648'],['app','1.0.0-beta.01']]) assert.throws(() => packageIdentity(...pair));
});
