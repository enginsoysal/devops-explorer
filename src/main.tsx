import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownUp, ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronRight, Cloud, File, Folder, FolderOpen, GitBranch as Github, HardDrive, Info, LoaderCircle, LockKeyhole, Plug, RefreshCw, Search, ShieldCheck, Upload, X } from 'lucide-react';
import './styles.css';
import packageInfo from '../package.json';
import { browserApi } from './web-api';
const APP_VERSION = packageInfo.version;

type Entry = { name: string; directory: boolean; size?: number | null; path?: string; version?: string };
type Local = { path: string; root: string; entries: Entry[] };
type Project = { id: string; name: string };
type Repo = Project & { defaultBranch: string };
type Feed = Project & { project: string };
type Actor = { id: string; name: string; email: string };
type Update = { currentVersion: string; latestVersion: string | null; available: boolean; url: string };
type Plan = { id: string; actor: Actor; count: number; bytes: number; overwrites: number; skipped: string[]; lfsCount: number; uploadMethod?: string; files: { name: string; size: number; overwrite: boolean }[]; destination: string };
type Progress = { transferId: string; phase: string; bytes: number; total: number; message: string };
type Api = Record<string, (...args: any[]) => Promise<any>> & { onProgress: (callback: (p: Progress) => void) => (() => void) };
declare global { interface Window { devopsExplorer?: Api } }
const api: Api | undefined = window.devopsExplorer || browserApi();
async function call(name: string, ...args: any[]) {
  if (!api) throw new Error('Open the Windows app to connect and upload. This browser view is a layout preview.');
  const result = await api[name](...args);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}
