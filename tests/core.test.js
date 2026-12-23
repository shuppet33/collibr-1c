import test from 'node:test'
import assert from 'node:assert/strict'
import { relativePoint, screenPoint, checkWindow } from '../electron/windows/geometry.js'
import { createExecutor } from '../electron/automation/executor.js'
import { buildPlan } from '../electron/automation/plan.js'
import { defaultScenario } from '../shared/scenario.js'

test('Negative origins, relocation, DPI, size and focus', () => {
  const win = {
    id: 1,
    pid: 2,
    exe: 'target',
    x: -100,
    y: 50,
    width: 800,
    height: 500,
    dpi: 144,
    monitorDpi: 144,
  }
  const point = relativePoint({ x: -20, y: 60 }, win)
  assert.deepEqual(screenPoint(point, { ...win, x: 10 }), { x: 90, y: 60 })
  for (const field of ['width', 'dpi', 'monitorDpi'])
    assert.throws(() => screenPoint(point, { ...win, [field]: 10 }))
  assert.throws(() => relativePoint({ x: -101, y: 70 }, win))
  assert.throws(() => checkWindow(win, { ...win, id: 3 }))
})
test('Order and copy gates cannot be skipped', () => {
  const plan = buildPlan(defaultScenario, 'ШЕР', ['Укроп', 'Укроп'])
  assert.equal(plan.filter((step) => step.value === 'Укроп').length, 2)
  assert.deepEqual(
    plan.slice(0, 7).map((step) => step.point || step.gate || step.value || step.type),
    ['client', 'clearField', 'ШЕР', 'Enter', 'copy', 'status', 'sold'],
  )
  assert.ok(!plan.some((step) => step.point === 'copy'))
  for (const gate of ['copy', 'save'])
    assert.throws(() =>
      buildPlan(
        defaultScenario.filter((s) => s.gate !== gate),
        'ШЕР',
        ['А'],
      ),
    )
  assert.throws(() => buildPlan(defaultScenario, 'ШЕР', ['']))
})
test('Client search needs Enter and no automated selection before manual confirmation', () => {
  const gate = defaultScenario.findIndex((step) => step.gate === 'copy')
  const missing = defaultScenario.toSpliced(gate - 1, 1)
  assert.throws(() => buildPlan(missing, 'ШЕР', ['Лук']))
  for (const action of [
    { type: 'click', point: 'copy' },
    { type: 'click', point: 'custom-row' },
    { type: 'hotkey', value: 'Down' },
    { type: 'hotkey', value: 'Enter' },
  ]) {
    assert.throws(() => buildPlan(defaultScenario.toSpliced(gate, 0, action), 'ШЕР', ['Лук']))
  }
})
test('Cancellation during a long wait prevents follow-up actions', async () => {
  const executor = createExecutor(() => {})
  const actions = []
  const run = executor.run(
    [{ type: 'wait', value: 30000 }, { type: 'click' }],
    {
      ready() {},
      perform(step) {
        actions.push(step)
      },
    },
    0,
  )
  setTimeout(() => executor.cancel(), 30)
  await assert.rejects(run, /отменено/)
  assert.equal(actions.length, 0)
})
test('Focus pause requires explicit resume', async () => {
  let count = 0
  const executor = createExecutor(() => {})
  const run = executor.run(
    [{ type: 'click' }],
    {
      ready(step, control) {
        control.pause('focus')
      },
      perform() {
        count++
      },
    },
    0,
  )
  await new Promise((resolve) => setTimeout(resolve, 40))
  assert.equal(count, 0)
  executor.resume(false)
  await run
  assert.equal(count, 1)
})
