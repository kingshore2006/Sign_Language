import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Alert, Button, Card, Collapse, Empty, InputNumber, Modal, Progress, Skeleton,
  Slider, Space, Switch, Tag, Tooltip, Typography, message,
} from 'antd'
import {
  Activity, Camera, Check, Clipboard, Cpu, Hand, History, Plus, RotateCcw,
  Settings2, Sparkles, UploadCloud, Video, VideoOff, Volume2, WandSparkles, Zap,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import BackendMonitor from '../components/BackendMonitor.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { predictImage, predictLiveFrame } from '../services/predictionService'
import { speak } from '../services/speechService'
import { publishMonitorEvent } from '../services/monitorEventBus.js'
import { ASL_CUE_MAP, ASL_LETTERS } from '../utils/aslAlphabet.js'
import {
  commitWord, createPipelineState, observePrediction, processSilence,
} from '../services/recognitionPipeline.js'
import {
  controlMotion, detectedLetter, pageSequence, panelEntrance, panelStagger, scanlineMotion, sentenceWord,
} from '../motion/variants.js'
import './Prediction.css'

const DEFAULT_SETTINGS = { threshold: 0.55, pauseMs: 2000 }

function readJSON(key, fallback) {
  try {
    const saved = localStorage.getItem(key)
    return saved ? JSON.parse(saved) : fallback
  } catch (error) {
    console.warn(`Could not restore ${key}.`, error)
    return fallback
  }
}

function percentage(value) {
  return Math.max(0, Math.min(100, Number(value || 0) * 100))
}

async function optimizeUploadFile(file, maxSide = 512) {
  if (!file || file.size < 90 * 1024) return file
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const longest = Math.max(img.naturalWidth || 0, img.naturalHeight || 0)
      if (!longest || longest <= maxSide) {
        resolve(file)
        return
      }
      const scale = maxSide / longest
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(file)
        return
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(
        (blob) => resolve(blob ? new File([blob], 'hand-sign.jpg', { type: 'image/jpeg' }) : file),
        'image/jpeg',
        0.9,
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(file)
    }
    img.src = url
  })
}

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
  [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
]

function HandLandmarkOverlay({ landmarks, persist = false }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!landmarks?.length) {
      setVisible(false)
      return undefined
    }
    setVisible(true)
    if (persist) return undefined
    const timer = window.setTimeout(() => setVisible(false), 1200)
    return () => window.clearTimeout(timer)
  }, [landmarks, persist])

  if (!landmarks?.length) return null
  const linePoints = HAND_CONNECTIONS.map(([start, end]) => (
    `${landmarks[start]?.x ?? 0},${landmarks[start]?.y ?? 0} ${landmarks[end]?.x ?? 0},${landmarks[end]?.y ?? 0}`
  ))

  return (
    <AnimatePresence>
      {visible && (
        <motion.svg
          className="hand-landmark-overlay"
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          aria-label="Hand landmarks"
        >
          {linePoints.map((points, index) => (
            <motion.polyline
              key={index}
              points={points}
              fill="none"
              stroke="var(--tactical-cyan)"
              strokeWidth="0.006"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.18 }}
            />
          ))}
          {landmarks.map((point, index) => {
            const isTip = index === 4 || index === 8 || index === 12 || index === 16 || index === 20
            return (
              <circle
                key={index}
                cx={point.x}
                cy={point.y}
                r={isTip ? '0.013' : '0.0085'}
                fill={isTip ? '#9afc55' : 'var(--tactical-cyan)'}
              />
            )
          })}
        </motion.svg>
      )}
    </AnimatePresence>
  )
}

function MotionControl({ children }) {
  return <motion.div className="motion-control" {...controlMotion}>{children}</motion.div>
}

