export const DEFAULT_CONFIDENCE_THRESHOLD = 0.85
export const DEFAULT_PAUSE_MS = 2000
export const DUPLICATE_WINDOW_MS = 1200

const CORRECTIONS = [
  { from: ['ME', 'HELP'], to: ['HELP', 'ME'] },
  { from: ['YOU', 'HELP'], to: ['HELP', 'YOU'] },
]

export function createPipelineState() {
  return {
    letterBuffer: '',
    words: [],
    sentence: '',
    status: 'listening',
    topPredictions: [],
    review: [],
    lastLetter: '',
    lastAcceptedAt: 0,
    lastActivityAt: 0,
  }
}

export function normalizePredictions(predictions = []) {
  return predictions
    .filter((item) => typeof item?.letter === 'string' && Number.isFinite(Number(item.confidence)))
    .map((item) => ({ letter: item.letter.toUpperCase(), confidence: Number(item.confidence) }))
    .sort((left, right) => right.confidence - left.confidence)
    .slice(0, 3)
}

export function observePrediction(state, predictions, now = Date.now(), options = {}) {
  const threshold = options.threshold ?? DEFAULT_CONFIDENCE_THRESHOLD
  const topPredictions = normalizePredictions(predictions)
  const winner = topPredictions[0]
  const next = { ...state, topPredictions }

  if (!winner || winner.confidence <= threshold) {
    return {
      accepted: false,
      state: {
        ...next,
        status: 'uncertain',
        review: winner
          ? [{ type: 'low-confidence', letter: winner.letter, confidence: winner.confidence, at: now }, ...state.review].slice(0, 50)
          : state.review,
      },
    }
  }

  if (
    state.lastLetter === winner.letter
    && now - state.lastAcceptedAt < (options.duplicateWindowMs ?? DUPLICATE_WINDOW_MS)
  ) {
    return { accepted: false, state: next }
  }

  const started = state.status === 'sentence-ready'
    ? { ...createPipelineState(), review: state.review, topPredictions }
    : next

  return {
    accepted: true,
    state: {
      ...started,
      letterBuffer: `${started.letterBuffer}${winner.letter}`,
      status: 'processing',
      lastLetter: winner.letter,
      lastAcceptedAt: now,
      lastActivityAt: now,
    },
  }
}

export function commitWord(state, now = Date.now()) {
  const word = state.letterBuffer.trim()
  if (!word) return state
  return {
    ...state,
    letterBuffer: '',
    words: [...state.words, word],
    status: 'processing',
    lastActivityAt: now,
  }
}

export function correctPhrase(words) {
  const original = [...words]
  const corrected = [...original]
  for (const rule of CORRECTIONS) {
    const from = rule.from.join(' ')
    const to = rule.to.join(' ')
    if (corrected.join(' ') === from) return { words: [...rule.to], changed: true, original: from, corrected: to }
  }
  return { words: corrected, changed: false, original: original.join(' '), corrected: corrected.join(' ') }
}

export function processSilence(state, now = Date.now(), pauseMs = DEFAULT_PAUSE_MS) {
  if (
    state.status === 'sentence-ready'
    || !state.lastActivityAt
    || now - state.lastActivityAt < pauseMs
  ) return state

  const withWord = commitWord(state, now)
  if (!withWord.words.length) return withWord

  const correction = correctPhrase(withWord.words)
  const review = correction.changed
    ? [{
        type: 'corrected',
        original: correction.original,
        corrected: correction.corrected,
        at: now,
      }, ...withWord.review].slice(0, 50)
    : withWord.review

  return {
    ...withWord,
    words: correction.words,
    sentence: correction.words.join(' '),
    status: 'sentence-ready',
    review,
  }
}
