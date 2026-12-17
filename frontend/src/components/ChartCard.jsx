export default function ChartCard({ title, children, action }) {
  return <div className="glass p-5 sm:p-6"><div className="mb-5 flex items-center justify-between"><h3 className="text-lg font-semibold text-white">{title}</h3>{action}</div>{children}</div>
}
