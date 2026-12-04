export function browserApi(): any {
  const key = window.location.hash.slice(1) || sessionStorage.getItem('devops-explorer-session');
  if (!key || !/^[0-9a-f]{64}$/.test(key) || window.location.hostname !== '127.0.0.1') return undefined;
  sessionStorage.setItem('devops-explorer-session', key);
  history.replaceState(null, '', window.location.pathname);
  async function invoke(method: string, ...args: any[]) {
    const response = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ method, args }) });
    if (!response.ok) throw new Error('Local app connection failed. Restart DevOps Explorer browser mode.');
    return response.json();
  }
  const api: any = Object.fromEntries(['transfer-copy','transfer-logs','updates-check','updates-open','info','quit','local-choose','local-list','connect','disconnect','repos','branches','remote-list','feeds','packages','prepare','upload','cancel'].map(name => [name, (...args: any[]) => invoke(name, ...args)]));
  api.onProgress = (callback: (data: any) => void) => {
    let active = true;
    const timer = window.setInterval(async () => { try { const r = await invoke('web-progress'); if (active && r.data) callback(r.data); } catch { /* The next user operation shows a connection error. */ } }, 700);
    return () => { active = false; clearInterval(timer); };
  };
  return api;
}
