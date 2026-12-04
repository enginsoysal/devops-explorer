const RELEASES_URL = 'https://github.com/enginsoysal/devops-explorer/releases/latest';
function parseVersion(value) {
  const match = String(value).match(/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match || match.slice(1,4).some(n => !Number.isSafeInteger(Number(n))) || (match[4] && match[4].split('.').some(p=>!p || /^0\d+$/.test(p))) || (String(value).includes('+') && String(value).split('+')[1].split('.').some(p=>!p))) throw new Error('Release version is not a supported semantic version.');
  return { numbers: match.slice(1,4).map(Number), pre: match[4]?.split('.') || [] };
}
function compareVersions(a, b) {
  a = parseVersion(a); b = parseVersion(b);
  for (let i=0;i<3;i++) if (a.numbers[i] !== b.numbers[i]) return a.numbers[i] > b.numbers[i] ? 1 : -1;
  if (!a.pre.length || !b.pre.length) return a.pre.length === b.pre.length ? 0 : a.pre.length ? -1 : 1;
  for (let i=0;i<Math.max(a.pre.length,b.pre.length);i++) {
    const x=a.pre[i], y=b.pre[i]; if (x===y) continue;
    if (x===undefined || y===undefined) return x===undefined ? -1 : 1;
    const xn=/^\d+$/.test(x),yn=/^\d+$/.test(y);
    if(xn&&yn)return BigInt(x)>BigInt(y)?1:-1;
    if(xn!==yn)return xn?-1:1;
    return x>y?1:-1;
  }
  return 0;
}
async function checkForUpdates(currentVersion, transport = fetch) {
  parseVersion(currentVersion);
  let response;
  try { response=await transport('https://api.github.com/repos/enginsoysal/devops-explorer/releases/latest', {redirect:'error',signal:AbortSignal.timeout(20000),headers:{Accept:'application/vnd.github+json','User-Agent':'DevOps-Explorer/'+currentVersion,'X-GitHub-Api-Version':'2022-11-28'}}); }
  catch { throw new Error('Could not reach GitHub. Check your connection or open the releases page manually.'); }
  if (response.status===404) return {currentVersion,latestVersion:null,available:false,url:RELEASES_URL};
  if (!response.ok) throw new Error(response.status===403||response.status===429?'GitHub temporarily refused the update check. Try again later.':`GitHub returned HTTP ${response.status}. Try again later.`);
  const release=await response.json();
  if(release.draft||release.prerelease)throw new Error('GitHub did not return a stable public release.');
  const latestVersion=String(release.tag_name||'').replace(/^v/,'');
  if(parseVersion(latestVersion).pre.length)throw new Error('GitHub did not return a stable public release.');
  return {currentVersion,latestVersion,available:compareVersions(latestVersion,currentVersion)>0,url:'https://github.com/enginsoysal/devops-explorer/releases/tag/'+encodeURIComponent(release.tag_name)};
}
module.exports = { RELEASES_URL, parseVersion, compareVersions, checkForUpdates };
