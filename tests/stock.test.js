import test from 'node:test'
import assert from 'node:assert/strict'
import { matchOrder, resolveNames } from '../electron/orders.js'
import { buildPlan } from '../electron/automation/plan.js'
import { defaultScenario } from '../shared/scenario.js'
import { emptyRow } from '../shared/product-lines.js'
import { validate } from '../electron/schema.js'

function setup(lines) {
  const products = [
    {
      id: 'short',
      name: 'Огурцы колючие',
      aliases: ['огурцы кол'],
      replacementId: 'long',
    },
    {
      id: 'long',
      name: 'Огурцы длинные',
      aliases: ['огурцы длин'],
    },
    {
      id: 'other',
      name: 'Лук',
      aliases: [],
    },
  ]

  const data = {
    clients: [{ id: 'client', name: 'ШЕР', aliases: [] }],
    products,
    history: [],
  }

  const order = matchOrder('Клиент ШЕР\n' + lines, data)

  return {
    order,
    products,
    names: () => resolveNames(order, data).slice(1),
  }
}

test('Only an explicit out-of-stock flag enables a replacement or an empty row', () => {
  const { order, products, names } = setup('Огурцы кол')

  assert.deepEqual(names(), ['Огурцы колючие'])

  products[0].inStock = false

  assert.deepEqual(names(), ['Огурцы длинные'])

  products[1].inStock = false

  assert.deepEqual(names(), [emptyRow])

  products[0].inStock = true
  order.rows[1].choice = 'empty'

  assert.deepEqual(names(), ['Огурцы колючие'])
})

test('A substitute requested separately stays on its own line regardless of order', () => {
  const { products, names } = setup('огурцы кол\nЛук\nогурцы длин\nОгурцы кол\nЛук')

  assert.deepEqual(names(), ['Огурцы колючие', 'Лук', 'Огурцы длинные', 'Огурцы колючие', 'Лук'])

  products[0].inStock = false

  assert.deepEqual(names(), [emptyRow, 'Лук', 'Огурцы длинные', emptyRow, 'Лук'])

  const plan = buildPlan(defaultScenario, 'ШЕР', names())

  assert.equal(plan.filter((step) => step.point === 'add').length, 5)
  assert.equal(plan.filter((step) => step.value === 'Down').length, 0)
  assert.equal(plan.filter((step) => step.productIndex && step.value === 'Enter').length, 3)

  for (const position of [1, 4]) {
    const actions = plan.filter((step) => step.productIndex === position)

    assert.deepEqual(
      actions.map((step) => step.value || step.type),
      ['click', 'leaveBlank'],
    )
  }
})

test('The last blank has no text, Enter or Down', () => {
  const { products, names } = setup('Огурцы длин\nОгурцы кол')

  products[0].inStock = false

  const plan = buildPlan(defaultScenario, 'ШЕР', names())

  assert.deepEqual(
    plan.filter((step) => step.productIndex === 2).map((step) => step.type),
    ['click', 'leaveBlank'],
  )
})

test('No stock without a configured substitute keeps the row, unknown items still block input', () => {
  const { products, names } = setup('Лук')

  products[2].inStock = false

  assert.deepEqual(names(), [emptyRow])

  assert.throws(setup('Неизвестный товар').names)
  assert.throws(() => validate('products', [products[0]]))
  assert.throws(() => validate('products', [{ ...products[2], inStock: 'нет' }]))
})

test('One-off choices do not change the product record', () => {
  const { products, order, names } = setup('Лук\nЛук')

  products[2].inStock = false

  order.rows[1].choice = 'replace'
  order.rows[1].replacementId = 'long'

  assert.deepEqual(names(), ['Огурцы длинные', emptyRow])
  assert.equal(products[2].replacementId, undefined)
})