function bytes(n: number) { if (!n) return '0 B'; const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), 4); return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${['B', 'KiB', 'MiB', 'GiB', 'TiB'][i]}`; }
const listOrder = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const parent = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/';

function VerboseDetails({id}: {id: string}) {
  const [open,setOpen]=useState(false), [lines,setLines]=useState<string[]>([]), [error,setError]=useState('');
  const cursor=useRef(0), logView=useRef<HTMLPreElement>(null);
  const [following,setFollowing]=useState(true),[copyState,setCopyState]=useState('');
  useEffect(()=>{if(open && following && logView.current)logView.current.scrollTop=logView.current.scrollHeight;},[lines,open,following]);
  async function copyLogs(){
    try{await call('transfer-copy',{id});setCopyState('Copied');
    }catch{setCopyState('Could not copy. Select the log text and copy it manually.');}
  }
  useEffect(() => {
    if(!open)return;
    let active=true, fetching=false;
    const refresh=async()=>{
      if(fetching)return;fetching=true;
      try {
        const data=await call('transfer-logs',{id,after:cursor.current});
        if(active){cursor.current=data.cursor;setLines(previous=>[...previous,...data.entries.map((entry: {time: string; text: string})=>'['+entry.time+'] '+entry.text)]);setError('');}
      } catch(e){if(active)setError((e as Error).message);} finally{fetching=false;}
    };
    void refresh();const timer=window.setInterval(refresh,700);
    return ()=>{active=false;clearInterval(timer);};
  },[id,open]);
  return <details className="verbose-details" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Verbose details</summary>{open && <><p>Session only · May contain file paths and account details. Review before sharing.</p><div className="log-actions"><button className="secondary small" onClick={()=>void copyLogs()}>Copy logs</button><label><input type="checkbox" checked={following} onChange={e=>setFollowing(e.target.checked)}/> Auto-scroll</label><span role="status">{copyState}</span></div><pre ref={logView} tabIndex={0} aria-label="Transfer diagnostic log">{lines.length?lines.join('\n'):'Waiting for transfer details…'}</pre>{error && <p role="alert">{error}</p>}</>}</details>;
}

function App() {
  const [local, setLocal] = useState<Local>({ path: '', root: '', entries: [] });
  const [selection, setSelection] = useState<string[]>([]), [filter, setFilter] = useState('');
  const [connected, setConnected] = useState(false), [org, setOrg] = useState('');
  const [actor,setActor]=useState<Actor | null>(null);
  const [update,setUpdate]=useState<Update | null>(null),[checkingUpdate,setCheckingUpdate]=useState(false),[updateError,setUpdateError]=useState('');
  async function checkUpdates(){setCheckingUpdate(true);setUpdate(null);setUpdateError('');try{setUpdate(await call('updates-check'));}catch(e){setUpdateError((e as Error).message);}finally{setCheckingUpdate(false);}}
  const [auth, setAuth] = useState('cli'), [pat, setPat] = useState('');
  const [tenant, setTenant] = useState('');
  const [projects, setProjects] = useState<Project[]>([]), [project, setProject] = useState('');
  const [repos, setRepos] = useState<Repo[]>([]), [repo, setRepo] = useState('');
  const [branches, setBranches] = useState<string[]>([]), [branch, setBranch] = useState('main');
  const [feeds, setFeeds] = useState<Feed[]>([]), [feed, setFeed] = useState('');
  const [mode, setMode] = useState('repos'), [remote, setRemote] = useState<Entry[]>([]), [remoteFolder, setRemoteFolder] = useState('/');
  const [packageName, setPackageName] = useState(''), [version, setVersion] = useState('1.0.0');
  const [message, setMessage] = useState('Upload files with DevOps Explorer');
  const [pending, setPending] = useState(false), [operation, setOperation] = useState(''), [error, setError] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null), [overwrite, setOverwrite] = useState(false);
  const [allowLfs, setAllowLfs] = useState(false);
  const [useLfs, setUseLfs] = useState(true);
  const [progress, setProgress] = useState<Progress | null>(null), [history, setHistory] = useState<{id: string; name: string; status: string; detail: string}[]>([]);
  const [about, setAbout] = useState(false), [stopped, setStopped] = useState(false);
  const webMode = Boolean(api && !window.devopsExplorer);
  useEffect(() => api?.onProgress(p => setProgress(p)), []);
  const run = async (label: string, fn: () => Promise<void>) => { setError(''); setPending(true); setOperation(label); try { await fn(); } catch (e) { setError((e as Error).message); } finally { setPending(false); setOperation(''); } };
  async function connect() {
    await run('Connecting', async () => {
      const data = await call('connect', { organization: org, auth, token: pat, tenant });
      setActor(data.actor); setPat(''); setOrg(data.organization); setProjects(data.projects); setConnected(true);
    });
  }
  async function choose() { await run('Opening folder', async () => { const data = await call('local-choose'); if (data) { setLocal(data); setSelection([]); setFilter(''); } }); }
  async function localNavigate(p: string) { await run('Reading folder', async () => { setLocal(await call('local-list', p)); setSelection([]); setFilter(''); }); }
  async function changeProject(value: string) {
    setProject(value); setRepos([]); setRepo(''); setBranches([]); setFeeds([]); setFeed(''); setRemote([]); setRemoteFolder('/');
    if (!value) return;
    await run('Loading destinations', async () => {
      if (mode === 'repos') setRepos(await call('repos', value)); else setFeeds(await call('feeds', value));
    });
  }
  async function changeMode(value: string) {
    setMode(value); setProject(''); setRepo(''); setFeed(''); setRemote([]); setRemoteFolder('/'); setBranches([]); setRepos([]); setFeeds([]);
  }
  async function browse(p = remoteFolder, b = branch, r = repo) {
    if (!r || !project) return;
    const data = await call('remote-list', { project, repo: r, branch: b, path: p });
    setRemote(data); setRemoteFolder(p);
  }
  async function chooseRepo(value: string) {
    setRepo(value); setRemote([]); setRemoteFolder('/');
    if (!value) return;
    await run('Loading repository', async () => {
      const found = await call('branches', project, value);
      const def = repos.find(r => r.id === value)?.defaultBranch || 'main';
      const next = found.some((b: {name: string}) => b.name === def) ? def : found[0]?.name || def;
      setBranches(found.length ? found.map((b: {name: string}) => b.name) : [next]); setBranch(next); await browse('/', next, value);
    });
  }
  async function chooseFeed(value: string) {
    setFeed(value); setRemote([]);
    if (!value) return;
    await run('Loading packages', async () => {
      const f = feeds.find(f => f.id === value);
      setRemote((await call('packages', f?.project || '', value)).map((p: any) => ({ name: p.name, version: p.version, directory: false })));
    });
  }
  async function refreshRemote() { if (mode === 'repos') await browse(); else if (feed) { const f = feeds.find(f => f.id === feed); setRemote((await call('packages', f?.project || '', feed)).map((p: any) => ({ name: p.name, version: p.version, directory: false }))); } }
  async function prepare() {
    await run('Preparing upload', async () => {
      setProgress(null); setOverwrite(false); setAllowLfs(false); setUseLfs(true);
      const f = feeds.find(f => f.id === feed);
      setPlan(await call('prepare', { names: selection, mode, project, repo, branch, path: remoteFolder, message, feed, feedProject: f?.project || '', packageName, version }));
    });
  }
  async function upload() {
    if (!plan) return;
    const snapshot = plan; setPlan(null);
    await run('Uploading', async () => {
      try {
        const result = await call('upload', { id: snapshot.id, allowOverwrite: overwrite, allowLfs, useLfs });
        setHistory(h => [{ id:snapshot.id, name: `${snapshot.count} files · ${bytes(snapshot.bytes)}`, status: 'complete', detail: result.noChanges ? 'Already up to date' : result.commit ? `Commit ${result.commit.slice(0, 8)}` : `${result.package} @ ${result.version}` }, ...h]);
        setSelection([]);
        try { await refreshRemote(); } catch { setError('Upload succeeded, but refreshing the destination failed. Refresh manually.'); }
      } catch (e) {
        setHistory(h => [{ id:snapshot.id, name: `${snapshot.count} files · ${bytes(snapshot.bytes)}`, status: 'error', detail: 'Refresh destination before retrying' }, ...h]); throw e;
      }
    });
  }
  const toggle = (name: string) => setSelection(s => s.includes(name) ? s.filter(n => n !== name) : [...s, name]);
  const visible = local.entries.filter(e => e.name.toLowerCase().includes(filter.toLowerCase()));
  const ready = connected && selection.length > 0 && project && (mode === 'repos' ? repo && branch : feed && packageName && version);
  const destinationName = mode === 'repos' ? repos.find(r => r.id === repo)?.name : feeds.find(f => f.id === feed)?.name;
  if (stopped) return <div className="empty" style={{minHeight:'100vh'}}><ShieldCheck size={42}/><h2>DevOps Explorer has stopped.</h2><p>The local server is closed. You can close this browser tab.</p></div>;
  return <div className="app-shell">
    <aside className="rail"><div className="brand-mark"><ArrowDownUp size={23}/></div><button className="rail-button active" aria-label="File transfers"><FolderOpen size={22}/></button><button className="rail-button" onClick={() => setAbout(true)} aria-label="About DevOps Explorer"><Info size={21}/></button><div className="rail-spacer"/></aside>
    <main>
      <header className="topbar"><div><div className="eyebrow">YOUR FILES. YOUR DESTINATION.</div><h1>DevOps Explorer <span className="version">v{APP_VERSION}</span></h1></div><div className="top-meta"><span><ShieldCheck size={16}/> Open source · MIT</span><button className="text-button" onClick={() => setAbout(true)}><Info size={16}/> About</button></div></header>
      <section className="intro"><div><h2>A direct route to Azure DevOps.</h2><p>Choose your files, pick a destination, and send them on their way.</p></div><span className={'connection-pill ' + (connected ? 'online' : '')}><span/>{connected ? `Connected to ${org}` : 'Not connected'}</span></section>
      {webMode && <div className="notice"><ShieldCheck size={18}/><span style={{flex:1}}>Local browser mode · Runs on this computer only. Use Stop app before closing this tab.</span><button className="secondary small" disabled={pending} onClick={() => void run('Stopping', async () => { await call('quit'); setStopped(true); })}>Stop app</button></div>}
      {pending && auth === 'login' && !connected && <div className="notice"><Info size={18}/><span>Complete the Microsoft sign-in window using the work account for this organization. MFA and your organization’s access policies still apply.</span></div>}{!api && <div className="notice"><Info size={18}/><span>Browser preview. Use the Windows application to browse your computer and upload files.</span></div>}
      {error && <div className="alert" role="alert"><Info size={18}/><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><X size={17}/></button></div>}
      {!connected && <section className="connect-card"><div className="connect-icon"><Cloud size={24}/></div><div className="connect-heading"><h3>Connect your workspace</h3><p>Your credentials stay on this computer, in memory for this session.</p></div><form onSubmit={e => { e.preventDefault(); void connect(); }} className="connection-form"><label>Organization<input value={org} onChange={e => setOrg(e.target.value)} placeholder="Organization or Azure DevOps URL" required disabled={pending}/></label><label>Sign-in method<select value={auth} onChange={e => setAuth(e.target.value)} disabled={pending}><option value="cli">Existing Azure CLI sign-in</option><option value="pat">Personal Access Token</option><option value="login">Sign in / switch Microsoft account</option></select></label>{auth !== 'pat' && <label>Tenant (optional)<input value={tenant} onChange={e => setTenant(e.target.value)} placeholder="Auto-detected from organization" disabled={pending}/></label>}{auth === 'pat' && <label>Access token<input type="password" autoComplete="off" value={pat} onChange={e => setPat(e.target.value)} placeholder="Session only" required disabled={pending}/></label>}<button className="primary" disabled={pending || !api} type="submit">{pending ? <LoaderCircle className="spin" size={17}/> : <Plug size={17}/>} Connect</button></form></section>}
      {connected && actor && <p className="signed-in">Signed in as <strong>{actor.name}</strong> · {actor.email}</p>}
      <div className="workspace">
        <section className="pane local-pane"><div className="pane-title"><div className="pane-icon"><HardDrive size={19}/></div><div><h3>Local files</h3><p>Your computer</p></div><button className="secondary small" onClick={choose} disabled={pending || !api}><FolderOpen size={16}/> Choose folder</button></div>
          <div className="pathbar"><button aria-label="Go to parent local folder" disabled={pending || !local.path || local.path === local.root} onClick={() => { const sep = local.path.includes('\\') ? '\\' : '/'; void localNavigate(local.path.slice(0, local.path.lastIndexOf(sep))); }}><ArrowLeft size={16}/></button><span title={local.path}>{local.path || 'No folder selected'}</span><button aria-label="Refresh local files" disabled={pending || !local.path} onClick={() => void localNavigate(local.path)}><RefreshCw size={15}/></button></div>
          <div className="list-tools"><label className="search"><Search size={16}/><input aria-label="Filter local files" placeholder="Filter files and folders…" value={filter} onChange={e => setFilter(e.target.value)}/></label><span>{selection.length} selected</span></div>
          <div className="file-list"><div className="table-head"><input aria-label="Select all visible local files" type="checkbox" disabled={pending || !visible.length} checked={visible.length > 0 && visible.every(e => selection.includes(e.name))} onChange={e => setSelection(e.target.checked ? [...new Set([...selection, ...visible.map(e => e.name)])] : selection.filter(n => !visible.some(e => e.name === n)))}/><span>Name</span><span>Size</span></div>
          {!local.path ? <div className="empty"><div className="empty-icon"><FolderOpen size={34}/></div><h4>Start with a local folder</h4><p>Choose the folder containing the files<br/>you want to upload.</p><button className="secondary" disabled={pending || !api} onClick={choose}>Choose folder <ArrowRight size={16}/></button></div> : !visible.length ? <div className="empty"><Folder size={30}/><p>{filter ? 'No matching files.' : 'This folder is empty.'}</p></div> : visible.map(e => <div key={e.name} className={'file-row ' + (selection.includes(e.name) ? 'selected' : '')}><input aria-label={`Select ${e.name}`} type="checkbox" checked={selection.includes(e.name)} disabled={pending} onChange={() => toggle(e.name)}/><button className="file-name" title={e.name} disabled={pending} onClick={() => e.directory ? void localNavigate(local.path + (local.path.includes('\\') ? '\\' : '/') + e.name) : toggle(e.name)}>{e.directory ? <Folder size={19} className="folder"/> : <File size={18} className="file"/>}<span>{e.name}</span>{e.directory && <ChevronRight size={14}/>}</button><span className="file-size">{e.directory ? '—' : bytes(e.size || 0)}</span></div>)}</div>
          <footer className="pane-footer"><span>{local.entries.length} items</span><span>Files stay local until you upload</span></footer>
        </section>
        <div className="transfer-gutter"><div><ArrowRight size={20}/></div></div>
        <section className="pane remote-pane"><div className="pane-title"><div className="pane-icon azure"><Cloud size={20}/></div><div><h3>Azure DevOps</h3><p>{connected ? org : 'Your remote workspace'}</p></div>{connected && <button className="text-button small" disabled={pending} onClick={() => void run('Disconnecting', async () => { await call('disconnect'); setConnected(false); setActor(null); setProject(''); setRepo(''); setFeed(''); setRemote([]); })}>Disconnect</button>}</div>
          <div className="mode-tabs"><button disabled={pending} className={mode === 'repos' ? 'chosen' : ''} onClick={() => void changeMode('repos')}>Repositories</button><button disabled={pending} className={mode === 'artifacts' ? 'chosen' : ''} onClick={() => void changeMode('artifacts')}>Artifacts packages</button></div>
          <div className="destination-fields"><label>Project<select value={project} disabled={!connected || pending} onChange={e => void changeProject(e.target.value)}><option value="">Select a project</option>{projects.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}</select></label><label>{mode === 'repos' ? 'Repository' : 'Feed'}<select disabled={!project || pending} value={mode === 'repos' ? repo : feed} onChange={e => mode === 'repos' ? void chooseRepo(e.target.value) : void chooseFeed(e.target.value)}><option value="">{mode === 'repos' ? 'Select a repository' : 'Select a feed'}</option>{(mode === 'repos' ? repos : feeds).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label></div>
          {mode === 'repos' ? <div className="branch-row"><label>Branch<select value={branch} disabled={!repo || pending} onChange={e => { const b=e.target.value; setBranch(b); void run('Loading branch', () => browse('/', b)); }}>{branches.map(b => <option key={b}>{b}</option>)}{!branches.length && <option>main</option>}</select></label></div> : <div className="package-fields"><label>Package name<input placeholder="my-application" value={packageName} disabled={pending} onChange={e => setPackageName(e.target.value)}/></label><label>New version<input value={version} disabled={pending} onChange={e => setVersion(e.target.value)}/></label></div>}
          <div className="pathbar"><button aria-label="Go to parent remote folder" disabled={pending || mode !== 'repos' || remoteFolder === '/'} onClick={() => void run('Loading folder', () => browse(parent(remoteFolder)))}><ArrowLeft size={16}/></button><span>{mode === 'repos' ? remoteFolder : 'Universal Packages · latest 100'}</span><button aria-label="Refresh remote files" disabled={pending || !(repo || feed)} onClick={() => void run('Refreshing', refreshRemote)}><RefreshCw size={15}/></button></div>
          <div className="file-list remote-list"><div className="table-head remote-head"><span>Name</span><span>{mode === 'repos' ? 'Type' : 'Latest version'}</span></div>{!connected || !(repo || feed) ? <div className="empty"><div className="empty-icon"><Cloud size={34}/></div><h4>{connected ? 'Choose your destination' : 'Your destination starts here'}</h4><p>{connected ? 'Select a project and destination above.' : 'Connect to Azure DevOps to browse\nyour projects and files.'}</p></div> : !remote.length ? <div className="empty"><FolderOpen size={32}/><h4>Ready for your first upload</h4><p>This destination is empty.</p></div> : remote.map(e => <div className="file-row remote-row" key={e.path || e.name}><button className="file-name" disabled={pending || !e.directory} onClick={() => e.path && void run('Loading folder', () => browse(e.path!))}>{e.directory ? <Folder size={19} className="folder"/> : <File size={18} className="file"/>}<span>{e.name}</span>{e.directory && <ChevronRight size={14}/>}</button><span className="file-size">{mode === 'repos' ? e.directory ? 'Folder' : 'File' : e.version}</span></div>)}</div>
          <footer className="pane-footer"><span>{destinationName || 'No destination selected'}</span><span>{mode === 'repos' ? 'One upload = one commit' : 'Each version is immutable'}</span></footer>
        </section>
      </div>
      <section className="upload-bar"><div className="upload-summary"><Upload size={21}/><div><strong>{selection.length ? `${selection.length} selected items` : 'Ready when you are'}</strong><p>{mode === 'repos' ? 'Folder structure is preserved. Existing files require confirmation.' : 'Selected items are published together as one versioned package.'}</p></div></div>{mode === 'repos' && <input className="commit-message" aria-label="Upload description" value={message} disabled={pending} onChange={e => setMessage(e.target.value)} placeholder="Upload description"/>}<button className="primary upload-button" disabled={!ready || pending || !api} onClick={prepare}>{pending ? <LoaderCircle size={18} className="spin"/> : <Upload size={18}/>} {pending ? operation + '…' : 'Review upload'}</button></section>
      <section className="transfers"><div className="section-heading"><h3><ArrowDownUp size={17}/> Transfers <span>{history.length}</span></h3><span>This session</span></div>{progress && ((pending && (operation === 'Uploading' || operation === 'Preparing upload')) || (!pending && progress.phase === 'error' && !history.some(h=>h.id===progress.transferId))) && <div className="active-transfer"><div className="progress-text"><LoaderCircle className={pending?"spin":""} size={16}/><span>{progress.message}</span>{pending && <button className="text-button" onClick={() => void call('cancel')}>Cancel</button>}</div><div className={'progress-track ' + (progress.phase === 'uploading' ? 'indeterminate' : '')}><div style={{width: `${progress.phase === 'uploading' ? 35 : Math.min(100, progress.total ? progress.bytes / progress.total * 100 : 0)}%`}}/></div><small>{progress.phase === 'uploading' ? 'Waiting for confirmation; network percentage is not available.' : `${bytes(progress.bytes)} / ${bytes(progress.total)}`}</small><VerboseDetails key={progress.transferId} id={progress.transferId}/></div>}{!history.length && !pending && <div className="queue-empty"><CheckCircle2 size={18}/><span>No transfers yet. Your upload results will appear here.</span></div>}{[...history].sort((a,b) => listOrder.compare(a.name,b.name) || listOrder.compare(a.detail,b.detail)).map(h => <div className="history-item" key={h.id}><div className="history-row">{h.status === 'complete' ? <CheckCircle2 size={18} className="success"/> : <Info size={18} className="failure"/>}<strong>{h.name}</strong><span>{h.detail}</span><span className={'status ' + h.status}>{h.status === 'complete' ? 'Uploaded' : 'Stopped'}</span></div><VerboseDetails id={h.id}/></div>)}</section>
      <footer className="app-footer"><span><LockKeyhole size={13}/> Session-only credentials</span><span>No telemetry · No background service · MIT licensed</span><span>Built for straightforward transfers.</span></footer>
    </main>
    {plan && <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="review-title"><div className="modal-heading"><div><div className="eyebrow">CHECK BEFORE SENDING</div><h2 id="review-title">Review your upload</h2></div><button className="icon-button" aria-label="Close review" onClick={() => setPlan(null)}><X/></button></div><div className="review-target"><Cloud size={20}/><span>{plan.destination}</span></div><div className="review-identity"><span>Uploading as</span><strong>{plan.actor.name}</strong><span>{plan.actor.email}</span><small>{mode === 'repos' ? 'Commit author and committer · Verified with the active Azure DevOps credential' : 'Verified Azure DevOps identity'}</small></div><div className="review-stats"><strong>{plan.count} files</strong><strong>{bytes(plan.bytes)}</strong><span>{plan.overwrites} replacements</span></div><div className="review-files">{plan.files.map(f => <div key={f.name}><File size={15}/><span>{f.name}</span><small>{f.overwrite ? 'Replace' : 'New'}</small><small>{bytes(f.size)}</small></div>)}{plan.count > plan.files.length && <p>…and {plan.count - plan.files.length} more files.</p>}</div>{plan.skipped.length > 0 && <p className="review-note">{plan.skipped.length} links or Git metadata folders skipped. Empty folders are not included.</p>}{plan.overwrites > 0 && <label className="overwrite-confirm"><input type="checkbox" checked={overwrite} onChange={e => setOverwrite(e.target.checked)}/> Replace the {plan.overwrites} existing files listed above.</label>}<p className="review-note">{plan.uploadMethod === 'engine' ? 'Built-in upload engine · No Git or Git LFS installation needed. Uses temporary snapshots and a streamed Git pack.' : mode === 'repos' ? 'API upload · Small selection.' : 'Universal Package upload.'}</p>{plan.lfsCount > 0 && <label className="review-note">Large file storage<select value={useLfs ? 'lfs' : 'repository'} onChange={e => setUseLfs(e.target.value === 'lfs')}><option value="lfs">Git LFS (recommended; updates /.gitattributes)</option><option value="repository">Repository rules only (Azure decides what is accepted)</option></select></label>}{plan.lfsCount > 0 && useLfs && <label className="overwrite-confirm"><input type="checkbox" checked={allowLfs} onChange={e => setAllowLfs(e.target.checked)}/> Use Git LFS for {plan.lfsCount} large files and update /.gitattributes. Other clients need Git LFS to retrieve their contents.</label>}<p className="review-note">{mode === 'repos' ? 'This writes directly to the selected branch as one commit. Protected branches may reject it.' : 'This creates a new package version. Existing versions cannot be overwritten. Staging temporarily needs additional disk space equal to your selection.'}</p><div className="modal-actions"><button className="secondary" onClick={() => setPlan(null)}>Back</button><button className="primary" disabled={(plan.overwrites > 0 && !overwrite) || (plan.lfsCount > 0 && useLfs && !allowLfs)} onClick={upload}><Upload size={17}/> Upload {plan.count} files</button></div></section></div>}
    {about && <div className="modal-backdrop"><section className="modal about" role="dialog" aria-modal="true" aria-labelledby="about-title"><div className="modal-heading"><h2 id="about-title">DevOps Explorer</h2><button className="icon-button" aria-label="Close about" onClick={() => setAbout(false)}><X/></button></div><p>A simple two-pane uploader for Azure DevOps.</p><div className="about-facts"><span><Check size={17}/> Version {APP_VERSION} · MIT License</span><span><Github size={17}/> github.com/enginsoysal/devops-explorer</span><span><ShieldCheck size={17}/> No telemetry, ads, or background services</span><span><LockKeyhole size={17}/> Tokens are kept in memory, never saved by this app</span></div><p>Windows builds are currently unsigned. Review the source and build instructions on GitHub. Checksums verify file integrity; they are not a digital signature.</p><p>Artifacts uploads require Azure CLI and its azure-devops extension. Repository uploads use the built-in engine without installed Git/Git LFS tools. Files from 50 MiB use LFS after confirmation; Azure policies still apply. Uploaded software is never executed by this app.</p><section className="update-check"><button className="secondary" disabled={checkingUpdate} onClick={()=>void checkUpdates()}>{checkingUpdate?<LoaderCircle size={16} className="spin"/>:<RefreshCw size={16}/>} Check for updates</button>{update && <p role="status">Installed: {update.currentVersion}. {update.latestVersion ? ('Latest stable: '+update.latestVersion+'. '+(update.available?'An update is available.':'No newer stable version is available.')):'No public release is available.'}</p>}{updateError && <p role="alert">{updateError}</p>}{(update || updateError) && <button className="text-button" onClick={()=>void call('updates-open').catch(e=>setUpdateError(e.message))}>{update?.available?'Open release':'Open releases page'}</button>}<p>Checks GitHub only when requested. Download and extract updates manually; no automatic installation.</p></section><button className="primary" onClick={() => setAbout(false)}>Got it</button></section></div>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
