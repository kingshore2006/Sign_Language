import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button, Card, Collapse, Empty, Progress, Space, Tag, Typography, message } from 'antd'
import { motion } from 'framer-motion'
import {
  Camera, CheckCircle2, Copy, Film, Hand, Images, Play, RotateCcw,
  Sparkles, Square, Undo2, UploadCloud, Video, VideoOff, Volume2, WandSparkles,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout.jsx'
import VoiceButton from '../components/VoiceButton.jsx'
import { speak } from '../services/speechService'
import { predictLiveFrame, predictSequence, predictVideo } from '../services/predictionService'
import { useAuth } from '../context/AuthContext.jsx'
import { ASL_CUE_MAP } from '../utils/aslAlphabet.js'
import './SentenceBuilder.css'

const LETTERS = ['A','B','C','D','E','F','G','H','I','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y']
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15],
  [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
]

function LiveHandOverlay({ landmarks }) {
  if (!landmarks?.length) return null
  return (
    <svg className="hand-landmark-overlay" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      {HAND_CONNECTIONS.map(([s, e], idx) => (
        <line
          key={idx}
          x1={landmarks[s]?.x ?? 0}
          y1={landmarks[s]?.y ?? 0}
          x2={landmarks[e]?.x ?? 0}
          y2={landmarks[e]?.y ?? 0}
          stroke="var(--tactical-cyan)"
          strokeWidth="0.006"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {landmarks.map((pt, idx) => (
        <circle key={idx} cx={pt.x} cy={pt.y} r={idx % 4 === 0 && idx > 0 ? '0.013' : '0.0085'} fill={idx % 4 === 0 && idx > 0 ? '#9afc55' : 'var(--tactical-cyan)'}/>
      ))}
    </svg>
  )
}

export default function SentenceBuilder() {
  const { user, autoSpeak } = useAuth()
  const storageKey = `sign_sentence_${user?.id || user?.email || 'guest'}`

  const [mode, setMode] = useState('camera') // 'camera' | 'video' | 'sequence'
  const [text, setText] = useState(() => localStorage.getItem(storageKey) || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dragOver, setDragOver] = useState(false)

  // Video upload / recorded clip state
  const [videoUrl, setVideoUrl] = useState('')
  const [videoMeta, setVideoMeta] = useState(null)
  const [tokens, setTokens] = useState([])
  const [timeline, setTimeline] = useState([])

  // Multi-image sequence state
  const [sequenceItems, setSequenceItems] = useState([])

  // Live camera streaming & recording state
  const [cameraOn, setCameraOn] = useState(false)
  const [liveStreaming, setLiveStreaming] = useState(false)
  const [recording, setRecording] = useState(false)
  const [liveCandidate, setLiveCandidate] = useState(null) // { letter, confidence, streak, landmarks }

  const videoPlayerRef = useRef(null)
  const webcamRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const recorderRef = useRef(null)
  const recordedChunksRef = useRef([])
  const videoInputRef = useRef(null)
  const sequenceInputRef = useRef(null)

  // Mutable stability tracker for continuous live camera signing
  const liveLoopRef = useRef(false)
  const stabilityRef = useRef({
    pendingLetter: '',
    streak: 0,
    noHandStreak: 0,
    lastCommittedLetter: '',
    lastCommittedAt: 0,
  })

  useEffect(() => {
    localStorage.setItem(storageKey, text)
  }, [storageKey, text])

  useEffect(() => () => {
    liveLoopRef.current = false
    streamRef.current?.getTracks().forEach((t) => t.stop())
    if (videoUrl.startsWith('blob:')) URL.revokeObjectURL(videoUrl)
  }, [videoUrl])

  useEffect(() => {
    if (cameraOn && streamRef.current && webcamRef.current) {
      webcamRef.current.srcObject = streamRef.current
      webcamRef.current.play().catch(() => setError('Could not start camera preview.'))
    }
  }, [cameraOn])

  const stopCamera = useCallback(() => {
    liveLoopRef.current = false
    setLiveStreaming(false)
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
    setRecording(false)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraOn(false)
    setLiveCandidate(null)
  }, [])

  const startCamera = async () => {
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access requires HTTPS or localhost. Upload a video or image sequence instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      streamRef.current = stream
      setCameraOn(true)
    } catch (err) {
      setError(err.name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access or upload a video.'
        : 'Camera is unavailable on this device.')
    }
  }

  const analyzeVideoFile = useCallback(async (file) => {
    if (!file) return
    setError('')
    setBusy(true)
    setTimeline([])
    setTokens([])
    setVideoMeta(null)
    if (videoUrl.startsWith('blob:')) URL.revokeObjectURL(videoUrl)
    setVideoUrl(URL.createObjectURL(file))

    try {
      const { data } = await predictVideo(file, { minConfidence: 0.55 })
      setTokens(data.tokens || [])
      setTimeline(data.timeline || [])
      setVideoMeta({
        duration_s: data.duration_s,
        frames_analyzed: data.frames_analyzed,
        processing_ms: data.processing_ms,
        engine: data.engine,
      })
      if (data.sentence) {
        setText((prev) => (prev.trim() ? `${prev.trim()} ${data.sentence}` : data.sentence))
        window.dispatchEvent(new CustomEvent('signspeak-pulse', { detail: { letter: data.sentence } }))
        if (autoSpeak) speak(data.sentence)
        message.success(`Predicted sentence: "${data.sentence}"`)
      } else {
        setError('No steady hand signs were detected in this video. Hold each sign clearly for ~0.7s in good lighting.')
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Video prediction failed. Check that the backend is running.')
    } finally {
      setBusy(false)
    }
  }, [autoSpeak, videoUrl])

  const analyzeSequenceFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'))
    if (!files.length) {
      setError('Select one or more hand-sign image files.')
      return
    }
    setError('')
    setBusy(true)
    const previews = files.map((f) => URL.createObjectURL(f))
    try {
      const { data } = await predictSequence(files)
      const enriched = (data.items || []).map((item, idx) => ({
        ...item,
        previewUrl: previews[idx],
      }))
      setSequenceItems(enriched)
      if (data.sentence) {
        setText((prev) => (prev.trim() ? `${prev.trim()} ${data.sentence}` : data.sentence))
        window.dispatchEvent(new CustomEvent('signspeak-pulse', { detail: { letter: data.sentence } }))
        if (autoSpeak) speak(data.sentence)
        message.success(`Decoded ${files.length} signs: "${data.sentence}"`)
      } else {
        setError('Could not recognize clear hand signs from the uploaded images.')
      }
    } catch (err) {
      previews.forEach((u) => URL.revokeObjectURL(u))
      setError(err.response?.data?.detail || 'Sequence prediction failed.')
    } finally {
      setBusy(false)
    }
  }, [autoSpeak])

  // Continuous live camera sentence streaming loop
  const runLiveLoop = useCallback(async () => {
    while (liveLoopRef.current) {
      const video = webcamRef.current
      const canvas = canvasRef.current
      if (!video || !canvas || !video.videoWidth) {
        await new Promise((r) => setTimeout(r, 250))
        continue
      }

      const longest = Math.max(video.videoWidth, video.videoHeight)
      const scale = longest > 320 ? 320 / longest : 1
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
      const ctx = canvas.getContext('2d')
      ctx.save()
      ctx.translate(canvas.width, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      ctx.restore()

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.72))
      if (!blob || !liveLoopRef.current) break

      try {
        const file = new File([blob], 'live-frame.jpg', { type: 'image/jpeg' })
        const { data } = await predictLiveFrame(file)
        if (!liveLoopRef.current) break

        const tracker = stabilityRef.current
        const hasLandmarks = Boolean(data.landmarks?.length)

        if (!hasLandmarks || data.confidence < 0.48) {
          tracker.pendingLetter = ''
          tracker.streak = 0
          if (!hasLandmarks) {
            tracker.noHandStreak += 1
            // Lowering hand for ~0.8s inserts a natural word space
            if (tracker.noHandStreak === 4) {
              setText((prev) => (prev && !prev.endsWith(' ') ? `${prev} ` : prev))
              tracker.lastCommittedLetter = ''
            }
          }
          setLiveCandidate(hasLandmarks ? {
            letter: data.predicted_letter,
            confidence: data.confidence,
            streak: 0,
            landmarks: data.landmarks,
            locked: false,
          } : null)
        } else {
          tracker.noHandStreak = 0
          const letter = data.predicted_letter
          if (tracker.pendingLetter === letter) {
            tracker.streak += 1
          } else {
            tracker.pendingLetter = letter
            tracker.streak = 1
          }

          const needed = data.confidence >= 0.85 ? 1 : 2
          const now = Date.now()
          const readyToCommit = tracker.streak >= needed
            && (letter !== tracker.lastCommittedLetter || now - tracker.lastCommittedAt > 1400)

          if (readyToCommit) {
            tracker.lastCommittedLetter = letter
            tracker.lastCommittedAt = now
            tracker.streak = 0
            setText((prev) => `${prev}${letter}`)
            window.dispatchEvent(new CustomEvent('signspeak-pulse', { detail: { letter } }))
            if (autoSpeak) speak(letter)
          }

          setLiveCandidate({
            letter,
            confidence: data.confidence,
            streak: tracker.streak,
            landmarks: data.landmarks,
            locked: readyToCommit,
          })
        }
      } catch {
        // Ignore transient single-frame error and keep streaming
      }

      await new Promise((r) => setTimeout(r, 16))
    }
  }, [autoSpeak])

  const toggleLiveStreaming = async () => {
    if (liveStreaming) {
      liveLoopRef.current = false
      setLiveStreaming(false)
      setLiveCandidate(null)
      return
    }
    if (!cameraOn) await startCamera()
    stabilityRef.current = {
      pendingLetter: '',
      streak: 0,
      noHandStreak: 0,
      lastCommittedLetter: '',
      lastCommittedAt: 0,
    }
    liveLoopRef.current = true
    setLiveStreaming(true)
    runLiveLoop()
  }

  const toggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop()
      setRecording(false)
      return
    }
    if (liveStreaming) {
      liveLoopRef.current = false
      setLiveStreaming(false)
    }
    if (!cameraOn) await startCamera()
    const stream = streamRef.current
    if (!stream || typeof MediaRecorder === 'undefined') {
      setError('Video clip recording is not supported in this browser. Use Live Signing or Upload Video.')
      return
    }
    recordedChunksRef.current = []
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm'
    const recorder = new MediaRecorder(stream, { mimeType })
    recorder.ondataavailable = (event) => {
      if (event.data?.size > 0) recordedChunksRef.current.push(event.data)
    }
    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' })
      if (blob.size > 0) {
        const clip = new File([blob], 'recorded-sign-sentence.webm', { type: 'video/webm' })
        setMode('video')
        analyzeVideoFile(clip)
      }
    }
    recorderRef.current = recorder
    recorder.start(250)
    setRecording(true)
  }

  const jumpVideoTo = (seconds) => {
    if (videoPlayerRef.current) {
      videoPlayerRef.current.currentTime = Math.max(0, seconds)
      videoPlayerRef.current.play().catch(() => {})
    }
  }

  const copySentence = async () => {
    if (!text.trim()) {
      message.info('Nothing to copy yet.')
      return
    }
    await navigator.clipboard?.writeText(text.trim())
    message.success('Sentence copied!')
  }

  const handleStageDrop = (event) => {
    event.preventDefault()
    setDragOver(false)
    const files = Array.from(event.dataTransfer?.files || [])
    if (!files.length) return
    if (files[0].type.startsWith('video/') || /\.(mp4|webm|mov|avi|mkv)$/i.test(files[0].name)) {
      setMode('video')
      analyzeVideoFile(files[0])
    } else {
      setMode('sequence')
      analyzeSequenceFiles(files)
    }
  }

  const switchMode = (nextMode) => {
    setError('')
    if (nextMode !== 'camera' && cameraOn) {
      stopCamera()
    }
    setMode(nextMode)
  }

  return (
    <DashboardLayout>
      <div className="sb-shell">
        <header className="sb-header">
          <div>
            <Typography.Text className="ops-overline">MULTI-SIGN VIDEO &amp; STREAMING DECODER</Typography.Text>
            <Typography.Title level={2} style={{ margin: '6px 0 4px', color: '#edf4fa' }}>
              AI Sentence Builder
            </Typography.Title>
            <Typography.Text type="secondary">
              Sign a full word or sentence using live continuous camera, a recorded/uploaded video, or a multi-photo sequence.
            </Typography.Text>
          </div>

          <div className="sb-mode-tabs" role="tablist" aria-label="Sentence input modes">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'camera'}
              onClick={() => switchMode('camera')}
              className={`sb-mode-btn ${mode === 'camera' ? 'is-active' : ''}`}
            >
              <Video size={16}/> Live Camera Sentence
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'video'}
              onClick={() => switchMode('video')}
              className={`sb-mode-btn ${mode === 'video' ? 'is-active' : ''}`}
            >
              <Film size={16}/> Upload Video
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sequence'}
              onClick={() => switchMode('sequence')}
              className={`sb-mode-btn ${mode === 'sequence' ? 'is-active' : ''}`}
            >
              <Images size={16}/> Multi-Photo Sequence
            </button>
          </div>
        </header>

        <div className="sb-grid">
          <Card className="recognition-card" variant="borderless">
            <div className="recognition-card-heading">
              <span>
                {mode === 'camera' && <><Camera size={17}/> LIVE MULTI-SIGN CAMERA</>}
                {mode === 'video' && <><Film size={17}/> VIDEO SENTENCE DECODER</>}
                {mode === 'sequence' && <><Images size={17}/> MULTI-PHOTO SEQUENCE</>}
              </span>
              <Tag color={liveStreaming || recording ? 'error' : busy ? 'processing' : 'default'}>
                {liveStreaming ? 'LIVE SIGNING' : recording ? 'RECORDING CLIP' : busy ? 'DECODING' : 'READY'}
              </Tag>
            </div>

            <div
              className={`sb-stage ${cameraOn || videoUrl || sequenceItems.length ? 'is-active' : ''} ${dragOver ? 'is-drag-over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleStageDrop}
            >
              {mode === 'camera' && (
                cameraOn ? (
                  <>
                    <video ref={webcamRef} autoPlay muted playsInline className="sb-webcam" aria-label="Live sentence webcam"/>
                    <LiveHandOverlay landmarks={liveCandidate?.landmarks}/>
                    <div className="sb-live-hud">
                      <span className="sb-hud-pill">
                        {recording && <i className="sb-rec-dot"/>}
                        {liveStreaming
                          ? (liveCandidate
                              ? `DETECTING "${liveCandidate.letter}" · ${(liveCandidate.confidence * 100).toFixed(0)}%${liveCandidate.locked ? ' · LOCKED!' : ''}`
                              : 'SHOW HAND SIGN · DROP HAND FOR SPACE')
                          : recording
                            ? 'RECORDING VIDEO CLIP · SIGN YOUR SENTENCE'
                            : 'CAMERA READY · START LIVE SIGNING OR RECORD'}
                      </span>
                      {liveCandidate && (
                        <span className="sb-hud-pill" style={{ color: '#9afc55' }}>
                          HOLD STEADY ({Math.min(2, liveCandidate.streak)}/2)
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <Empty
                    image={<span className="camera-empty-icon"><Video size={32}/></span>}
                    description={(
                      <div className="space-y-3">
                        <span className="block">Sign multiple letters continuously in front of your camera, or record a clip to decode a whole sentence.</span>
                        <Button type="primary" icon={<Video size={16}/>} onClick={startCamera}>
                          Open Camera
                        </Button>
                      </div>
                    )}
                  />
                )
              )}

              {mode === 'video' && (
                videoUrl ? (
                  <video ref={videoPlayerRef} src={videoUrl} controls className="sb-video"/>
                ) : (
                  <Empty
                    image={<span className="camera-empty-icon"><Film size={32}/></span>}
                    description={(
                      <div className="space-y-3">
                        <span className="block">Drag &amp; drop a sign-language video (MP4, WebM, MOV) showing multiple hand signs in sequence.</span>
                        <Button type="primary" icon={<UploadCloud size={16}/>} onClick={() => videoInputRef.current?.click()}>
                          Choose Video File
                        </Button>
                      </div>
                    )}
                  />
                )
              )}

              {mode === 'sequence' && (
                sequenceItems.length ? (
                  <div className="sb-sequence-grid">
                    {sequenceItems.map((item) => (
                      <div key={item.index} className="sb-sequence-item">
                        <img src={item.previewUrl} alt={`Sign ${item.predicted_letter}`}/>
                        <div className="sb-sequence-badge">
                          <strong style={{ color: item.low_confidence ? '#ffba5a' : '#3ce4d0' }}>
                            {item.predicted_letter}
                          </strong>
                          <span>{(item.confidence * 100).toFixed(0)}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty
                    image={<span className="camera-empty-icon"><Images size={32}/></span>}
                    description={(
                      <div className="space-y-3">
                        <span className="block">Select multiple hand-sign photos in order to decode an entire word or sentence at once.</span>
                        <Button type="primary" icon={<UploadCloud size={16}/>} onClick={() => sequenceInputRef.current?.click()}>
                          Select Multiple Photos
                        </Button>
                      </div>
                    )}
                  />
                )
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              {mode === 'camera' && (
                <>
                  <Button
                    type={cameraOn ? 'default' : 'primary'}
                    icon={cameraOn ? <VideoOff size={16}/> : <Video size={16}/>}
                    onClick={cameraOn ? stopCamera : startCamera}
                  >
                    {cameraOn ? 'Stop Camera' : 'Start Camera'}
                  </Button>
                  <Button
                    type={liveStreaming ? 'default' : 'primary'}
                    danger={liveStreaming}
                    icon={liveStreaming ? <Square size={15}/> : <Play size={15}/>}
                    onClick={toggleLiveStreaming}
                    disabled={recording}
                  >
                    {liveStreaming ? 'Stop Live Signing' : 'Start Live Signing'}
                  </Button>
                  <Button
                    type={recording ? 'primary' : 'default'}
                    danger={recording}
                    icon={recording ? <Square size={15}/> : <Sparkles size={15}/>}
                    onClick={toggleRecording}
                    disabled={liveStreaming}
                  >
                    {recording ? 'Stop & Decode Video' : 'Record Clip & Decode'}
                  </Button>
                </>
              )}
              {mode === 'video' && (
                <Button type="primary" icon={<UploadCloud size={16}/>} loading={busy} onClick={() => videoInputRef.current?.click()}>
                  {videoUrl ? 'Upload Another Video' : 'Upload Video'}
                </Button>
              )}
              {mode === 'sequence' && (
                <Button type="primary" icon={<UploadCloud size={16}/>} loading={busy} onClick={() => sequenceInputRef.current?.click()}>
                  {sequenceItems.length ? 'Upload Another Sequence' : 'Choose Photos'}
                </Button>
              )}
            </div>

            {busy && (
              <div className="mt-4">
                <Progress percent={88} status="active" showInfo={false} strokeColor={{ from: '#8b5cf6', to: '#3ce4d0' }}/>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Extracting 21-point hand landmarks across frames and stabilizing sentence…
                </Typography.Text>
              </div>
            )}

            {videoMeta && (
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-300">
                <Tag color="cyan">{videoMeta.frames_analyzed} frames analyzed</Tag>
                <Tag color="blue">{videoMeta.duration_s}s duration</Tag>
                <Tag color="green">{videoMeta.processing_ms} ms</Tag>
              </div>
            )}

            <canvas ref={canvasRef} hidden/>
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              hidden
              onChange={(e) => analyzeVideoFile(e.target.files?.[0])}
            />
            <input
              ref={sequenceInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => analyzeSequenceFiles(e.target.files)}
            />
          </Card>

          <div className="space-y-4">
            <Card className="recognition-card" variant="borderless">
              <div className="recognition-card-heading">
                <span><WandSparkles size={17}/> PREDICTED SENTENCE OUTPUT</span>
                {text.trim() && <CheckCircle2 size={16} className="text-emerald-400"/>}
              </div>

              <motion.div layout className="sb-sentence-box">
                {text ? (
                  <div className="sb-sentence-text">{text}</div>
                ) : (
                  <div className="flex h-full min-h-[88px] items-center text-sm text-slate-400">
                    Your multi-sign sentence will appear here automatically as you sign in video or live camera mode…
                  </div>
                )}
              </motion.div>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <VoiceButton text={text.trim() || 'Hello'} label="Speak Sentence" className="!py-2 !px-4 text-sm"/>
                <Button icon={<Copy size={15}/>} onClick={copySentence}>Copy</Button>
                <Button onClick={() => setText((v) => `${v} `)}>Add Space</Button>
                <Button icon={<Undo2 size={15}/>} onClick={() => setText((v) => v.slice(0, -1))} disabled={!text}>Backspace</Button>
                <Button icon={<RotateCcw size={15}/>} onClick={() => { setText(''); setTokens([]); setTimeline([]); setSequenceItems([]); setVideoMeta(null) }}>Clear</Button>
              </div>

              <Typography.Text type="secondary" className="mt-3 block" style={{ fontSize: 12 }}>
                Tip: In Live Signing, hold each hand sign steady for ~0.8s until locked, then drop your hand briefly to insert a space between words.
              </Typography.Text>
            </Card>

            {tokens.length > 0 && (
              <Card className="recognition-card" variant="borderless">
                <div className="recognition-card-heading">
                  <span><Film size={16}/> DETECTED VIDEO SIGN TIMELINE</span>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>Click to jump video</Typography.Text>
                </div>
                <div className="sb-timeline-strip">
                  {tokens.map((tok, idx) => (
                    <button
                      key={`${tok.timestamp_s}-${idx}`}
                      type="button"
                      onClick={() => jumpVideoTo(tok.timestamp_s)}
                      className={`sb-token-chip ${tok.type === 'space' ? 'is-space' : ''}`}
                    >
                      <strong>{tok.type === 'space' ? '␣ SPACE' : tok.value}</strong>
                      <span>{tok.timestamp_s}s</span>
                      {tok.type === 'letter' && <span>· {(tok.confidence * 100).toFixed(0)}%</span>}
                    </button>
                  ))}
                </div>
              </Card>
            )}

            <Collapse
              className="review-collapse"
              items={[{
                key: 'manual',
                label: 'MANUAL LETTER KEYBOARD & QUICK EDIT (A–Y)',
                children: (
                  <div>
                    <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                      {LETTERS.map((letter) => (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => { setText((v) => v + letter); speak(letter) }}
                          title={ASL_CUE_MAP[letter]}
                          className="rounded-lg border border-white/10 bg-white/5 py-2.5 text-sm font-bold text-slate-200 transition hover:-translate-y-0.5 hover:border-teal-400/50"
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
                      <Hand size={13}/> Static letters A–Y supported (J and Z require dynamic motion paths).
                    </p>
                  </div>
                ),
              }]}
            />
          </div>
        </div>

        {error && (
          <Alert className="mt-4" type="warning" showIcon message={error} closable onClose={() => setError('')}/>
        )}
      </div>
    </DashboardLayout>
  )
}
