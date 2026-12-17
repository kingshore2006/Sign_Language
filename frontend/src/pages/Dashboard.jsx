import { useEffect, useState } from 'react'
import { ArrowUpRight, Clock3, Film, ScanLine, Trophy, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import api from '../services/api'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import StatCard from '../components/StatCard.jsx'
import LetterVisualCard from '../components/LetterVisualCard.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { useAuth } from '../context/AuthContext.jsx'

export default function Dashboard() {
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)
  const [recent, setRecent] = useState([])
  const [daily, setDaily] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      api.get('/api/analytics/summary'),
      api.get('/api/predictions'),
      api.get('/api/analytics/daily'),
    ]).then(([summaryResult, predictionResult, dailyResult]) => {
      setSummary(summaryResult.data)
      setRecent(predictionResult.data.slice(0, 5))
      setDaily(dailyResult.data)
    }).finally(() => setLoading(false))
  }, [])

  const maxDaily = Math.max(1, ...daily.map((item) => item.count))

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl">
        {loading ? <LoadingSpinner label="Loading workspace..." /> : (
          <>
            <header className="flex flex-wrap items-end justify-between gap-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Workspace</p>
                <h1 className="mt-2 text-3xl text-white sm:text-4xl">Welcome, {user?.full_name?.split(' ')[0]}</h1>
                <p className="mt-2 text-sm text-slate-400">Your recognition activity and model insights.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link to="/sentence-builder" className="btn-primary !rounded-full !py-2.5 !px-5 text-sm"><Film size={16}/>Video Sentence Studio</Link>
                <Link to="/prediction" className="btn-ghost !rounded-full !py-2.5 !px-5 text-sm"><Upload size={16}/>Single Sign Console</Link>
              </div>
            </header>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard icon={ScanLine} label="Total predictions" value={summary?.total_predictions || 0}/>
              <StatCard icon={Trophy} label="Recognized signs" value={summary?.recognized_signs || 0}/>
              <StatCard icon={ArrowUpRight} label="Most frequent" value={summary?.most_frequent_letter || '—'}/>
              <StatCard icon={Clock3} label="Model confidence" value={`${((summary?.average_confidence || 0) * 100).toFixed(1)}%`} detail="average"/>
            </div>

            <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_380px]">
              <section className="glass p-6">
                <div className="flex items-center justify-between">
                  <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Recent activity</p><h2 className="mt-2 text-xl text-white">Prediction history</h2></div>
                  <Link to="/history" className="text-sm text-violet-400">View all</Link>
                </div>
                {recent.length ? (
                  <div className="mt-5 space-y-3">
                    {recent.map((row) => (
                      <Link to="/history" key={row.id} className="flex items-center rounded-xl border border-white/5 bg-white/[0.03] p-3 transition hover:border-violet-400/30">
                        <span className="grid h-11 w-11 place-items-center rounded-lg bg-violet-500/15 text-xl font-bold text-violet-400">{row.predicted_letter}</span>
                        <div className="ml-3"><p className="text-sm text-white">Letter {row.predicted_letter}</p><p className="text-xs text-slate-500">{new Date(row.created_at).toLocaleString()}</p></div>
                        <span className="ml-auto text-sm text-electric-400">{(row.confidence * 100).toFixed(1)}%</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="mt-5"><EmptyState image="/images/empty-states/history.svg" title="No recent predictions" description="Recognize your first gesture to populate this workspace." actionLabel="Predict now" onAction={() => window.location.assign('/prediction')}/></div>
                )}
              </section>

              <section className="glass p-6">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Most frequent sign</p>
                {summary?.most_frequent_letter ? (
                  <div className="mt-5"><LetterVisualCard letter={summary.most_frequent_letter} confidence={summary.average_confidence || 0}/></div>
                ) : (
                  <div className="grid min-h-64 place-items-center text-sm text-slate-400">No frequent sign yet.</div>
                )}
              </section>
            </div>

            <div className="glass mt-5 p-6">
              <div className="flex items-center justify-between">
                <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Analytics preview</p><h2 className="mt-2 text-xl text-white">Recent activity trend</h2></div>
                <Link to="/analytics" className="text-sm text-violet-400">Open analytics</Link>
              </div>
              <div className="mt-5 flex h-28 items-end gap-2">
                {daily.length ? daily.slice(-14).map((item, index) => (
                  <div key={item.date} className="flex flex-1 flex-col items-center">
                    <div className="w-full rounded-t-md bg-gradient-to-t from-violet-500 to-electric-500" style={{ height: `${Math.max(12, (item.count / maxDaily) * 88)}%` }} title={`${item.date}: ${item.count}`}/>
                    <span className="mt-2 text-[9px] text-slate-500">{index % 2 === 0 ? item.date.slice(5) : ''}</span>
                  </div>
                )) : <p className="m-auto text-sm text-slate-400">No activity data yet.</p>}
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
