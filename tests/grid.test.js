import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPlan } from '../electron/automation/plan.js'
import { defaultScenario, pointsFor } from '../shared/scenario.js'
import { migrate } from '../electron/migration.js'
import { validate } from '../electron/schema.js'

for (const count of [1, 8, 12]) {
  test('Grid workflow for ' + count + ' lines', () => {
    const names = Array.from({ length: count }, (_, index) => 'Товар ' + (index % 3))
    const plan = buildPlan(defaultScenario, 'ШЕР', names)
    const start = plan.findIndex((step) => step.point === 'add')
    const actions = plan.slice(start).map((step) => step.point || step.gate || step.value)
    const expected = [...Array(count).fill('add'), 'firstRow']
    for (const [i, name] of names.entries()) {
      if (i) expected.push('Down')
      expected.push(name, 'Enter')
    }
    expected.push('save', 'Ctrl+S', 'exit', 'Escape')
    assert.deepEqual(actions, expected)
    assert.deepEqual(pointsFor(defaultScenario), [
      'client',
      'status',
      'sold',
      'comment',
      'goods',
      'firstRow',
      'add',
    ])
    assert.deepEqual(
      plan.slice(start - 4, start).map((step) => step.point || step.value),
      ['goods', 'firstRow', 'Ctrl+A', 'Delete'],
    )
  })
}
test('Scenarios cannot remove review gates or add extra exit/save keys', () => {
  for (const value of ['Ctrl+S', 'Escape']) {
    const modified = structuredClone(defaultScenario)
    modified.splice(7, 0, { type: 'hotkey', value })
    assert.throws(() => validate('scenarios', modified))
  }
  for (const gate of ['save', 'exit'])
    assert.throws(() =>
      validate(
        'scenarios',
        defaultScenario.filter((step) => step.gate !== gate),
      ),
    )
  const altered = structuredClone(defaultScenario)
  altered.find((step) => step.between).between = undefined
  assert.throws(() => validate('scenarios', altered))
})
test('Migrates earlier grid and keeps earlier calibration steps', () => {
  const old = defaultScenario.slice(
    0,
    defaultScenario.findIndex((step) => step.point === 'firstRow'),
  )
  for (const point of ['table', 'select', 'remove', 'confirm']) old.push({ type: 'click', point })
  old.push(
    {
      type: 'repeat',
      steps: [
        { type: 'click', point: 'add' },
        { type: 'click', point: 'item' },
        { type: 'typeText', value: '{productName}' },
        { type: 'click', point: 'choose' },
      ],
    },
    { type: 'verify', gate: 'save' },
    { type: 'click', point: 'save' },
  )
  assert.deepEqual(validate('scenarios', migrate('scenarios', old)), defaultScenario)
})
