export default function PredictionCard({ letter, confidence, top }) {
  if (!letter) return <div className="glass flex min-h-72 items-center justify-center p-8 text-center"><div><p className="text-lg font-semibold text-white">Waiting for an image</p><p className="mt-2 text-sm text-slate-400">The recognition result will appear here.</p></div></div>
  return (
    <div className="glass p-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Prediction result</p>
      <div className="mt-6 flex items-center gap-6">
        <div className="grid h-32 w-32 shrink-0 place-items-center rounded-full border border-violet-400/30 bg-violet-500/10"><strong className="text-6xl text-white">{letter}</strong></div>
        <div><p className="text-sm text-slate-400">Detected letter</p><h3 className="mt-1 text-4xl text-white">{letter}</h3><p className="mt-3 text-sm text-slate-300">{(confidence * 100).toFixed(1)}% confidence</p></div>
      </div>
      {top?.length > 0 && <div className="mt-7 space-y-3">{top.map((item) => <div key={item.letter} className="grid grid-cols-[28px_1fr_54px] items-center gap-3"><strong className="text-violet-400">{item.letter}</strong><div className="h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-electric-500" style={{width:`${item.confidence*100}%`}}/></div><small className="text-right text-slate-400">{(item.confidence*100).toFixed(1)}%</small></div>)}</div>}
    </div>
  )
}