export default function Prediction() {
  const { user, autoSpeak } = useAuth()
  const navigate = useNavigate()
  const scope = user?.id || user?.email || 'guest'
  const pipelineKey = `sign_pipeline_${scope}`
  const settingsKey = `sign_recognition_settings_${scope}`
  const motionEffectsKey = `sign_motion_effects_${scope}`
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...readJSON(settingsKey, {}),
  }))
  const [pipeline, setPipeline] = useState(() => ({
    ...createPipelineState(),
    ...readJSON(pipelineKey, {}),
  }))
  const [preview, setPreview] = useState('')
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [camera, setCamera] = useState(false)
  const [autoCapture, setAutoCapture] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [selectedGuideLetter, setSelectedGuideLetter] = useState('A')
  const [error, setError] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [monitorEnabled, setMonitorEnabled] = useState(false)
  const [motionEffects, setMotionEffects] = useState(() => readJSON(motionEffectsKey, true))
  const inputRef = useRef(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const busyRef = useRef(false)
  const pipelineRef = useRef(pipeline)
  const observedPipelineRef = useRef(pipeline)
  pipelineRef.current = pipeline
  busyRef.current = busy

  useEffect(() => {
    localStorage.setItem(pipelineKey, JSON.stringify(pipeline))
  }, [pipeline, pipelineKey])

  useEffect(() => {
    const previous = observedPipelineRef.current
    observedPipelineRef.current = pipeline
    if (!monitorEnabled) return

    if (
      pipeline.letterBuffer !== previous.letterBuffer
      || pipeline.words.length !== previous.words.length
      || pipeline.sentence !== previous.sentence
    ) {
      publishMonitorEvent({
        type: 'buffer',
        stage: 'buffer',
        message: `BUFFER > ${pipeline.letterBuffer || pipeline.words.join(' ') || '_'}`,
        letterBuffer: pipeline.letterBuffer,
        words: pipeline.words,
        sentence: pipeline.sentence,
      })
    }
    if (pipeline.words.length > previous.words.length) {
      publishMonitorEvent({
        type: 'commit_word',
        stage: 'buffer',
        message: `COMMIT word "${pipeline.words[pipeline.words.length - 1]}"`,
      })
    }
    if (pipeline.status === 'sentence-ready' && previous.status !== 'sentence-ready') {
      publishMonitorEvent({
        type: 'sentence_ready',
        stage: 'sentence',
        message: `SENTENCE ready "${pipeline.sentence}"`,
        sentence: pipeline.sentence,
      })
    }
  }, [pipeline, monitorEnabled])

  useEffect(() => {
    localStorage.setItem(settingsKey, JSON.stringify(settings))
  }, [settings, settingsKey])

  useEffect(() => {
    localStorage.setItem(motionEffectsKey, JSON.stringify(motionEffects))
    window.dispatchEvent(new CustomEvent('signspeak-motion-effects', { detail: motionEffects }))
  }, [motionEffects, motionEffectsKey])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = pipelineRef.current
      const next = processSilence(current, Date.now(), settings.pauseMs)
      if (next !== current) {
        pipelineRef.current = next
        setPipeline(next)
      }
    }, 300)
    return () => window.clearInterval(timer)
  }, [settings.pauseMs])

  useEffect(() => {
    if (camera && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => setError('The camera preview could not start.'))
    }
  }, [camera])

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  useEffect(() => () => {
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview)
  }, [preview])

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setAutoCapture(false)
    setCamera(false)
  }

  const startCamera = async () => {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access requires HTTPS or localhost. Upload an image instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      })
      streamRef.current = stream
      setCamera(true)
    } catch (cameraError) {
      setError(cameraError.name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access or upload an image.'
        : 'Camera access is unavailable on this device.')
    }
  }

  const acceptFile = useCallback(async (file, { fromCamera = false, liveScan = false } = {}) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Select an image file to recognize a sign.')
      return
    }
    if (!fromCamera) {
      setPreview((prev) => {
        if (prev.startsWith('blob:')) URL.revokeObjectURL(prev)
        return URL.createObjectURL(file)
      })
    }
    setBusy(true)
    setError('')
    try {
      const uploadFile = fromCamera ? file : await optimizeUploadFile(file)
      const response = liveScan
        ? await predictLiveFrame(uploadFile)
        : await predictImage(uploadFile, { monitor: monitorEnabled })
      const prediction = response.data
      setResult(prediction)
      const hasHand = !prediction.no_hand_detected && prediction.predicted_letter && prediction.predicted_letter !== '?'
      if (hasHand) {
        setSelectedGuideLetter(prediction.predicted_letter)
      }
      if (motionEffects && hasHand) {
        window.dispatchEvent(new CustomEvent('signspeak-pulse', {
          detail: { letter: prediction.predicted_letter },
        }))
      }
      if (autoSpeak && hasHand && prediction.confidence > settings.threshold) {
        speak(prediction.predicted_letter)
      }
      if (monitorEnabled) {
        response.data.monitor_events?.forEach(publishMonitorEvent)
      }
      const observation = observePrediction(
        pipelineRef.current,
        prediction.top_predictions || [],
        Date.now(),
        { threshold: settings.threshold },
      )
      if (monitorEnabled && !observation.accepted && observation.state.status === 'uncertain') {
        const backendReportedLowConfidence = response.data.monitor_events
          ?.some((event) => event.type === 'low_confidence')
        if (!backendReportedLowConfidence) {
          publishMonitorEvent({
            type: 'low_confidence',
            stage: 'classifier',
            message: `LOW CONF "${prediction.predicted_letter}" conf=${prediction.confidence.toFixed(3)}`,
            letter: prediction.predicted_letter,
            confidence: prediction.confidence,
          })
        }
      } else if (monitorEnabled && !observation.accepted) {
        publishMonitorEvent({ type: 'debounce', stage: 'buffer', message: 'DEBOUNCE skip (dup)' })
      }
      pipelineRef.current = observation.state
      setPipeline(observation.state)
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Recognition service is unavailable. The offline app shell does not include model inference.')
    } finally {
      setBusy(false)
    }
  }, [autoSpeak, monitorEnabled, motionEffects, settings.threshold])

  const captureFrame = useCallback((options) => {
    const liveScan = Boolean(options && options.liveScan === true)
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !video.videoWidth || busyRef.current) return
    const longest = Math.max(video.videoWidth, video.videoHeight)
    const scale = longest > 448 ? 448 / longest : 1
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
    const ctx = canvas.getContext('2d')
    // Mirror horizontally to match the self-view preview so right-hand signs stay natural
    ctx.save()
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    ctx.restore()
    canvas.toBlob((blob) => {
      if (blob) acceptFile(new File([blob], 'captured-sign.jpg', { type: 'image/jpeg' }), { fromCamera: true, liveScan })
    }, 'image/jpeg', 0.82)
  }, [acceptFile])

  useEffect(() => {
    if (!camera || !autoCapture) return undefined
    const timer = window.setInterval(() => {
      captureFrame({ liveScan: true })
    }, 400)
    return () => window.clearInterval(timer)
  }, [camera, autoCapture, captureFrame])

  const commitSpace = () => {
    const next = commitWord(pipelineRef.current)
    pipelineRef.current = next
    setPipeline(next)
  }

  const clear = () => {
    stopCamera()
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview)
    setPreview('')
    setResult(null)
    setError('')
    const next = createPipelineState()
    pipelineRef.current = next
    setPipeline(next)
    localStorage.removeItem(pipelineKey)
    if (inputRef.current) inputRef.current.value = ''
  }

  const copySentence = async () => {
    const text = pipeline.sentence || [...pipeline.words, pipeline.letterBuffer].filter(Boolean).join(' ')
    if (!text) {
      message.info('There is no sentence to copy yet.')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      message.success('Sentence copied.')
    } catch {
      message.error('Clipboard access is unavailable in this browser.')
    }
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setDragOver(false)
    const file = event.dataTransfer?.files?.[0]
    if (file) acceptFile(file)
  }

  const statusLabel = {
    listening: 'LISTENING',
    processing: 'ASSEMBLING',
    uncertain: 'UNCERTAIN',
    'sentence-ready': 'SENTENCE READY',
  }[pipeline.status] || 'LISTENING'

  const visibleSentence = pipeline.sentence
    || [...pipeline.words, pipeline.letterBuffer].filter(Boolean).join(' ')
  const displayResult = result || (pipeline.topPredictions[0] ? {
    predicted_letter: pipeline.topPredictions[0].letter,
    confidence: pipeline.topPredictions[0].confidence,
  } : null)
  const resolvedLetter = (
    displayResult?.predicted_letter && displayResult.predicted_letter !== '?'
      ? displayResult.predicted_letter
      : pipeline.topPredictions?.[0]?.letter || ''
  )
  const hasDetectedLetter = Boolean(resolvedLetter && !result?.no_hand_detected)
  const isAcceptedLetter = hasDetectedLetter && displayResult.confidence > settings.threshold

  const liveLabel = busy ? 'PROCESSING' : camera ? (autoCapture ? 'AUTO-SCAN' : 'LIVE') : 'SYSTEM READY'
  const activeLandmarks = result?.landmarks || null

  return (
    <DashboardLayout>
      <motion.div
        className="recognition-shell"
        variants={pageSequence}
        initial="hidden"
        animate="visible"
      >
        <motion.header className="recognition-heading" variants={panelEntrance} layout>
          <div>
            <Typography.Text className="ops-overline">HYBRID LANDMARK + CNN RECOGNITION · STATIC ASL A–Y</Typography.Text>
            <Typography.Title level={2}>Recognition console</Typography.Title>
            <Typography.Text type="secondary">Upload any hand sign photo or capture live webcam · 21-point hand skeleton isolation · J and Z excluded</Typography.Text>
          </div>
          <Space wrap>
            <span className="tactical-live" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                {busy
                  ? <motion.i key="busy" className="tactical-processing-ring" initial={{ opacity: 0 }} animate={{ opacity: 1, rotate: 360 }} exit={{ opacity: 0 }} transition={{ rotate: { duration: 0.7, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.1 } }}/>
                  : <motion.i key="ready" className="tactical-live-dot" animate={{ scale: motionEffects && camera ? [1, 1.15, 1] : 1, opacity: motionEffects ? [0.8, 1, 0.8] : 1 }} transition={{ duration: 2, repeat: motionEffects && camera ? Infinity : 0, ease: 'easeInOut' }}/>}
              </AnimatePresence>
              {liveLabel}
            </span>
            <Tag color={pipeline.status === 'uncertain' ? 'warning' : pipeline.status === 'sentence-ready' ? 'success' : 'processing'}>{statusLabel}</Tag>
            <Tag color="default">CONFIDENCE &gt; {Math.round(settings.threshold * 100)}%</Tag>
          </Space>
        </motion.header>

        <motion.div className="recognition-grid" variants={panelStagger} initial="hidden" animate="visible" layout>
          <motion.div variants={panelEntrance} layout>
            <Card className="recognition-card camera-card" variant="borderless">
              <div className="recognition-card-heading">
                <span><Camera size={17}/> CAMERA / HAND SIGN INPUT</span>
                <Space size={8}>
                  {camera && (
                    <Space size={6} style={{ fontSize: 11, color: '#9ed8d0' }}>
                      <Zap size={13}/>
                      <span>Auto-scan</span>
                      <Switch size="small" checked={autoCapture} onChange={setAutoCapture}/>
                    </Space>
                  )}
                  <Tag color={camera ? 'success' : 'default'}>{camera ? 'CAMERA ACTIVE' : 'DROP OR UPLOAD'}</Tag>
                </Space>
              </div>
              <div
                className={`camera-stage ${camera ? 'is-live' : ''} ${dragOver ? 'is-drag-over' : ''}`}
                onDragOver={(event) => { event.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                {camera ? (
                  <>
                    <video ref={videoRef} autoPlay muted playsInline aria-label="Live camera preview"/>
                    {motionEffects && <motion.div className="camera-scanline" {...scanlineMotion} aria-hidden="true"/>}
                    <div className="frame-guide" aria-hidden="true">
                      {[0, 1, 2, 3].map((corner) => (
                        motionEffects
                          ? <motion.i key={corner} animate={{ opacity: [0.48, 0.9, 0.48], scale: [0.96, 1, 0.96] }} transition={{ duration: 2.4, delay: corner * 0.1, repeat: Infinity, ease: 'easeInOut' }}/>
                          : <i key={corner}/>
                      ))}
                    </div>
                    <HandLandmarkOverlay landmarks={activeLandmarks} persist/>
                    <div className="camera-caption">{autoCapture ? 'AUTO-SCAN ACTIVE · HOLD SIGN STEADY' : 'FRAME GUIDE · CAPTURE TO CLASSIFY'}</div>
                    <MotionControl>
                      <Button className="capture-button" type="primary" icon={<Camera size={16}/>} loading={busy} onClick={captureFrame}>Capture frame</Button>
                    </MotionControl>
                  </>
                ) : preview ? (
                  <div className="camera-preview-wrap">
                    <img className="camera-image" src={preview} alt="Captured hand sign"/>
                    <HandLandmarkOverlay landmarks={activeLandmarks} persist/>
                    <div className="camera-caption">
                      {activeLandmarks?.length ? `21 HAND LANDMARKS DETECTED${result?.handedness ? ` · ${result.handedness.toUpperCase()}` : ''}` : 'ANALYZED IMAGE'}
                    </div>
                  </div>
                ) : (
                  <Empty
                    image={<span className="camera-empty-icon"><UploadCloud size={34}/></span>}
                    description={(
                      <div className="space-y-2">
                        <span className="block">Drag &amp; drop a hand sign photo here, or use Upload / Start camera</span>
                        <Button size="small" type="primary" ghost onClick={() => inputRef.current?.click()}>Choose hand photo</Button>
                      </div>
                    )}
                  />
                )}
                {busy && (
                  <div className="camera-loading">
                    <Skeleton active paragraph={{ rows: 1 }}/>
                    <span>Detecting hand landmarks &amp; classifying sign…</span>
                  </div>
                )}
              </div>

              <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-3">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-wider text-slate-300">
                  <span className="flex items-center gap-1.5"><Hand size={14} className="text-teal-300"/> QUICK ASL SIGN REFERENCE</span>
                  <span className="text-slate-400">{selectedGuideLetter}: {ASL_CUE_MAP[selectedGuideLetter]}</span>
                </div>
                <div className="reference-strip">
                  {ASL_LETTERS.map(({ letter }) => (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => { setSelectedGuideLetter(letter); speak(letter) }}
                      className={`reference-chip ${selectedGuideLetter === letter ? 'is-active' : ''}`}
                      title={ASL_CUE_MAP[letter]}
                    >
                      <strong className="text-xs">{letter}</strong>
                    </button>
                  ))}
                </div>
              </div>

              <canvas ref={canvasRef} hidden/>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => acceptFile(event.target.files?.[0])}
              />
            </Card>
          </motion.div>

          <motion.div className="recognition-side" variants={panelStagger} layout>
            <motion.div variants={panelEntrance} layout>
              <Card className="recognition-card output-card" variant="borderless">
                <div className="recognition-card-heading">
                  <span><WandSparkles size={17}/> RECOGNITION OUTPUT</span>
                  {busy && <Tag color="processing">PROCESSING</Tag>}
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  {displayResult ? (
                    <motion.div
                      key={`${displayResult.predicted_letter}-${result?.created_at || ''}`}
                      className="detected-result"
                      variants={detectedLetter}
                      initial="hidden"
                      animate="visible"
                      exit={{ opacity: 0, scale: 0.94 }}
                    >
                      <motion.div
                        className={`detected-letter ${!isAcceptedLetter ? 'is-uncertain' : ''}`}
                        animate={{ boxShadow: ['0 0 0 rgba(60,228,208,0)', '0 0 26px rgba(60,228,208,.42)', '0 0 0 rgba(60,228,208,0)'] }}
                        transition={{ duration: 0.55 }}
                      >
                        {hasDetectedLetter ? resolvedLetter : '?'}
                      </motion.div>
                      <div className="detected-meta">
                        <Typography.Text type="secondary">TOP DETECTED LETTER</Typography.Text>
                        <Typography.Title level={3}>{hasDetectedLetter ? resolvedLetter : 'Show hand sign'}</Typography.Title>
                        <div className="confidence-track" aria-label={`Confidence ${percentage(displayResult.confidence).toFixed(1)} percent`}>
                          <motion.div className="confidence-fill" initial={{ scaleX: 0 }} animate={{ scaleX: percentage(displayResult.confidence) / 100 }} transition={{ duration: 0.42, ease: 'easeOut' }}/>
                          {motionEffects && <motion.div className="confidence-shimmer" animate={{ x: ['-25%', '260%'] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }}/>}
                        </div>
                        <span className="confidence-value">{percentage(displayResult.confidence).toFixed(1)}% confidence</span>
                        <Typography.Text type="secondary" className="block">
                          {result?.no_hand_detected
                            ? 'No hand landmarks found — keep full hand inside frame with front lighting'
                            : isAcceptedLetter
                              ? 'Confidence accepted'
                              : `Best match shown (${Math.round(settings.threshold * 100)}% lock threshold)`}
                        </Typography.Text>
                        {result?.engine && (
                          <div className="engine-badge">
                            <Cpu size={12}/> {result.engine}
                          </div>
                        )}
                        <div className="result-actions">
                          <Button size="small" type="primary" ghost icon={<Volume2 size={14}/>} onClick={() => speak(resolvedLetter || displayResult.predicted_letter)}>
                            Speak "{resolvedLetter || displayResult.predicted_letter}"
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div className="output-empty" key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                      <motion.span className="output-radar" animate={motionEffects ? { scale: [1, 1.05, 1], opacity: [0.75, 1, 0.75] } : { scale: 1, opacity: 1 }} transition={{ duration: 3, repeat: motionEffects ? Infinity : 0 }}><Sparkles size={27}/></motion.span>
                      <Typography.Title level={4}>Ready to interpret</Typography.Title>
                      <Typography.Text type="secondary">Drop or upload any hand sign photo, or start your webcam for live detection.</Typography.Text>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="top-predictions">
                  <div className="subsection-title">TOP THREE CANDIDATES</div>
                  {pipeline.topPredictions.length ? pipeline.topPredictions.map((item, index) => (
                    <div className={`candidate-row ${index === 0 && displayResult?.confidence > settings.threshold ? 'is-winner' : ''}`} key={`${item.letter}-${index}`}>
                      <span className="candidate-rank">0{index + 1}</span>
                      <strong>{item.letter}</strong>
                      <Progress percent={percentage(item.confidence)} showInfo={false} size="small"/>
                      <small>{percentage(item.confidence).toFixed(1)}%</small>
                    </div>
                  )) : <Typography.Text type="secondary">No candidates yet</Typography.Text>}
                </div>
              </Card>
            </motion.div>

            <motion.div variants={panelEntrance} layout>
              <Card className="recognition-card sentence-card" variant="borderless">
                <div className="recognition-card-heading">
                  <span><WandSparkles size={17}/> SENTENCE ASSEMBLY</span>
                  <Space size={8}>
                    {visibleSentence && (
                      <Button size="small" type="text" icon={<Volume2 size={14}/>} onClick={() => speak(visibleSentence)}>
                        Speak
                      </Button>
                    )}
                    {pipeline.status === 'sentence-ready' && <Check size={17} className="sentence-check"/>}
                  </Space>
                </div>
                <div className={`sentence-display ${visibleSentence ? 'has-content' : ''}`}>
                  {visibleSentence
                    ? visibleSentence.split(' ').map((word, index) => (
                      <motion.span
                        className="sentence-word"
                        key={`${word}-${index}`}
                        variants={sentenceWord}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                      >
                        {word}
                      </motion.span>
                    ))
                    : <span className="sentence-placeholder">Your sentence will build here…</span>}
                </div>
                {pipeline.letterBuffer && (
                  <div className="word-building">
                    <span>WORD IN PROGRESS</span>
                    <strong>{pipeline.letterBuffer.split('').join(' ')}</strong>
                  </div>
                )}
                <Typography.Text type="secondary" className="sentence-hint">
                  Pause for {settings.pauseMs / 1000}s to complete the sentence, or use Add space between words.
                </Typography.Text>
              </Card>
            </motion.div>

            <motion.div variants={panelEntrance} layout>
              <Collapse
                className="review-collapse"
                items={[{
                  key: 'review',
                  label: `REVIEW QUEUE · ${pipeline.review.length}`,
                  children: pipeline.review.length
                    ? <div className="review-list">{pipeline.review.slice(0, 8).map((entry, index) => (
                        <div className="review-entry" key={`${entry.at}-${index}`}>
                          <Tag color={entry.type === 'corrected' ? 'processing' : 'warning'}>{entry.type === 'corrected' ? 'CORRECTED' : 'LOW CONFIDENCE'}</Tag>
                          <span>{entry.type === 'corrected' ? `${entry.original} → ${entry.corrected}` : `${entry.letter} · ${percentage(entry.confidence).toFixed(1)}%`}</span>
                        </div>
                      ))}</div>
                    : <Typography.Text type="secondary">Low-confidence and corrected phrases appear here.</Typography.Text>,
                }]}
              />
            </motion.div>
          </motion.div>
        </motion.div>

        <AnimatePresence>
          {error && <motion.div variants={panelEntrance} initial="hidden" animate="visible" exit="hidden"><Alert className="recognition-error" type="error" showIcon message={error} closable onClose={() => setError('')}/></motion.div>}
        </AnimatePresence>

        <motion.div className="recognition-controls" variants={panelEntrance} initial="hidden" animate="visible">
          <MotionControl><Button
            type={camera ? 'default' : 'primary'}
            icon={camera ? <VideoOff size={17}/> : <Video size={17}/>}
            onClick={camera ? stopCamera : startCamera}
          >
            {camera ? 'Stop camera' : 'Start camera'}
          </Button></MotionControl>
          <MotionControl><Button icon={<Plus size={17}/>} onClick={commitSpace} disabled={!pipeline.letterBuffer}>Add space</Button></MotionControl>
          <MotionControl><Button icon={<RotateCcw size={17}/>} onClick={clear}>Clear</Button></MotionControl>
          <MotionControl><Button icon={<Clipboard size={17}/>} onClick={copySentence}>Copy sentence</Button></MotionControl>
          <MotionControl><Button icon={<Settings2 size={17}/>} onClick={() => setSettingsOpen(true)}>Settings</Button></MotionControl>
          <MotionControl><Button icon={<History size={17}/>} onClick={() => navigate('/history')}>History</Button></MotionControl>
          <MotionControl><Button icon={<Sparkles size={17}/>} onClick={() => navigate('/sentence-builder')}>Video Sentence</Button></MotionControl>
          <Space className="monitor-toggle" size={7}><Activity size={15}/><span>Backend Monitor</span><Switch checked={monitorEnabled} onChange={setMonitorEnabled} size="small" aria-label="Backend Monitor"/></Space>
          <MotionControl><Button className="upload-control" icon={<UploadCloud size={16}/>} onClick={() => inputRef.current?.click()}>Upload image</Button></MotionControl>
        </motion.div>

        <AnimatePresence>
          {monitorEnabled && (
            <BackendMonitor
              key="backend-monitor"
              initialBuffer={pipeline.letterBuffer}
              initialSentence={pipeline.sentence}
            />
          )}
        </AnimatePresence>

        <Modal
          title="Recognition settings"
          open={settingsOpen}
          onCancel={() => setSettingsOpen(false)}
          onOk={() => setSettingsOpen(false)}
          okText="Save settings"
        >
          <div className="settings-field">
            <label htmlFor="confidence-threshold">Minimum confidence · {Math.round(settings.threshold * 100)}%</label>
            <Slider
              id="confidence-threshold"
              min={0.45}
              max={0.99}
              step={0.01}
              value={settings.threshold}
              onChange={(threshold) => setSettings({ ...settings, threshold })}
            />
          </div>
          <div className="settings-field settings-toggle-row">
            <label htmlFor="hud-effects">Decorative HUD &amp; neural aura motion</label>
            <Switch id="hud-effects" checked={motionEffects} onChange={setMotionEffects}/>
            <Typography.Text type="secondary">Disables neural constellation animation, ambient drift, scan sweeps, breathing indicators, and shimmer.</Typography.Text>
          </div>
          <div className="settings-field">
            <label htmlFor="sentence-pause">Pause to complete sentence</label>
            <Space>
              <InputNumber
                id="sentence-pause"
                min={1}
                max={5}
                value={settings.pauseMs / 1000}
                onChange={(seconds) => seconds && setSettings({ ...settings, pauseMs: seconds * 1000 })}
              />
              <Typography.Text type="secondary">seconds</Typography.Text>
              <Tooltip title="The static letter model cannot recognize a space gesture. Add space between words manually.">
                <Typography.Text type="secondary">Space gesture unavailable</Typography.Text>
              </Tooltip>
            </Space>
          </div>
        </Modal>
      </motion.div>
    </DashboardLayout>
  )
}
