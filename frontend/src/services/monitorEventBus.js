const subscribers = new Set()
const queuedEvents = []
const MAX_QUEUED_EVENTS = 300
const FRAME_INTERVAL_MS = 1000 / 30

let flushTimer = null
let lastFlushAt = 0

function flush() {
  flushTimer = null
  if (!queuedEvents.length || !subscribers.size) return

  const batch = queuedEvents.splice(0, queuedEvents.length)
  lastFlushAt = performance.now()
  for (const subscriber of subscribers) {
    try {
      subscriber(batch)
    } catch (error) {
      console.error('Backend monitor subscriber failed.', error)
    }
  }
}

export function publishMonitorEvent(event) {
  if (!subscribers.size) return
  queuedEvents.push({
    ...event,
    timestamp: event.timestamp || new Date().toISOString(),
  })
  if (queuedEvents.length > MAX_QUEUED_EVENTS) {
    queuedEvents.splice(0, queuedEvents.length - MAX_QUEUED_EVENTS)
  }
  if (flushTimer !== null) return

  const delay = Math.max(0, FRAME_INTERVAL_MS - (performance.now() - lastFlushAt))
  flushTimer = setTimeout(flush, delay)
}

export function subscribeMonitorEvents(subscriber) {
  subscribers.add(subscriber)
  return () => {
    subscribers.delete(subscriber)
    if (!subscribers.size) {
      queuedEvents.length = 0
      if (flushTimer !== null) clearTimeout(flushTimer)
      flushTimer = null
    }
  }
}
