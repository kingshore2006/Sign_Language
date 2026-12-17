export default function StatCard({ icon: Icon, label, value, detail }) {
  return (
    <div className="glass group p-5 hover:-translate-y-1">
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-sky-400/20 bg-gradient-to-br from-violet-500/20 via-sky-500/15 to-teal-400/15 text-sky-300 transition duration-300 group-hover:scale-105 group-hover:border-sky-400/40">
        {Icon && <Icon size={20}/>}
      </div>
      <p className="text-sm font-medium text-slate-400">{label}</p>
      <div className="mt-1.5 flex items-end justify-between">
        <strong className="font-display text-2xl font-semibold tabular-nums text-white">{value}</strong>
        {detail && <span className="text-xs font-medium text-teal-300">{detail}</span>}
      </div>
    </div>
  )
}
