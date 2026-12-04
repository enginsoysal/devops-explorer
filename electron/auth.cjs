const { organization, runAz } = require('./core.cjs');
const RESOURCE = '499b84ac-1321-427f-aa17-267ca6975798';
async function discoverTenant(org, transport = fetch) {
  const response = await transport(`https://dev.azure.com/${encodeURIComponent(organization(org))}/_apis/connectionData?api-version=7.1`, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
  const tenant = response.headers.get('x-vss-resourcetenant') || (response.headers.get('www-authenticate') || '').match(/authorization_uri=https:\/\/login\.(?:microsoftonline|windows)\.(?:com|net)\/([a-f0-9-]{36})/i)?.[1];
  return tenant && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(tenant) ? tenant : '';
}
async function cliCredential(org, { interactive = false, tenant = '', transport = fetch, az = runAz, signal } = {}) {
  if (tenant && !/^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$/.test(tenant)) throw new Error('Enter a valid tenant ID or domain.');
  tenant = tenant || await discoverTenant(org, transport);
  if (!tenant) throw new Error('Could not detect the organization tenant. Enter its tenant ID/domain, or use an organization-scoped PAT.');
  if (interactive) await az(['login', '--tenant', tenant, '--allow-no-subscriptions', '--output', 'none'], { signal });
  let credentials;
  try { credentials = JSON.parse(await az(['account', 'get-access-token', '--tenant', tenant, '--resource', RESOURCE, '--output', 'json'], { signal })); }
  catch {
    // A cached account for another tenant can be selected globally. Try profiles for this tenant without changing the default account.
    try {
      const profiles=JSON.parse(await az(['account','list','--all','--output','json'],{signal}));
      for (const profile of profiles.filter(p=>String(p.tenantId).toLowerCase()===tenant.toLowerCase())) {
        try { credentials=JSON.parse(await az(['account','get-access-token','--subscription',profile.id,'--resource',RESOURCE,'--output','json'],{signal})); if(credentials.accessToken)break; } catch {}
      }
    } catch {}
    if(!credentials?.accessToken)throw new Error('No usable Microsoft sign-in for this organization tenant. Choose "Sign in / switch Microsoft account", complete the Microsoft sign-in, and use an account that belongs to this organization. A PAT is also available.');
  }
  if (!credentials.accessToken) throw new Error('Microsoft sign-in did not return an access token.');
  return { token: credentials.accessToken, tenant };
}
module.exports = { discoverTenant, cliCredential };
