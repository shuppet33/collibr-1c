import test from 'node:test'
import assert from 'node:assert/strict'
import { createMouseWatch } from '../electron/automation/mouse-watch.js'
import { createExecutor } from '../electron/automation/executor.js'

function fixture() {
  const state = { x: 0, time: 0, focus: 'copy', down: false, held: false }
  const watch = createMouseWatch({
    cursor: () => ({ x: state.x, y: 0 }),
    capture: () => state.focus,
    pressed: () => state.down,
    modifiers: () => state.held,
    now: () => state.time,
  })
  watch.reset()
  return { state, watch }
}
test('Programmatic moves do not pause and each human move restarts the idle timer', () => {
  const { state, watch } = fixture()
  state.x = 5
  watch.aim({ x: 5, y: 0 })
  assert.equal(watch.poll(), undefined)
  state.x++
  assert.equal(watch.poll(), 'moving')
  state.time = 4800
  state.x++
  watch.poll()
  state.time = 9799
  assert.equal(watch.poll(), undefined)
  state.time = 9800
  assert.equal(watch.poll(), 'resume')
})
test('A click or changed field prevents automatic resume', () => {
  for (const change of [{ focus: null }, { focus: 'other' }, { down: true }]) {
    const { state, watch } = fixture()
    state.x++
    watch.poll()
    Object.assign(state, change, { time: 5500 })
    assert.equal(watch.poll(), 'manual')
  }
})
test('A manual pause overrides mouse idle and cancellation stops the pending step', async () => {
  const { state, watch } = fixture()
  const job = createExecutor(() => {}, watch)
  state.x++
  const run = job.wait(10)
  assert.equal(job.state, 'paused')
  job.pause()
  state.time = 6000
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(job.state, 'paused')
  job.cancel()
  await assert.rejects(run, /отменено/)
})
test('Moving the mouse cannot confirm a gate', async () => {
  const { state, watch } = fixture()
  const job = createExecutor(() => {}, watch)
  const run = job.run([{ type: 'verify', gate: 'save', value: 'Сохранить?' }], { ready() {} }, 0)
  await new Promise((resolve) => setTimeout(resolve, 35))
  state.x++
  state.time = 6000
  await new Promise((resolve) => setTimeout(resolve, 45))
  assert.equal(job.gate, 'save')
  assert.throws(() => job.resume(false))
  job.resume(true)
  await run
})
