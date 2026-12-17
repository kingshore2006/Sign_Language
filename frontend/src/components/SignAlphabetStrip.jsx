import { useState } from 'react'
import { Sparkles, Volume2 } from 'lucide-react'
import { speak } from '../services/speechService'
import { ASL_CUE_MAP } from '../utils/aslAlphabet'

const FALLBACK_CLASSES = ['A','B','C','D','E','F','G','H','I','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y']

export default function SignAlphabetStrip({ letters, className = '', interactive = true }) {
  const supported = letters?.length === 24 ? letters : FALLBACK_CLASSES
  const [missing, setMissing] = useState(() => new Set())
  const [selected, setSelected] = useState('A')

  const selectLetter = (letter) => {
    setSelected(letter)
    speak(letter)
  }

  return (
    <div className={className}>
      {interactive && (
        <div className="mb-5 flex flex-col items-start justify-between gap-4 rounded-2xl border border-electric-400/20 bg-white/[0.03] p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-500/30 to-electric-500/20 shadow-[0_0_24px_rgba(139,92,246,0.28)]">
              {!missing.has(selected) ? (
                <img
                  src={`/images/letter-cards/${selected}.jpg`}
                  alt={`Sign for ${selected}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-display text-3xl font-bold text-white">{selected}</span>
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-electric-400">
                <Sparkles size={13}/> Hand posture guide · Letter {selected}
              </div>
              <p className="mt-1 text-sm text-slate-200">{ASL_CUE_MAP[selected] || `Static hand sign for ${selected}.`}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => speak(selected)}
            className="btn-speak !px-4 !py-2 text-xs shrink-0"
          >
            <Volume2 size={15}/> Hear "{selected}"
          </button>
        </div>
      )}

      <div className="grid grid-flow-col auto-cols-[72px] snap-x gap-3 overflow-x-auto pb-3 md:grid-flow-row md:grid-cols-8 md:auto-cols-auto md:overflow-visible">
        {supported.map((letter) => {
          const isSelected = interactive && selected === letter
          return (
            <button
              key={letter}
              type="button"
              onClick={() => selectLetter(letter)}
              className={`glass group snap-start p-2 text-center transition duration-300 hover:-translate-y-1 ${isSelected ? 'border-electric-400/70 shadow-[0_0_22px_rgba(56,189,248,0.28)]' : 'hover:border-violet-400/40'}`}
              title={`Inspect and hear letter ${letter}`}
            >
              <div className="relative grid h-14 w-full place-items-center overflow-hidden rounded-lg bg-gradient-to-br from-violet-500/35 to-electric-500/20">
                {!missing.has(letter) ? (
                  <img
                    src={`/images/letter-cards/${letter}.jpg`}
                    alt={`Sign for letter ${letter}`}
                    className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-110"
                    onError={(event) => {
                      event.currentTarget.style.display = 'none'
                      setMissing((current) => new Set([...current, letter]))
                    }}
                  />
                ) : null}
                <div className="absolute inset-0 bg-navy-950/35 transition group-hover:bg-navy-950/20"/>
                <span className="relative font-display text-2xl font-bold text-white drop-shadow">{letter}</span>
                <Volume2 size={10} className="absolute bottom-1 right-1 text-slate-200 opacity-0 transition group-hover:opacity-100"/>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
