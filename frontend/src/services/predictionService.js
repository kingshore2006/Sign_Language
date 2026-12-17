import api from './api'

const HISTORY_LIMIT = 500
const historyKey = () => {
  try {
    const user = JSON.parse(localStorage.getItem('sign_user') || 'null')
    return `sign_prediction_history_${user?.id || user?.email || 'guest'}`
  } catch {
    return 'sign_prediction_history_guest'
  }
}

const readLocalHistory = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey()) || '[]')
    return Array.isArray(saved) ? saved : []
  } catch (error) {
    console.warn('Saved prediction history could not be read.', error)
    return []
  }
}

const writeLocalHistory = (rows) => {
  try {
    localStorage.setItem(historyKey(), JSON.stringify(rows.slice(0, HISTORY_LIMIT)))
  } catch (error) {
    console.error('Prediction history could not be saved in this browser.', error)
  }
}

const mergeHistory = (localRows, remoteRows) => {
  const rows = new Map()
  for (const row of [...remoteRows, ...localRows]) {
    const key = row.id ?? `${row.predicted_letter}-${row.created_at}`
    rows.set(String(key), row)
  }
  return [...rows.values()]
    .sort((left, right) => new Date(right.created_at) - new Date(left.created_at))
    .slice(0, HISTORY_LIMIT)
}

export const predictImage = (file, { monitor = false } = {}) => {
  const form = new FormData()
  form.append('file', file)
  return api.post('/api/predict', form, {
    headers: { 'X-Recognition-Monitor': monitor ? 'true' : 'false' },
  }).then((response) => {
    const prediction = response.data
    writeLocalHistory(mergeHistory(readLocalHistory(), [{
      id: prediction.id ?? `local-${Date.now()}`,
      predicted_letter: prediction.predicted_letter,
      confidence: prediction.confidence,
      created_at: prediction.created_at ?? new Date().toISOString(),
      image_filename: null,
    }]))
    return response
  })
}
export const predictLiveFrame = (file) => {
  const form = new FormData()
  form.append('file', file)
  return api.post('/api/predict/frame', form)
}

export const predictVideo = (file, { minConfidence = 0.55 } = {}) => {
  const form = new FormData()
  form.append('file', file)
  form.append('min_confidence', String(minConfidence))
  return api.post('/api/predict/video', form, { timeout: 120000 })
}

export const predictSequence = (files) => {
  const form = new FormData()
  files.forEach((file) => form.append('files', file))
  return api.post('/api/predict/sequence', form, { timeout: 120000 })
}

export const getPredictions = async () => {
  try {
    const response = await api.get('/api/predictions')
    response.data = mergeHistory(readLocalHistory(), response.data)
    writeLocalHistory(response.data)
    return response
  } catch (error) {
    if (error.response) throw error
    const cachedRows = readLocalHistory()
    if (!cachedRows.length) throw error
    return { data: cachedRows, offline: true }
  }
}
export const getPrediction = (id) => api.get(`/api/predictions/${id}`)
export const deletePrediction = async (id) => {
  const response = await api.delete(`/api/predictions/${id}`)
  writeLocalHistory(readLocalHistory().filter((row) => String(row.id) !== String(id)))
  return response
}
