import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Camera, Cpu, Film, Hand, Sparkles, Volume2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

const SHOWCASE_SIGNS = [
  { letter: 'V', conf: 94.2, cue: 'Index & middle fingers raised in a crisp V spread' },
  { letter: 'A', conf: 99.6, cue: 'Closed fist with thumb upright alongside index' },
  { letter: 'F', conf: 92.1, cue: 'Thumb & index pinched in O; three fingers raised' },
  { letter: 'L', conf: 98.8, cue: 'Thumb & index extended at a clean 90° angle' },
]

export default function Hero() {
  const { user } = useAuth()
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((idx) => (idx + 1) % SHOWCASE_SIGNS.length)
    }, 2800)
    return () => window.clearInterval(timer)
  }, [])

  const current = SHOWCASE_SIGNS[activeIndex]
  const chips = [
    { icon: Hand, label: '21-Point Hand Landmarks' },
    { icon: Film, label: 'Live Video Sentences' },
    { icon: Volume2, label: 'Instant Voice Output' },
  ]

  return (
    <section className="relative isolate flex min-h-[760px] items-center overflow-hidden pt-24">
      <div aria-hidden="true" className="absolute inset-0 -z-30 bg-cover bg-center opacity-25" style={{ backgroundImage: "url('/images/hero-sign.jpg')" }}/>
      <div aria-hidden="true" className="absolute inset-0 -z-20 bg-gradient-to-b from-navy-950/85 via-navy-950/80 to-navy-950"/>
      <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: 'radial-gradient(55% 55% at 15% 22%, rgba(124,58,237,0.22) 0%, transparent 65%), radial-gradient(50% 50% at 85% 28%, rgba(14,165,233,0.18) 0%, transparent 60%)' }}/>

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 py-20 lg:grid-cols-[1.15fr_0.85fr]">
        <motion.div initial="hidden" animate="show" className="max-w-3xl">
          <motion.div
            variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { delay: 0.06, duration: 0.6, ease: [0.22, 1, 0.36, 1] } } }}
            className="mb-7 inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/[0.07] px-4 py-2 text-xs font-semibold text-sky-200 backdrop-blur"
          >
            <Sparkles size={14} className="text-sky-400"/>
            Hybrid 21-Landmark + Video Sequence AI Studio
          </motion.div>

          <motion.h1
            variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { delay: 0.14, duration: 0.6, ease: [0.22, 1, 0.36, 1] } } }}
            className="text-5xl font-semibold leading-[1.06] text-white sm:text-7xl"
          >
            AI-Based <span className="text-gradient">Sign Language</span> Recognition
          </motion.h1>

          <motion.p
            variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { delay: 0.22, duration: 0.6, ease: [0.22, 1, 0.36, 1] } } }}
            className="mt-6 max-w-2xl text-lg leading-8 text-slate-300"
          >
            Sign single letters or full multi-sign sentences via live webcam, video upload, or photos. SignSpeak tracks 21 3D hand landmarks cleanly in real time and speaks every translated phrase aloud.
          </motion.p>

          <motion.div
            variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { delay: 0.3, duration: 0.6, ease: [0.22, 1, 0.36, 1] } } }}
            className="mt-9 flex flex-wrap gap-4"
          >
            <Link to={user ? '/sentence-builder' : '/login'} className="btn-primary !rounded-full">
              {user ? 'Open Video Sentence Studio' : 'Launch with Google / Email'} <ArrowRight size={18}/>
            </Link>
            <Link to={user ? '/prediction' : '#alphabet-explorer'} className="btn-ghost !rounded-full">
              {user ? <><Camera size={17}/> Single Sign Console</> : 'Explore 24 Hand Signs'}
            </Link>
          </motion.div>

          <motion.div
            variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { delay: 0.38, duration: 0.6, ease: [0.22, 1, 0.36, 1] } } }}
            className="mt-12 grid max-w-3xl gap-3 sm:grid-cols-3"
          >
            {chips.map(({ icon: Icon, label }) => (
              <div key={label} className="glass flex items-center gap-3 px-4 py-3.5 text-sm font-medium text-slate-200 hover:-translate-y-0.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-400/10 text-sky-300">
                  <Icon size={16}/>
                </span>
                <span>{label}</span>
              </div>
            ))}
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ delay: 0.24, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="glass relative hidden overflow-hidden p-7 lg:block"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-sky-300">
              <Cpu size={14}/> Real-Time Pose Pipeline
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[10px] font-bold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"/> ACTIVE
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={current.letter}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28 }}
              className="mt-6 grid grid-cols-[124px_1fr] items-center gap-6"
            >
              <div className="relative grid h-30 w-30 place-items-center rounded-2xl border border-teal-400/35 bg-gradient-to-br from-violet-500/20 via-sky-500/15 to-teal-400/15 shadow-[0_0_40px_rgba(56,189,248,0.18)]">
                <span className="font-display text-6xl font-bold text-gradient">{current.letter}</span>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-slate-400">Detected Gesture</span>
                  <span className="text-xs font-semibold tabular-nums text-teal-300">{current.conf.toFixed(1)}%</span>
                </div>
                <p className="mt-1.5 text-lg font-semibold text-white">Letter "{current.letter}"</p>
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-violet-400 via-sky-400 to-teal-300"
                    initial={{ width: 0 }}
                    animate={{ width: `${current.conf}%` }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                  />
                </div>
                <p className="mt-2.5 text-xs leading-5 text-slate-400">{current.cue}</p>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="mt-6 grid grid-cols-3 gap-3 text-center text-xs">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
              <strong className="block text-base font-semibold text-white">21</strong>
              <span className="text-slate-400">3D Joints</span>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
              <strong className="block text-base font-semibold text-white">24</strong>
              <span className="text-slate-400">Static Signs</span>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
              <strong className="block text-base font-semibold text-white">Video</strong>
              <span className="text-slate-400">Sentence Mode</span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
