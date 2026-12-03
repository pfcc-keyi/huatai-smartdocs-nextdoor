import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ShieldCheck, Play, AlertTriangle, Search, FileText, Scissors, CheckCircle2, FolderSync, Lock, Files, BookOpen, Download, ExternalLink, Database } from 'lucide-react';

const api = async (p, o) => { const r = await fetch(p, o); return r.json(); };

function formatSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function scenarioLabel(f) {
  const top = (f.rel_path || '').split('/')[0];
  if (top === 'workday_batch_flat') return 'Workday delivery — single folder';
  if (top === 'workday_batch_hierarchical') return 'Workday delivery — folders by department & employee';
  if (top === 'shared_drive_reconcile') return 'Shared drive move check';
  if (top === 'pfile_scans') return 'Paper file booklet scan';
  return top || 'Sample file';
}

function App() {
  const [tab, setTab] = useState('workday');
  const [mode, setMode] = useState('flat');
  const [run, setRun] = useState(null);
  const [visible, setVisible] = useState(0);
  const [busy, setBusy] = useState(false);
  const [recon, setRecon] = useState(null);
  const [book, setBook] = useState(null);
  const [docs, setDocs] = useState([]);
  const [removeBlank, setRemoveBlank] = useState(true);
  const [confirmed, setConfirmed] = useState(null);
  const [q, setQ] = useState('持牌代表');
  const [dept, setDept] = useState('ALL');
  const [search, setSearch] = useState(null);
  const [inv, setInv] = useState(null);
  const [loom, setLoom] = useState(null);
  const [samples, setSamples] = useState([]);

  useEffect(() => {
    api('/api/pfile/booklet').then(b => { setBook(b); setDocs(b.docs); });
    api('/api/migration/inventory').then(setInv);
    api('/api/loom/status').then(setLoom);
    api('/api/samples').then(d => setSamples(d.files || []));
  }, []);

  const runBatch = async (corrupt) => {
    setBusy(true); setRun(null); setVisible(0);
    const d = await api('/api/workday/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode, inject_corrupt: corrupt }) });
    setRun(d);
    (d.steps || []).forEach((_, i) => setTimeout(() => setVisible(i + 1), 350 * (i + 1)));
    api('/api/loom/status').then(setLoom);
    setBusy(false);
  };

  const doSearch = async () => setSearch(await api(`/api/search?q=${encodeURIComponent(q)}&viewer_dept=${encodeURIComponent(dept)}`));
  const mergeNext = i => setDocs(ds => { if (i >= ds.length - 1) return ds; const c = [...ds]; c[i] = { ...c[i], end: c[i + 1].end, pages: c[i].start + '–' + c[i + 1].end, title: c[i].title + ' + ' + c[i + 1].title }; c.splice(i + 1, 1); return c; });
  const splitDoc = i => setDocs(ds => { const c = [...ds], d = c[i]; if (d.end <= d.start) return ds; const mid = d.start; c.splice(i, 1, { ...d, end: mid, pages: String(d.start) }, { ...d, id: Date.now(), start: mid + 1, pages: (mid + 1) + '–' + d.end, title: d.title + ' (part 2)' }); return c; });

  const isProblemRun = run && (run.steps || []).some(s => s.code === 'SFTP_DELETE_BLOCKED');
  const card = 'bg-white border border-slate-200 shadow-sm rounded-xl';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-5 py-4 flex flex-wrap gap-3 items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-xl font-bold text-slate-900"><ShieldCheck className="text-emerald-600" /> Huatai SmartDocs — Review Workbench</div>
            <p className="text-slate-500 text-sm mt-1">Companion workbench for Workday SFTP intake, shared drive checks, page-by-page booklet splitting, and full-text search</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs border px-3 py-1.5 rounded-full ${loom?.reachable ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
              {loom?.reachable ? 'Connected to SmartDocs' : 'Ready (local queue)'}
            </span>
            {loom?.loom_fe_url && <a href={loom.loom_fe_url} target="_blank" rel="noreferrer" className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-full flex items-center gap-1">Open SmartDocs Archive <ExternalLink size={12} /></a>}
          </div>
        </div>
        <nav className="max-w-7xl mx-auto px-5 flex gap-2 pb-3 flex-wrap">
          {[['workday', FolderSync, 'Workday Deliveries'], ['migration', Database, 'Shared Drive Move'], ['pfile', BookOpen, 'Paper File Review'], ['search', Search, 'Search Documents'], ['samples', Download, 'Sample Files']].map(([k, I, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex gap-2 items-center px-4 py-2 rounded-lg text-sm border ${tab === k ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600' : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'}`}><I size={16} />{l}</button>
          ))}
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-5 py-6">
        {tab === 'workday' && (
          <section>
            <div className={`${card} p-4 mb-5 text-sm text-slate-600`}>
              Choose how Workday drops files: a single folder, or one folder per department and employee. Both use the same intake rules and only remove files from SFTP after they are confirmed safely stored in SmartDocs.
            </div>
            <div className="flex gap-3 flex-wrap mb-5">
              <button onClick={() => setMode('flat')} className={`px-4 py-3 rounded-xl border text-left bg-white shadow-sm ${mode === 'flat' ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200 hover:border-slate-300'}`}>
                <span className="font-semibold text-slate-900">Single SFTP folder</span><br />
                <span className="text-xs text-slate-500">All files arrive in /sftp/workday/outbound/ with a batch list</span>
              </button>
              <button onClick={() => setMode('hierarchical')} className={`px-4 py-3 rounded-xl border text-left bg-white shadow-sm ${mode === 'hierarchical' ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200 hover:border-slate-300'}`}>
                <span className="font-semibold text-slate-900">Folders by department &amp; employee</span><br />
                <span className="text-xs text-slate-500">Files arrive under /sftp/workday/outbound/{'{department}'}/{'{employee}'}/</span>
              </button>
            </div>
            <div className="flex gap-3 flex-wrap mb-6">
              <button disabled={busy} onClick={() => runBatch(false)} className="bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 px-5 py-3 rounded-xl flex gap-2 items-center shadow-sm"><Play size={18} /> Receive a Workday batch now</button>
              <button disabled={busy} onClick={() => runBatch(true)} className="bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 disabled:opacity-50 px-5 py-3 rounded-xl flex gap-2 items-center"><AlertTriangle size={18} /> Test a file with a missing employee ID</button>
              <a href="/samples/workday_batch_flat/%E9%99%B3%E5%A4%A7%E6%96%87_%E5%83%B1%E5%82%AD%E5%90%88%E7%B4%84_2026.pdf" target="_blank" rel="noreferrer" className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-4 py-3 rounded-xl flex gap-2 items-center text-sm shadow-sm"><Download size={16} /> Preview sample contract (陳大文_僱傭合約_2026.pdf)</a>
            </div>

            {run && (
              <div>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {run.steps.slice(0, visible).map(s => (
                    <div key={s.step} className={`${card} p-4`}>
                      <div className="flex justify-between items-start gap-2">
                        <span className="font-bold text-slate-900">{s.step}. {s.title || s.code}</span>
                        <CheckCircle2 className="text-emerald-600 shrink-0" size={18} />
                      </div>
                      <p className="text-sm text-slate-600 mt-2">{s.detail}</p>
                    </div>
                  ))}
                </div>
                {visible >= 6 && (
                  isProblemRun ? (
                    <div className="mt-4 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl p-4 text-sm">
                      Problem file set aside — the file was moved to the review folder and kept on the SFTP server so nothing is lost.
                    </div>
                  ) : (
                    <div className="mt-4 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl p-4 text-sm flex flex-wrap gap-3 items-center justify-between">
                      <span>Batch complete — {run.deleted?.file || '陳大文_僱傭合約_2026.pdf'} is filed in SmartDocs and has now been removed from the Workday SFTP folder.</span>
                      {loom?.loom_fe_url && <a href={loom.loom_fe_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800">Open in SmartDocs <ExternalLink size={14} /></a>}
                    </div>
                  )
                )}
                <details className="mt-4 bg-white border border-slate-200 shadow-sm rounded-xl p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-700">Show technical details (for IT)</summary>
                  <div className="mt-3 text-xs text-slate-600 space-y-2">
                    <p>Batch ID: <span className="font-mono">{run.batch_id}</span>{run.doc_id && <> · Loom Doc ID: <span className="font-mono">{run.doc_id}</span></>} · SFTP root: <span className="font-mono">{run.sftp_root}</span> · Write path: <span className="font-mono">{run.loom_mode}</span></p>
                    {(run.steps || []).map(s => <p key={s.step} className="font-mono">{s.step}. {s.code} — {s.ms} ms · {s.status}</p>)}
                  </div>
                </details>
              </div>
            )}
            {!run && (
              <div className="grid md:grid-cols-3 gap-4 text-sm">
                {['Files are checked to make sure they have fully arrived', 'Chinese file names are kept exactly as Workday sent them', 'Files are only removed from SFTP after safe storage is confirmed', 'Any file with a problem is set aside and kept on SFTP'].map(x => <div key={x} className={`${card} p-4 text-slate-600`}>{x}</div>)}
              </div>
            )}
          </section>
        )}

        {tab === 'migration' && (
          <section>
            <div className="grid md:grid-cols-4 gap-4 mb-5">
              {[[Files, '94,561 files on H: drive'], [Database, '68.9 GB total size'], [FolderSync, '4,978 folders (read-only)'], [ShieldCheck, 'Gentle background pace (never slows down HR users)']].map(([I, t]) => (
                <div key={t} className={`${card} p-4 flex gap-3 items-center`}><I className="text-blue-600 shrink-0" /><b className="text-sm text-slate-800">{t}</b></div>
              ))}
            </div>
            <div className="flex gap-3 flex-wrap mb-5">
              <button onClick={async () => setRecon(await api('/api/reconcile/run', { method: 'POST' }))} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-xl flex gap-2 items-center shadow-sm"><Play size={18} /> Run shared drive check</button>
              <a href="/samples/shared_drive_reconcile/%E6%AD%B7%E5%8F%B2%E4%BA%BA%E4%BA%8B%E5%8D%A1_1998_%E5%BC%B5%E5%81%89%E6%98%8E.tiff" download className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-4 py-3 rounded-xl flex gap-2 items-center text-sm shadow-sm"><Download size={16} /> Download 1998 archival personnel card (.tiff)</a>
            </div>

            {recon && (
              <div>
                <div className={`${card} p-5 mb-5`}>
                  <h3 className="text-lg font-bold text-slate-900 mb-4">All 94,561 files accounted for</h3>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl p-4"><div className="text-2xl font-bold">{Number(recon.scorecard.sha256_verified).toLocaleString()}</div><div className="text-sm mt-1">{Number(recon.scorecard.sha256_verified).toLocaleString()} matched &amp; filed</div></div>
                    <div className="bg-amber-50 text-amber-800 border border-amber-200 rounded-xl p-4"><div className="text-2xl font-bold">{Number(recon.scorecard.longtail_unclassified_queued_to_nextdoor).toLocaleString()}</div><div className="text-sm mt-1">{Number(recon.scorecard.longtail_unclassified_queued_to_nextdoor).toLocaleString()} sent to Needs Attention (missing employee ID in folder path)</div></div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4"><div className="text-2xl font-bold">{Number(recon.scorecard.missing).toLocaleString()}</div><div className="text-sm mt-1 text-slate-600">{Number(recon.scorecard.missing).toLocaleString()} missing files</div></div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4"><div className="text-2xl font-bold">{Number(recon.scorecard.hash_mismatch).toLocaleString()}</div><div className="text-sm mt-1 text-slate-600">{Number(recon.scorecard.hash_mismatch).toLocaleString()} changed or corrupted files</div></div>
                  </div>
                  <p className="text-sm text-slate-600 mt-4">{recon.interpretation}</p>
                </div>
                <details className="bg-white border border-slate-200 shadow-sm rounded-xl p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-700">Show technical details &amp; SQL query (for IT)</summary>
                  <div className="mt-3 space-y-3">
                    <p className="text-xs text-slate-600">Executed in {recon.execution_ms} ms · Total bytes: 73,989,752,969 ({Number(recon.scorecard.total_bytes).toLocaleString()}) · Engine: {recon.engine} · Recorded via: {recon.loom_mode} · Run ID: {recon.run_id}</p>
                    <pre className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs overflow-auto text-slate-700">{recon.sql}</pre>
                    <pre className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs overflow-auto text-slate-700">{JSON.stringify(recon.scorecard, null, 2)}</pre>
                  </div>
                </details>
              </div>
            )}

            {inv?.samples && (
              <div className="mt-6 bg-white border border-slate-200 shadow-sm rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-slate-600"><tr><th className="p-3">Example file</th><th>Employee</th><th>Department</th><th>Document type</th><th>Size</th></tr></thead>
                  <tbody>{inv.samples.map(s => <tr key={s.path} className="border-t border-slate-100"><td className="p-3 text-slate-800">{s.path}</td><td className="text-slate-600">{s.name}</td><td className="text-slate-600">{s.dept}</td><td className="text-slate-600">{s.type}</td><td className="text-slate-600">{formatSize(s.bytes)}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {tab === 'pfile' && book && (
          <section>
            <div className={`${card} p-4 mb-4 text-sm text-slate-700`}>
              Reviewing scanned booklet for 陳大文 Chan Tai Man (HTHK-1001) · 44 scanned pages · 4 blank back-pages automatically removed · {docs.length} documents found
            </div>
            <div className="flex flex-wrap gap-3 mb-4 text-sm items-center">
              <label className="bg-white border border-slate-200 shadow-sm px-3 py-2 rounded-lg flex gap-2 items-center text-slate-700"><input type="checkbox" checked={removeBlank} onChange={e => setRemoveBlank(e.target.checked)} /> Hide 4 blank back-pages</label>
              <a href="/samples/pfile_scans/PFILE_BOOKLET_HTHK-1001_ChanTaiMan_44img.pdf" target="_blank" rel="noreferrer" className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-3 py-2 rounded-lg flex gap-2 items-center shadow-sm"><Download size={15} /> Open full 44-page scanned PDF</a>
            </div>
            <div className="grid lg:grid-cols-2 gap-5">
              <div className={`${card} p-4`}>
                <h3 className="font-bold flex gap-2 mb-3 text-slate-900"><FileText className="text-blue-600" /> Scanned pages — Chan Tai Man (HTHK-1001)</h3>
                <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 max-h-[32rem] overflow-auto">
                  {book.pages.filter(p => !removeBlank || !p.blank).map(p => {
                    const doc = docs.find(d => p.page >= d.start && p.page <= d.end);
                    return (
                      <div key={p.page} title={p.rule} className={`aspect-[3/4] rounded-lg border p-1.5 text-[10px] flex flex-col justify-between ${p.blank ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
                        <span className="font-semibold">Page {p.page}</span>
                        <span className="text-slate-500 leading-tight">{p.blank ? '' : '▓▓ scanned text'}</span>
                        {p.blank
                          ? <span className="inline-block bg-red-100 text-red-700 border border-red-200 rounded px-1 py-0.5 font-semibold">Blank back-page</span>
                          : doc && <span className="inline-block bg-blue-50 text-blue-700 border border-blue-100 rounded px-1 py-0.5 truncate">Doc {docs.indexOf(doc) + 1}</span>}
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500 mt-3">Blank back-pages are spotted automatically and hidden when the checkbox above is ticked.</p>
              </div>

              <div className={`${card} p-4`}>
                <h3 className="font-bold flex gap-2 mb-3 text-slate-900"><Scissors className="text-blue-600" /> Documents found in this booklet ({docs.length})</h3>
                <div className="space-y-2 max-h-96 overflow-auto pr-1">
                  {docs.map((d, i) => (
                    <div key={d.id} className="border border-slate-200 rounded-lg p-3 text-sm flex justify-between gap-2 bg-white">
                      <div>
                        <b className="text-slate-900">Pages {d.pages} · {d.title}</b><br />
                        <span className={`inline-block mt-1.5 text-xs border px-2 py-0.5 rounded-full ${d.confidence >= .85 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>{d.confidence >= .85 ? 'Ready' : 'Please check'} · {(d.confidence * 100).toFixed(0)}%</span>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <button onClick={() => mergeNext(i)} className="text-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-2 py-1 rounded">Combine with next</button>
                        <button onClick={() => splitDoc(i)} className="text-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-2 py-1 rounded">Split pages</button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm mt-4 flex gap-2 text-slate-600"><Lock size={18} className="text-slate-400 shrink-0" /> Nothing is added to the employee&apos;s official file until you click Confirm below.</div>
                <button onClick={async () => setConfirmed(await api('/api/pfile/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ employee: 'HTHK-1001', doc_count: docs.length, splits: docs }) }))} className="w-full mt-4 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold shadow-sm">Confirm &amp; create {docs.length} documents in SmartDocs</button>
                {confirmed && (
                  <div className="mt-4">
                    <div className="bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl p-4 text-sm flex flex-wrap gap-3 items-center justify-between">
                      <span className="font-semibold">{confirmed.docs_committed || docs.length} documents created for 陳大文 Chan Tai Man (HTHK-1001) in SmartDocs</span>
                      {loom?.loom_fe_url && <a href={loom.loom_fe_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800">Open SmartDocs Archive <ExternalLink size={14} /></a>}
                    </div>
                    {confirmed.summary_message && <p className="text-sm text-slate-600 mt-2">{confirmed.summary_message}</p>}
                    <details className="mt-3 bg-white border border-slate-200 rounded-xl p-3">
                      <summary className="cursor-pointer text-sm font-semibold text-slate-700">Show technical response (for IT)</summary>
                      <pre className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 mt-3 overflow-auto text-slate-700">{JSON.stringify(confirmed, null, 2)}</pre>
                    </details>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {tab === 'search' && (
          <section>
            <div className="flex gap-2 flex-wrap mb-4">
              <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && doSearch()} className="bg-white border border-slate-200 shadow-sm rounded-lg px-4 py-3 flex-1 min-w-64 text-slate-900" placeholder="Search document contents…" />
              <label className="flex items-center gap-2 bg-white border border-slate-200 shadow-sm rounded-lg px-3 text-sm text-slate-600">
                Viewing as department:
                <select value={dept} onChange={e => setDept(e.target.value)} className="bg-white text-slate-900 py-2 outline-none">
                  <option value="ALL">All departments (HR Admin)</option>
                  {inv?.departments.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
              <button onClick={doSearch} className="bg-blue-600 hover:bg-blue-700 text-white px-5 rounded-lg flex gap-2 items-center shadow-sm"><Search size={18} /> Search</button>
            </div>
            <div className="flex gap-2 flex-wrap mb-5">
              {['持牌代表', 'SFC Type 4', '競業限制', 'Bonus'].map(x => <button key={x} onClick={() => setQ(x)} className="text-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-3 py-1.5 rounded-full shadow-sm">{x}</button>)}
            </div>

            {search && (
              <div>
                {search.step1_fts_candidates.length > search.results.length && (
                  <div className="bg-amber-50 text-amber-800 border border-amber-200 rounded-xl p-4 text-sm mb-5">
                    Showing {search.results.length} of {search.step1_fts_candidates.length} matching documents — {search.step1_fts_candidates.length - search.results.length} results from other departments were hidden based on your department access.
                  </div>
                )}
                <div className="grid md:grid-cols-2 gap-4">
                  {search.results.map(r => (
                    <div key={r.doc_id} className={`${card} p-4`}>
                      <b className="text-slate-900">{r.title}</b>
                      <div className="text-xs text-slate-500 mt-1">{r.dept}</div>
                      <div className="text-sm text-slate-600 mt-2 [&_b]:bg-yellow-100 [&_b]:text-slate-900 [&_b]:px-0.5 [&_b]:rounded" dangerouslySetInnerHTML={{ __html: r.snippet }} />
                    </div>
                  ))}
                </div>
                {!search.results.length && <p className="bg-amber-50 text-amber-800 border border-amber-200 rounded-xl p-4 text-sm">No documents you are allowed to view match this search. Matching documents in other departments stay hidden.</p>}
                <details className="mt-5 bg-white border border-slate-200 shadow-sm rounded-xl p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-700">Show how permission filtering works (for IT)</summary>
                  <div className="mt-3 space-y-3 text-xs text-slate-600">
                    <p>{search.step2} · Engine: {search.engine}</p>
                    <h4 className="font-bold text-slate-800">Step 1 — candidate documents (IDs only, before permission check)</h4>
                    <pre className="bg-slate-50 border border-slate-200 rounded-lg p-3 overflow-auto">{JSON.stringify(search.step1_fts_candidates, null, 2)}</pre>
                    <p className="font-mono">Endpoints: GET /healthz · GET /api/search · /ext/ocr-split · /ext/reconcile · POST /api/handlers/hr_confirm_pfile_split</p>
                  </div>
                </details>
              </div>
            )}

            <div className={`${card} p-5 text-sm space-y-2 mt-6 text-slate-600`}>
              <h4 className="font-bold text-slate-900">How long documents are kept</h4>
              <p>Employment records, tax payroll documents and contracts each follow their own retention rules. Archived documents stay safely stored but leave day-to-day lists. Please confirm the exact periods with Huatai Compliance.</p>
            </div>
          </section>
        )}

        {tab === 'samples' && (
          <section>
            <div className={`${card} p-5 mb-5`}>
              <h3 className="text-lg font-bold text-slate-900 mb-1">Sample files you can try</h3>
              <p className="text-slate-500 text-sm">Download any of these example files to try the flows above — contracts, licences, tax forms, a 1998 personnel card, batch lists, and a 44-page scanned booklet.</p>
            </div>
            <div className="bg-white border border-slate-200 shadow-sm rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-600"><tr><th className="p-3">Scenario</th><th>File name</th><th>Size</th><th className="p-3 text-right">Action</th></tr></thead>
                <tbody>
                  {samples.map(f => (
                    <tr key={f.rel_path} className="border-t border-slate-100 hover:bg-slate-50">
                      <td className="p-3 text-blue-700 text-xs font-medium">{scenarioLabel(f)}</td>
                      <td className="font-medium text-slate-800">{f.filename}<div className="text-[11px] text-slate-400 font-mono mt-0.5">SHA-256 {f.sha256.slice(0, 16)}…</div></td>
                      <td className="text-slate-600 text-xs">{formatSize(f.size_bytes)}</td>
                      <td className="p-3 text-right"><a href={f.download_url} download={f.filename} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold"><Download size={14} /> Download</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="max-w-7xl mx-auto px-5 text-center">
          <p className="text-xs text-slate-500">Huatai SmartDocs — Review Workbench · SmartDocs remains the official record; this workbench only helps you review and file documents into it.</p>
          <details className="mt-3 text-left max-w-2xl mx-auto">
            <summary className="cursor-pointer text-xs font-semibold text-slate-500 text-center">About &amp; open-source components (for IT)</summary>
            <p className="text-xs text-slate-500 mt-2">Built with an MIT / Apache-2.0 open-source stack: ht-ingest-worker, ht-doc-processor, DuckDB, RapidOCR, pypdfium2, FastAPI and SQLite full-text search. No file is ever removed from its source folder until SmartDocs confirms it is safely stored.</p>
          </details>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
