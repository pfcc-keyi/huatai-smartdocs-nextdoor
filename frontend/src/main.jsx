import React,{useEffect,useState} from 'react'; import {createRoot} from 'react-dom/client'; import './index.css';
import {ShieldCheck,Play,AlertTriangle,Database,Search,FileText,Scissors,CheckCircle2,FolderSync,Lock,Server,Files,BookOpen,Download,ExternalLink} from 'lucide-react';
const api=async(p,o)=>{const r=await fetch(p,o);return r.json()};
function App(){
 const [tab,setTab]=useState('workday'); const [mode,setMode]=useState('flat'); const [run,setRun]=useState(null); const [visible,setVisible]=useState(0); const [busy,setBusy]=useState(false);
 const [recon,setRecon]=useState(null); const [book,setBook]=useState(null); const [docs,setDocs]=useState([]); const [removeBlank,setRemoveBlank]=useState(true); const [confirmed,setConfirmed]=useState(null);
 const [q,setQ]=useState('持牌代表'); const [dept,setDept]=useState('ALL'); const [search,setSearch]=useState(null); const [inv,setInv]=useState(null); const [loom,setLoom]=useState(null); const [samples,setSamples]=useState([]);
 useEffect(()=>{api('/api/pfile/booklet').then(b=>{setBook(b);setDocs(b.docs)}); api('/api/migration/inventory').then(setInv); api('/api/loom/status').then(setLoom); api('/api/samples').then(d=>setSamples(d.files||[]))},[]);
 const runBatch=async(corrupt)=>{setBusy(true);setRun(null);setVisible(0); const d=await api('/api/workday/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,inject_corrupt:corrupt})}); setRun(d); d.steps.forEach((_,i)=>setTimeout(()=>setVisible(i+1),350*(i+1))); api('/api/loom/status').then(setLoom); setBusy(false)};
 const doSearch=async()=>setSearch(await api(`/api/search?q=${encodeURIComponent(q)}&viewer_dept=${encodeURIComponent(dept)}`));
 const mergeNext=i=>setDocs(ds=>{if(i>=ds.length-1)return ds; const c=[...ds]; c[i]={...c[i],end:c[i+1].end,pages:c[i].start+'–'+c[i+1].end,title:c[i].title+' + '+c[i+1].title}; c.splice(i+1,1); return c});
 const splitDoc=i=>setDocs(ds=>{const c=[...ds],d=c[i]; if(d.end<=d.start)return ds; const mid=d.start; c.splice(i,1,{...d,end:mid,pages:String(d.start)},{...d,id:Date.now(),start:mid+1,pages:(mid+1)+'–'+d.end,title:d.title+' (part 2)'}); return c});
 return <div className="min-h-screen bg-slate-950 text-slate-100">
  <header className="border-b border-slate-800 bg-slate-900/80 sticky top-0 z-10 backdrop-blur"><div className="max-w-7xl mx-auto px-5 py-4 flex flex-wrap gap-3 items-center justify-between">
   <div><div className="flex items-center gap-2 text-xl font-bold"><ShieldCheck className="text-emerald-400"/> Huatai SmartDocs — Next-Door Workbench</div><p className="text-slate-400 text-sm">Direction 3 Sidecar · ht-ingest-worker + ht-doc-processor + ht-smartdocs-panel · 100% MIT / Apache-2.0</p></div>
   <div className="flex items-center gap-2 flex-wrap">
    <span className={`text-xs border px-3 py-1 rounded-full ${loom?.reachable?'bg-emerald-900/60 border-emerald-600 text-emerald-200':'bg-amber-900/60 border-amber-700 text-amber-200'}`}>
     {loom?.reachable?`Loom BE Connected (${loom.subject||'huatai_admin'})`:loom?.configured?'Loom BE Local Fallback Queue':'Standalone Resilient Mode'}
    </span>
    {loom?.loom_fe_url&&<a href={loom.loom_fe_url} target="_blank" rel="noreferrer" className="text-xs bg-cyan-900/70 hover:bg-cyan-800 border border-cyan-600 px-3 py-1 rounded-full flex items-center gap-1">Open Loom System of Record <ExternalLink size={12}/></a>}
   </div></div>
   <nav className="max-w-7xl mx-auto px-5 flex gap-2 pb-3 flex-wrap">{[['workday',FolderSync,'Gap 1 · Workday SFTP'],['migration',Database,'Gap 2 · DuckDB Reconciliation'],['pfile',BookOpen,'Gap 3 · P-File Split-Screen'],['search',Search,'Search & Governance'],['samples',Download,'Demo Sample Files']].map(([k,I,l])=><button key={k} onClick={()=>setTab(k)} className={`flex gap-2 items-center px-4 py-2 rounded-lg text-sm ${tab===k?'bg-cyan-600':'bg-slate-800 hover:bg-slate-700'}`}><I size={16}/>{l}</button>)}</nav></header>

  <main className="max-w-7xl mx-auto px-5 py-6">
  {tab==='workday'&&<section>
   <div className="bg-amber-950/50 border border-amber-800 rounded-xl p-4 mb-5 text-sm"><b>Sherman, 22 May:</b> price flat <i>and</i> hierarchical SFTP separately. Answer: same collector, one recursive flag — config difference, not two projects.</div>
   <div className="flex gap-3 flex-wrap mb-5"><button onClick={()=>setMode('flat')} className={`px-4 py-3 rounded-xl border text-left ${mode==='flat'?'border-cyan-400 bg-cyan-950':'border-slate-700 bg-slate-900'}`}>Option A — Flat Single Directory<br/><code className="text-xs text-slate-400">/sftp/workday/outbound/ (陳大文_僱傭合約_2026.pdf)</code></button>
   <button onClick={()=>setMode('hierarchical')} className={`px-4 py-3 rounded-xl border text-left ${mode==='hierarchical'?'border-cyan-400 bg-cyan-950':'border-slate-700 bg-slate-900'}`}>Option B — Hierarchical Directory<br/><code className="text-xs text-slate-400">/sftp/workday/outbound/IBD/HTHK-1001/Employment_Contract/</code></button></div>
   <div className="flex gap-3 flex-wrap mb-6"><button disabled={busy} onClick={()=>runBatch(false)} className="bg-emerald-600 hover:bg-emerald-500 px-5 py-3 rounded-xl flex gap-2 items-center"><Play size={18}/> Run Live Workday SFTP Batch (Commits to Loom BE)</button>
   <button disabled={busy} onClick={()=>runBatch(true)} className="bg-rose-700 hover:bg-rose-600 px-5 py-3 rounded-xl flex gap-2 items-center"><AlertTriangle size={18}/> Inject Corrupt File to Test Quarantine Guardrail</button>
   <a href="/samples/workday_batch_flat/%E9%99%B3%E5%A4%A7%E6%96%87_%E5%83%B1%E5%82%AD%E5%90%88%E7%B4%84_2026.pdf" target="_blank" rel="noreferrer" className="bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 py-3 rounded-xl flex gap-2 items-center text-sm"><Download size={16}/> Preview 陳大文_僱傭合約_2026.pdf</a></div>
   {run&&<div><p className="text-sm text-slate-400 mb-3">Batch <b className="text-white">{run.batch_id}</b> · root <code>{run.sftp_root}</code> · Write Path: <b className="text-emerald-300">{run.loom_mode}</b> {run.doc_id&&<span>· Loom Doc ID: <code>{run.doc_id}</code></span>}</p>
   <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">{run.steps.slice(0,visible).map(s=><div key={s.step} className="bg-slate-900 border border-slate-700 rounded-xl p-4"><div className="flex justify-between"><span className="text-cyan-300 font-mono text-sm">{s.step}. {s.code}</span><CheckCircle2 className="text-emerald-400" size={18}/></div><p className="text-sm text-slate-300 mt-2">{s.detail}</p><p className="text-xs text-slate-500 mt-2">{s.ms} ms · {s.status}</p></div>)}</div>
   {visible>=6&&<div className="mt-4 bg-slate-900 border border-emerald-800 rounded-xl p-4 text-sm">{run.deleted?<>✅ Remote SFTP deleted ONLY after Outbox <code>status == committed</code> + SHA-256 parity: <b>{run.deleted.file}</b></>:<>🛡 Quarantine triggered: remote SFTP drop <b>retained</b> (never deleted when quarantine &gt; 0)</>} · Quarantine entries: {run.quarantine.length}</div>}</div>}
   {!run&&<div className="grid md:grid-cols-3 gap-4 text-sm">{['STABILITY_WAIT — 2× size/mtime','MANIFEST_PARSE — 陳大文_僱傭合約_2026.pdf → ASCII key','OUTBOX_COMMITTED_POLL — not HTTP 200!','SFTP_SAFE_DELETE — only after committed','QUARANTINE — .quarantine/YYYYMMDD/','IDEMPOTENCY — (batch, filename, sha256)'].map(x=><div key={x} className="bg-slate-900 border border-slate-800 rounded-xl p-4">{x}</div>)}</div>}
  </section>}

  {tab==='migration'&&<section>
   <div className="grid md:grid-cols-4 gap-4 mb-5">{[[Files,'94,561 Files'],[Database,'73,989,752,969 Bytes (68.9 GB)'],[FolderSync,'4,978 Read-only Folders'],[Server,'Pool guard: concurrency 4 / asyncpg 15 / pending ≤500']].map(([I,t])=><div key={t} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex gap-3"><I className="text-cyan-400"/><b>{t}</b></div>)}</div>
   <p className="text-slate-400 text-sm mb-3 font-mono">H:\Staff Info\1. Staff Data &amp; Information\Employee P-Files (Read-only)</p>
   <div className="flex gap-3 flex-wrap mb-5">
    <button onClick={async()=>setRecon(await api('/api/reconcile/run',{method:'POST'}))} className="bg-cyan-600 hover:bg-cyan-500 px-5 py-3 rounded-xl flex gap-2 items-center"><Play size={18}/> Run DuckDB 3-Way Reconciliation &amp; Record in Loom BE</button>
    <a href="/samples/shared_drive_reconcile/%E6%AD%B7%E5%8F%B2%E4%BA%BA%E4%BA%8B%E5%8D%A1_1998_%E5%BC%B5%E5%81%89%E6%98%8E.tiff" download className="bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 py-3 rounded-xl flex gap-2 items-center text-sm"><Download size={16}/> Download 歷史人事卡_1998_張偉明.tiff (49 49 2A 00)</a>
   </div>
   {recon&&<div className="grid lg:grid-cols-2 gap-5"><pre className="bg-black/60 border border-slate-800 rounded-xl p-4 text-xs overflow-auto text-emerald-200">{recon.sql}</pre>
   <div className="bg-slate-900 border border-slate-800 rounded-xl p-5"><h3 className="font-bold mb-3">Scorecard · executed in {recon.execution_ms} ms (DuckDB) · Loom Sync: {recon.loom_mode}</h3>{Object.entries(recon.scorecard).map(([k,v])=><div key={k} className="flex justify-between border-b border-slate-800 py-2 text-sm"><span>{k}</span><b>{Number(v).toLocaleString()}</b></div>)}<p className="text-sm text-slate-400 mt-3">{recon.interpretation}</p></div></div>}
   <div className="mt-6 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden"><table className="w-full text-sm"><thead className="bg-slate-800 text-left"><tr><th className="p-3">Sample path</th><th>Employee</th><th>Dept</th><th>Type</th><th>SHA-256</th></tr></thead><tbody>{inv?.samples.map(s=><tr key={s.path} className="border-t border-slate-800"><td className="p-3">{s.path}</td><td>{s.name}</td><td>{s.dept}</td><td>{s.type}</td><td className="font-mono text-xs">{s.sha256.slice(0,12)}…</td></tr>)}</tbody></table></div>
  </section>}

  {tab==='pfile'&&book&&<section>
   <div className="flex flex-wrap gap-3 mb-4 text-sm items-center">
    <span className="bg-slate-900 border border-slate-700 px-3 py-2 rounded-lg">1,440 P-Files · 40 pp · ~15 docs/booklet · 63,360 images</span>
    <label className="bg-slate-900 border border-slate-700 px-3 py-2 rounded-lg flex gap-2 items-center"><input type="checkbox" checked={removeBlank} onChange={e=>setRemoveBlank(e.target.checked)}/> Remove 4 blank back-pages (density &lt;0.2%)</label>
    <a href="/samples/pfile_scans/PFILE_BOOKLET_HTHK-1001_ChanTaiMan_44img.pdf" target="_blank" rel="noreferrer" className="bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 py-2 rounded-lg flex gap-2 items-center"><Download size={15}/> Open 44-Page Booklet Scan PDF</a>
   </div>
   <div className="grid lg:grid-cols-2 gap-5">
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4"><h3 className="font-bold flex gap-2 mb-3"><FileText/> Left — Visual Booklet &amp; Page Splicer · {book.employee}</h3>
     <div className="grid grid-cols-8 gap-2 max-h-96 overflow-auto">{book.pages.filter(p=>!removeBlank||!p.blank).map(p=><div key={p.page} title={p.rule} className={`aspect-[3/4] rounded border p-1 text-[10px] ${p.blank?'border-rose-700 bg-rose-950 text-rose-300':'border-slate-600 bg-slate-100 text-slate-800'}`}>p{p.page}<br/>{p.blank?'BLANK':'▓▓ text'}<br/>{p.pixel_density}%</div>)}</div>
     <p className="text-xs text-slate-400 mt-3">44 duplex images = 40 content + 4 blank backs auto-detected via pypdfium2/OpenCV pixel density &lt; 0.2%.</p></div>
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4"><h3 className="font-bold flex gap-2 mb-3"><Scissors/> Right — RapidOCR Metadata &amp; confirm_gate</h3>
     <div className="space-y-2 max-h-96 overflow-auto pr-1">{docs.map((d,i)=><div key={d.id} className="border border-slate-700 rounded-lg p-3 text-sm flex justify-between gap-2"><div><b>Pages {d.pages}</b> · {d.title}<br/><span className={d.confidence>=.85?'text-emerald-400':'text-amber-400'}>{d.status} · {(d.confidence*100).toFixed(0)}%</span></div><div className="flex flex-col gap-1"><button onClick={()=>mergeNext(i)} className="text-xs bg-slate-800 px-2 py-1 rounded">Merge ↓</button><button onClick={()=>splitDoc(i)} className="text-xs bg-slate-800 px-2 py-1 rounded">Split</button></div></div>)}</div>
     <div className="bg-amber-950/60 border border-amber-800 rounded-lg p-3 text-sm mt-4 flex gap-2"><Lock size={18}/> confirm_gate (NGO_AI pattern): nothing is an official HR record until the reviewer confirms. Low confidence &lt;0.85 stays Pending Human Review.</div>
     <button onClick={async()=>setConfirmed(await api('/api/pfile/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({employee:'HTHK-1001',doc_count:docs.length,splits:docs})}))} className="w-full mt-4 bg-emerald-600 hover:bg-emerald-500 py-3 rounded-xl font-bold">Confirm Split &amp; Commit {docs.length} Docs to Loom BE</button>
     {confirmed&&<pre className="text-xs bg-black/50 rounded-lg p-3 mt-3 overflow-auto">{JSON.stringify(confirmed,null,2)}</pre>}</div>
   </div></section>}

  {tab==='search'&&<section>
   <div className="flex gap-2 flex-wrap mb-4"><input value={q} onChange={e=>setQ(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 flex-1 min-w-64" placeholder="持牌代表 / SFC Type 4 / 競業限制 / Bonus"/>
   <select value={dept} onChange={e=>setDept(e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg px-3"><option value="ALL">Viewer: ALL depts</option>{inv?.departments.map(d=><option key={d}>{d}</option>)}</select>
   <button onClick={doSearch} className="bg-cyan-600 px-5 rounded-lg flex gap-2 items-center"><Search/> Search</button></div>
   <div className="flex gap-2 mb-5">{['持牌代表','SFC Type 4','競業限制','Bonus'].map(x=><button key={x} onClick={()=>setQ(x)} className="text-xs bg-slate-800 px-3 py-1 rounded-full">{x}</button>)}</div>
   {search&&<div className="grid lg:grid-cols-2 gap-5"><div className="bg-slate-900 border border-slate-800 rounded-xl p-4"><h4 className="font-bold mb-2">Step 1 — FTS candidates (doc_ids only)</h4><pre className="text-xs overflow-auto">{JSON.stringify(search.step1_fts_candidates,null,2)}</pre></div>
   <div className="bg-slate-900 border border-emerald-800 rounded-xl p-4"><h4 className="font-bold mb-2">Step 2 — L2 Dept Scope → Authorized Snippets</h4>{search.results.map(r=><div key={r.doc_id} className="border-b border-slate-800 py-2 text-sm"><b>{r.title}</b> · {r.dept}<div className="text-slate-400" dangerouslySetInnerHTML={{__html:r.snippet}}/></div>)}{!search.results.length&&<p className="text-amber-400 text-sm">No authorised results for this viewer dept — candidates existed but were trimmed (no snippet leakage).</p>}</div></div>}
   <div className="mt-6 bg-slate-900 border border-slate-800 rounded-xl p-5 text-sm space-y-2"><h4 className="font-bold">HK Compliance Governance</h4><p>Retention: employment ≥6 mo post-exit · tax payroll/contracts ≥7 yrs · former-employee data ≤7 yrs (PDPO P2) — confirm with Huatai Compliance.</p><p>Physical purge: logical archive only (Loom FS forbids user delete). SFC 19EC59 only if licensed-rep Regulatory Records are exclusively external.</p><p className="font-mono text-xs text-slate-400">Endpoints: GET /healthz · /ext/ocr-split · /ext/reconcile · POST /api/handlers/hr_confirm_pfile_split · LOOM_BE_URL={loom?.configured?'set':'unset (local fallback + sync queue)'}</p></div>
  </section>}

  {tab==='samples'&&<section>
   <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 mb-5">
    <h3 className="text-lg font-bold mb-1">Live Uploadable Huatai HK Sample Dataset</h3>
    <p className="text-slate-400 text-sm">Download any of these SHA-256 verified bilingual Traditional Chinese + English files to upload live into the Loom System of Record UI (PDF, OOXML .docx, Archival .tiff, CSV/JSON manifests, and 44-page P-File Booklet).</p>
   </div>
   <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
    <table className="w-full text-sm"><thead className="bg-slate-800 text-left"><tr><th className="p-3">Gap / Scenario</th><th>Filename (UTF-8)</th><th>Size</th><th>SHA-256</th><th className="p-3 text-right">Action</th></tr></thead>
    <tbody>{samples.map(f=><tr key={f.rel_path} className="border-t border-slate-800 hover:bg-slate-800/50">
     <td className="p-3 text-cyan-300 text-xs font-mono">{f.gap}</td>
     <td className="font-medium">{f.filename}<div className="text-xs text-slate-500 font-mono">{f.rel_path}</div></td>
     <td className="text-slate-300 font-mono text-xs">{Number(f.size_bytes).toLocaleString()} B</td>
     <td className="text-slate-400 font-mono text-xs">{f.sha256.slice(0,16)}…</td>
     <td className="p-3 text-right"><a href={f.download_url} download={f.filename} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 rounded-lg text-xs font-semibold"><Download size={14}/> Download</a></td>
    </tr>)}</tbody></table>
   </div>
  </section>}
  </main><footer className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">Huatai Financial Holdings (HK) · SmartDocs Direction 3 Demo · Loom BE remains system of record — this panel writes only via Handler API</footer></div>}
createRoot(document.getElementById('root')).render(<App/>);
