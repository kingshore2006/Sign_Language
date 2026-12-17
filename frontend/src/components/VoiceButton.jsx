import { useEffect, useState } from 'react'
import { Loader2, Volume2, VolumeX } from 'lucide-react'
import { isSpeechSupported, speak, stopSpeaking } from '../services/speechService'

export default function VoiceButton({ text, label = 'Speak', autoPlay = false, className = '' }) {
  const [speaking, setSpeaking] = useState(false)
  const supported = isSpeechSupported()

  useEffect(() => {
    let active = true
    if (autoPlay && supported && text) {
      setSpeaking(true)
      speak(text).finally(() => active && setSpeaking(false))
    }
    return () => {
      active = false
    }
  }, [autoPlay, supported, text])

  const handleClick = async () => {
    if (!supported) return
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    setSpeaking(true)
    try {
      await speak(text)
    } finally {
      setSpeaking(false)
    }
  }

  if (!supported) {
    return <button type="button" disabled title="Voice not supported in this browser" className={`btn-speak opacity-50 ${className}`}><VolumeX size={18}/>Voice unavailable</button>
  }

  return (
    <button type="button" onClick={handleClick} className={`btn-speak ${speaking ? 'speaking' : ''} ${className}`}>
      {speaking ? <Loader2 size={18} className="animate-spin"/> : <Volume2 size={18}/>} 
      {speaking ? 'Speaking...' : label}
    </button>
  )
}
