import test from 'node:test'
import assert from 'node:assert/strict'
import { publishMonitorEvent, subscribeMonitorEvents } from './monitorEventBus.js'

test('batches monitor events for active subscribers', async () => {
  const batches = []
  const unsubscribe = subscribeMonitorEvents((batch) => batches.push(batch))

  publishMonitorEvent({ type: 'prediction', message: 'PREDICT "H"' })
  publishMonitorEvent({ type: 'buffer', message: 'BUFFER > H' })
  await new Promise((resolve) => setTimeout(resolve, 50))
  unsubscribe()

  assert.equal(batches.length, 1)
  assert.deepEqual(batches[0].map((event) => event.type), ['prediction', 'buffer'])
  assert.ok(batches[0][0].timestamp)
})
