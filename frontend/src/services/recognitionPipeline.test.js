import test from 'node:test'
import assert from 'node:assert/strict'
import {
  commitWord,
  createPipelineState,
  observePrediction,
  processSilence,
} from './recognitionPipeline.js'

test('does not accept predictions at or below the confidence threshold', () => {
  const result = observePrediction(createPipelineState(), [{ letter: 'A', confidence: 0.85 }], 1000)
  assert.equal(result.accepted, false)
  assert.equal(result.state.status, 'uncertain')
  assert.equal(result.state.review[0].type, 'low-confidence')
})

test('accepts a confident sign once and debounces repeated frames', () => {
  const first = observePrediction(createPipelineState(), [{ letter: 'A', confidence: 0.91 }], 1000)
  const duplicate = observePrediction(first.state, [{ letter: 'A', confidence: 0.93 }], 1500)
  assert.equal(first.accepted, true)
  assert.equal(duplicate.accepted, false)
  assert.equal(duplicate.state.letterBuffer, 'A')
})

test('commits letters on pause and normalizes a known phrase', () => {
  let state = createPipelineState()
  state = observePrediction(state, [{ letter: 'M', confidence: 0.94 }], 1000).state
  state = observePrediction(state, [{ letter: 'E', confidence: 0.92 }], 2300).state
  state = commitWord(state, 2400)
  state = observePrediction(state, [{ letter: 'H', confidence: 0.94 }], 3700).state
  state = observePrediction(state, [{ letter: 'E', confidence: 0.93 }], 5000).state
  state = observePrediction(state, [{ letter: 'L', confidence: 0.94 }], 6300).state
  state = observePrediction(state, [{ letter: 'P', confidence: 0.95 }], 7600).state
  state = processSilence(state, 9700, 2000)

  assert.equal(state.status, 'sentence-ready')
  assert.equal(state.sentence, 'HELP ME')
  assert.equal(state.review[0].type, 'corrected')
})
