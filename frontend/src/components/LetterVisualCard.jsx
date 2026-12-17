import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronDown, ChevronUp, Volume2 } from 'lucide-react'
import VoiceButton from './VoiceButton.jsx'
import { speak } from '../services/speechService'

export default function LetterVisualCard({ letter, confidence = 0, top = [], autoSpeak = false }) {
  const [imageMissing, setImageMissing] = useState(false)
  const [topOpen, setTopOpen] = useState(false)

  if (!letter) return null

  const percent = Math.max(0, Math.min(100, confidence * 100))
  const ringStyle = { background: `conic-gradient(#34d399 ${percent}%, rgba(255,255,255,.08) 0)` }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 180, damping: 20, duration: 0.5 }}
      className="glass grid gap-6 p-6 md:grid-cols-[.85fr_1.15fr]"
    >
      <div className="relative grid min-h-72 place-items-center overflow-hidden rounded-2xl border border-white/10 bg-navy-900/70">
        <div aria-hidden="true" className="absolute h-52 w-52 rounded-full bg-violet-500/20 blur-3xl"/>
        {!imageMissing ? (
          <img
            src={`/images/letter-cards/${letter}.jpg`}
            alt={`Visual sign for letter ${letter}`}
            className="relative z-10 h-64 w-64 rounded-2xl object-cover"
            onError={() => setImageMissing(true)}
          />
        ) : (
          <div className="relative z-10 grid h-64 w-64 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/35 to-electric-500/20 text-center shadow-[0_0_60px_rgba(139,92,246,.25)]">
            <span className="font-display text-8xl font-bold text-gradient">{letter}</span>
          </div>
        )}
      </div>

      <div className="flex flex-col justify-center">
        {confidence < 0.6 && (
          <div className="mb-4 inline-flex w-fit items-center rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-300">
            Low confidence — try a clearer image
          </div>
        )}
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Detected letter</p>
            <h2 className="mt-2 font-display text-8xl font-bold text-gradient">{letter}</h2>
          </div>
          <div className="grid h-28 w-28 shrink-0 place-items-center rounded-full" style={ringStyle}>
            <div className="grid h-20 w-20 place-items-center rounded-full bg-navy-900 text-center">
              <div><strong className="block text-xl text-white">{percent.toFixed(1)}%</strong><span className="text-[10px] text-slate-400">confidence</span></div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <VoiceButton text={letter} label="Speak Result" autoPlay={autoSpeak}/>
          <span className="grid h-11 w-11 place-items-center rounded-full border border-white/10 text-mint-400"><Volume2 size={18} className="speech-wave"/></span>
        </div>

        {top?.length > 0 && (
          <div className="mt-5">
            <button type="button" onClick={() => setTopOpen(!topOpen)} className="flex items-center gap-2 text-sm font-semibold text-slate-300">
              Top 3 predictions {topOpen ? <ChevronUp size={16}/> : <ChevronDown size={16}/>} 
            </button>
            {topOpen && <div className="mt-3 flex flex-wrap gap-2">{top.map((item) => (
              <button key={item.letter} type="button" onClick={() => speak(item.letter)} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm">
                <strong className="text-violet-400">{item.letter}</strong><span className="ml-2 text-slate-400">{(item.confidence * 100).toFixed(1)}%</span>
              </button>
            ))}</div>}
          </div>
        )}
      </div>
    </motion.div>
  )
}
