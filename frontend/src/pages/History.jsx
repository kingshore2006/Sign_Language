import { useEffect, useState } from 'react'
import { Download, Search, Trash2 } from 'lucide-react'
import { Alert } from 'antd'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import EmptyState from '../components/EmptyState.jsx'
import LetterVisualCard from '../components/LetterVisualCard.jsx'
import { deletePrediction, getPredictions } from '../services/predictionService'
import { downloadHistoryCsv, downloadHistoryPdf } from '../services/reportService'

export default function History(){
  const [rows,setRows]=useState([])
  const [search,setSearch]=useState('')
  const [sort,setSort]=useState('newest')
  const [loading,setLoading]=useState(true)
  const [expanded,setExpanded]=useState(null)
  const [offline,setOffline]=useState(false)
  const [loadError,setLoadError]=useState('')
  const load=async()=>{setLoading(true);setLoadError('');try{const response=await getPredictions();setRows(response.data);setOffline(Boolean(response.offline))}catch(error){setLoadError(error.response?.data?.detail||'History could not be loaded. Check your connection and sign in again.')}finally{setLoading(false)}}
  useEffect(()=>{load()},[])
  const visible=rows.filter(r=>r.predicted_letter.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>sort==='newest'?new Date(b.created_at)-new Date(a.created_at):new Date(a.created_at)-new Date(b.created_at))
  const remove=async(id)=>{if(!window.confirm('Delete this prediction?'))return;await deletePrediction(id);load()}
  const clearAll=async()=>{if(!window.confirm('Clear all prediction history?'))return;await Promise.all(rows.map(r=>deletePrediction(r.id)));load()}

  return <DashboardLayout><div className="mx-auto max-w-6xl"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Records</p><h1 className="mt-2 text-3xl text-white">Prediction history</h1></div><div className="flex gap-2"><button onClick={downloadHistoryCsv} className="btn-ghost !px-4"><Download size={16}/>CSV</button><button onClick={downloadHistoryPdf} className="btn-ghost !px-4"><Download size={16}/>PDF</button></div></header>
    {offline&&<Alert className="mt-5" type="warning" showIcon message="Offline history" description="Showing saved records from this browser. Sign in and reconnect to sync server records."/>}
    {loadError&&<Alert className="mt-5" type="error" showIcon message={loadError} action={<button onClick={load} className="text-sm">Retry</button>}/>}
    {loading?<LoadingSpinner label="Loading prediction history..."/>:rows.length===0?<div className="mt-8"><EmptyState image="/images/empty-states/history.svg" title="Your history is ready for a first result" description="Recognize an image and your saved prediction will appear here." actionLabel="Make a prediction" onAction={()=>window.location.assign('/prediction')}/></div>:<div className="glass mt-8 overflow-hidden"><div className="flex flex-wrap gap-3 border-b border-white/8 p-4"><div className="flex h-10 min-w-60 flex-1 items-center rounded-lg border border-white/8 bg-white/5 px-3"><Search size={16} className="text-slate-500"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search letters" className="w-full bg-transparent px-3 outline-none"/></div><select value={sort} onChange={e=>setSort(e.target.value)} className="h-10 rounded-lg border border-white/10 bg-navy-900 px-3 text-sm"><option value="newest">Newest</option><option value="oldest">Oldest</option></select><button onClick={clearAll} className="btn-ghost !px-4 !py-2 text-red-300"><Trash2 size={16}/>Clear all</button></div>{visible.length?<div className="divide-y divide-white/5">{visible.map(row=><div key={row.id}><button type="button" onClick={()=>setExpanded(expanded===row.id?null:row.id)} className="grid w-full grid-cols-[52px_1fr_auto_auto] items-center gap-3 p-4 text-left"><span className="grid h-10 w-10 place-items-center rounded-lg bg-violet-500/15 text-lg font-bold text-violet-400">{row.predicted_letter}</span><div><p className="text-sm text-white">Letter {row.predicted_letter}</p><p className="text-xs text-slate-500">{new Date(row.created_at).toLocaleString()}</p></div><span className="text-sm text-electric-400">{(row.confidence*100).toFixed(1)}%</span><Trash2 size={16} className="text-slate-500"/></button>{expanded===row.id&&<div className="p-4"><LetterVisualCard letter={row.predicted_letter} confidence={row.confidence}/><button onClick={()=>remove(row.id)} className="mt-3 text-sm text-red-300">Delete this record</button></div>}</div>)}</div>:<div className="py-16 text-center text-sm text-slate-400">No matching predictions.</div>}</div>}
  </div></DashboardLayout>
}
