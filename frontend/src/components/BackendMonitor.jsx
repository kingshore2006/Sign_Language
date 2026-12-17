import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Activity, Cpu, Database, Radio } from 'lucide-react'
import { monitorPanel } from '../motion/variants.js'
import { subscribeMonitorEvents } from '../services/monitorEventBus.js'

const WINDOW_MS = 5000
const MAX_TIMELINE = 42
const MAX_LOGS = 42
const STAGES = [
  { key: 'landmarks', label: 'LANDMARKS' },
  { key: 'classifier', label: 'CLASSIFIER' },
  { key: 'buffer', label: 'BUFFER' },
  { key: 'sentence', label: 'SENTENCE' },
]

function eventTime(event) {
  const parsed = Date.parse(event.timestamp)
  return Number.isFinite(parsed) ? parsed : Date.now()
}

function formatTime(timestamp) {
  const date = new Date(timestamp)
  return `${date.toLocaleTimeString([], { hour12: false })}.${String(date.getMilliseconds()).padStart(3, '0')}`
}

function waveformPoints(samples, now) {
  const visible = samples.filter((sample) => now - sample.at <= WINDOW_MS)
  if (!visible.length) return ''
  if (visible.length === 1) return `0,80 ${300},${80 - visible[0].confidence * 68}`
  return visible.map((sample, index) => {
    const x = (index / (visible.length - 1)) * 300
    const y = 80 - sample.confidence * 68
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
}

function stageForEvent(event) {
  if (event.stage === 'landmarks') return 'landmarks'
  if (event.stage === 'classifier' || event.type === 'prediction') return 'classifier'
  if (event.stage === 'buffer' || event.type === 'buffer' || event.type === 'commit_word' || event.type === 'debounce') return 'buffer'
  if (event.stage === 'sentence' || event.type === 'sentence_ready') return 'sentence'
  return null
}

export default function BackendMonitor({ initialBuffer = '', initialSentence = '' }) {
  const [events, setEvents] = useState([])
  const [timeline, setTimeline] = useState([])
  const [samples, setSamples] = useState([])
  const [buffer, setBuffer] = useState(initialBuffer)
  const [sentence, setSentence] = useState(initialSentence)
  const [activeStages, setActiveStages] = useState({})
  const [landmarksSupported, setLandmarksSupported] = useState(false)
  const [lowConfidence, setLowConfidence] = useState(false)
  const [pulseId, setPulseId] = useState(0)
  const [framesPerSecond, setFramesPerSecond] = useState(0)
  const terminalRef = useRef(null)
  const stageTimers = useRef(new Map())
  const warningTimer = useRef(null)
  const pulseTimer = useRef(null)
  const frameTimes = useRef([])
  const [clock, setClock] = useState(Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeMonitorEvents((batch) => {
      const stamped = batch.map((event, index) => ({
        ...event,
        id: `${event.timestamp || Date.now()}-${index}-${Math.random()}`,
        at: eventTime(event),
      }))
      const predictions = stamped.filter((event) => (
        event.type === 'prediction' || event.type === 'low_confidence'
      ))

      setEvents((current) => [...current, ...stamped].slice(-MAX_LOGS))
      if (predictions.length) {
        setTimeline((current) => [...current, ...predictions].slice(-MAX_TIMELINE))
        setSamples((current) => [...current, ...predictions
          .filter((event) => Number.isFinite(Number(event.confidence)))
          .map((event) => ({ at: event.at, confidence: Number(event.confidence) }))])
      }

      const arrivals = stamped.filter((event) => event.type === 'frame')
      if (arrivals.length) {
        const now = arrivals[arrivals.length - 1].at
        frameTimes.current = [...frameTimes.current, ...arrivals.map((event) => event.at)]
          .filter((at) => now - at <= 1000)
        setFramesPerSecond(frameTimes.current.length)
      }

      for (const event of stamped) {
        const stage = stageForEvent(event)
        if (stage === 'landmarks' && event.state !== 'unavailable') {
          setLandmarksSupported(true)
        }
        if (stage && !(stage === 'landmarks' && event.state === 'unavailable')) {
          setActiveStages((current) => ({ ...current, [stage]: event.id }))
          const previousTimer = stageTimers.current.get(stage)
          if (previousTimer) window.clearTimeout(previousTimer)
          stageTimers.current.set(stage, window.setTimeout(() => {
            setActiveStages((current) => ({ ...current, [stage]: null }))
          }, 100))
        }

        if (event.type === 'buffer') {
          setBuffer(event.letterBuffer || '')
          setSentence(event.sentence || (event.words || []).join(' '))
        } else if (event.type === 'sentence_ready') {
          setSentence(event.sentence || '')
          setPulseId((current) => current + 1)
          if (pulseTimer.current) window.clearTimeout(pulseTimer.current)
          pulseTimer.current = window.setTimeout(() => setPulseId(0), 400)
        } else if (event.type === 'low_confidence') {
          setLowConfidence(true)
          if (warningTimer.current) window.clearTimeout(warningTimer.current)
          warningTimer.current = window.setTimeout(() => setLowConfidence(false), 200)
        }
      }
    })

    return () => {
      unsubscribe()
      for (const timer of stageTimers.current.values()) window.clearTimeout(timer)
      stageTimers.current.clear()
      if (warningTimer.current) window.clearTimeout(warningTimer.current)
      if (pulseTimer.current) window.clearTimeout(pulseTimer.current)
    }
  }, [])

  useEffect(() => {
    if (terminalRef.current) terminalRef.current.scrollTop = terminalRef.current.scrollHeight
  }, [events])

  useEffect(() => {
    setSamples((current) => current.filter((sample) => Date.now() - sample.at <= WINDOW_MS))
    frameTimes.current = frameTimes.current.filter((at) => Date.now() - at <= 1000)
    setFramesPerSecond(frameTimes.current.length)
  }, [clock])

  const points = useMemo(() => waveformPoints(samples, clock), [samples, clock])
  const latestConfidence = samples.at(-1)?.confidence ?? 0
  const gaugeRatio = Math.max(0, Math.min(1, framesPerSecond / 10))
  return (
    <motion.section
      className="signal-monitor"
      variants={monitorPanel}
      initial="hidden"
      animate="visible"
      exit="exit"
      layout
      aria-label="Backend signal monitor"
    >
      <AnimatePresence>
        {pulseId > 0 && (
          <motion.div
            key={pulseId}
            className="signal-event-flash"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {lowConfidence && (
          <motion.div
            className="signal-low-confidence"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
          >
            ⚠ LOW CONF
          </motion.div>
        )}
      </AnimatePresence>
      <div className="signal-monitor-header">
        <div className="signal-monitor-title"><Activity size={15}/> BACKEND MONITOR <span>· SIGNAL CONSOLE</span></div>
        <span className="signal-monitor-label">EVENTS {events.length} / 30 FPS UI CAP</span>
      </div>

      <div className="signal-monitor-grid">
        <div className="signal-monitor-block">
          <div className="signal-monitor-label"><span>INFERENCE TIMELINE</span><span>{timeline.length} CAPTURES</span></div>
          <div className="signal-bars" aria-label="Prediction confidence timeline">
            <AnimatePresence initial={false}>
              {timeline.map((event, index) => {
                const confidence = Math.max(0.035, Math.min(1, Number(event.confidence || 0)))
                return (
                  <motion.div
                    className="signal-bar"
                    key={event.id}
                    title={`${event.letter || '?'} · ${(confidence * 100).toFixed(1)}%`}
                    style={{
                      height: `${Math.max(4, confidence * 72)}px`,
                      backgroundColor: confidence > 0.85 ? 'var(--signal-green)' : 'var(--signal-magenta)',
                      opacity: Math.max(0.22, 1 - ((timeline.length - index - 1) * 0.025)),
                    }}
                    initial={{ opacity: 0, scaleY: 0, x: 8 }}
                    animate={{ opacity: Math.max(0.22, 1 - ((timeline.length - index - 1) * 0.025)), scaleY: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.16 }}
                  />
                )
              })}
            </AnimatePresence>
          </div>
        </div>

        <div className="signal-monitor-block">
          <div className="signal-monitor-label"><span>CONFIDENCE · LAST 5 SEC</span><span>{(latestConfidence * 100).toFixed(1)}%</span></div>
          <svg className="signal-waveform" viewBox="0 0 300 90" preserveAspectRatio="none" role="img" aria-label="Confidence waveform">
            <path d="M0 12H300 M0 45H300 M0 78H300" stroke="#1b2821" strokeWidth="1"/>
            {points && (
              <>
                <polyline points={points} fill="none" stroke="var(--signal-green)" strokeOpacity="0.18" strokeWidth="6"/>
                <motion.polyline
                  key={points}
                  points={points}
                  fill="none"
                  stroke="var(--signal-green)"
                  strokeWidth="2"
                  strokeLinejoin="miter"
                  strokeLinecap="square"
                  initial={{ pathLength: 0, opacity: 0.55 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.18 }}
                />
              </>
            )}
          </svg>
        </div>

        <div className="signal-monitor-block">
          <div className="signal-monitor-label"><span>PIPELINE STAGES</span><span>100 MS EVENT FLASH</span></div>
          <div className="signal-stages">
            {STAGES.map((stage, index) => {
              const unavailable = stage.key === 'landmarks' && !landmarksSupported
              const active = Boolean(activeStages[stage.key])
              return (
                <motion.div
                  className={`signal-stage ${unavailable ? 'is-unavailable' : ''} ${active ? 'is-active' : ''}`}
                  key={stage.key}
                  animate={{ opacity: active ? 1 : unavailable ? 0.58 : 0.78, scale: active ? 1.025 : 1 }}
                  transition={{ duration: 0.1 }}
                  title={unavailable ? 'Static CNN fallback (no hand landmarks detected)' : stage.label}
                >
                  {index > 0 && <span aria-hidden="true">› </span>}{stage.label}
                  {unavailable && <small className="signal-stage-note"> N/A</small>}
                </motion.div>
              )
            })}
          </div>
          <div className="signal-buffer" aria-label="Buffered letters">
            &gt; {buffer ? `${buffer.split('').join(' ')} ` : ''}_
            <motion.span
              className="signal-cursor"
              animate={{ opacity: [1, 0, 1] }}
              transition={{ duration: 1, repeat: Infinity, ease: 'steps(2)' }}
            />
          </div>
          <div className="signal-monitor-label"><span>TEXT BUFFER</span><span>{sentence ? `SENTENCE: ${sentence}` : 'AWAITING COMMIT'}</span></div>
        </div>

        <div className="signal-monitor-block">
          <div className="signal-monitor-label"><span>THROUGHPUT</span><span>CAPTURES / SEC</span></div>
          <div className="signal-throughput">
            <svg viewBox="0 0 72 64" aria-label="Capture rate gauge">
              <circle cx="36" cy="32" r="25" fill="none" stroke="#25312c" strokeWidth="4"/>
              <motion.circle
                cx="36"
                cy="32"
                r="25"
                fill="none"
                stroke="var(--signal-green)"
                strokeWidth="4"
                strokeDasharray="1"
                strokeLinecap="square"
                pathLength="1"
                initial={{ strokeDashoffset: 1 }}
                animate={{ strokeDashoffset: 1 - gaugeRatio }}
                style={{ rotate: -90, transformOrigin: '50% 50%' }}
                transition={{ duration: 0.2 }}
              />
              <text x="36" y="36" fill="#d3ded7" fontSize="12" textAnchor="middle">{framesPerSecond}</text>
            </svg>
            <div>
              <div className="signal-throughput-value">{framesPerSecond}<small> /s</small></div>
              <div className="signal-monitor-label">{framesPerSecond ? 'PROCESSING' : 'IDLE · MANUAL CAPTURE'}</div>
            </div>
            <Cpu size={15} color="var(--signal-green)"/>
          </div>
          <div className="signal-monitor-label"><span>LAST PREDICTION</span><span>{latestConfidence ? `${(latestConfidence * 100).toFixed(1)}% CONF` : 'NO SAMPLE'}</span></div>
        </div>

        <div className="signal-monitor-block signal-log-block">
          <div className="signal-monitor-label"><span><Radio size={12}/> EVENT STREAM</span><span><Database size={12}/> MONITOR TRACE</span></div>
          <div className="signal-terminal" ref={terminalRef} role="log" aria-live="polite">
            {events.length ? events.map((event) => (
              <motion.span
                className={`signal-terminal-line ${event.type === 'low_confidence' ? 'is-warning' : ''}`}
                key={event.id}
                initial={{ clipPath: 'inset(0 100% 0 0)', opacity: 0.5 }}
                animate={{ clipPath: 'inset(0 0% 0 0)', opacity: 1 }}
                transition={{ duration: 0.24, ease: 'linear' }}
              >
                {formatTime(event.at)} | {event.message || event.type.toUpperCase()}
              </motion.span>
            )) : <span className="signal-terminal-line">READY | waiting for monitored inference…</span>}
          </div>
        </div>
      </div>
    </motion.section>
  )
}
