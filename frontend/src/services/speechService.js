export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
}

export function speak(text, { rate = 0.95, pitch = 1, lang = 'en-US' } = {}) {
  if (!isSpeechSupported()) return Promise.resolve()

  return new Promise((resolve, reject) => {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = rate
    utterance.pitch = pitch
    utterance.lang = lang
    utterance.onend = () => resolve()
    utterance.onerror = (event) => {
      if (event.error === 'canceled' || event.error === 'interrupted') {
        resolve()
        return
      }
      reject(new Error(event.error || 'Speech synthesis failed'))
    }
    window.speechSynthesis.speak(utterance)
  })
}
