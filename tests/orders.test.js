import test from 'node:test'
import assert from 'node:assert/strict'
import { parseOrder, matcher, matchOrder, resolveNames } from '../electron/orders.js'

test('Parsing keeps text, duplicates, order and characteristics', () => {
  const source = '\n Клиент ШЕР\r\n Лук красный \n\nУкроп\r\nЛук красный'
  assert.deepEqual(parseOrder(source), {
    source,
    client: 'ШЕР',
    products: ['Лук красный', 'Укроп', 'Лук красный'],
    count: 3,
    errors: [],
  })
  for (const message of ['', 'Клиент\nГруша', 'ШЕР']) assert.ok(parseOrder(message).errors.length)
})
test('Only unique exact names and aliases can be selected automatically', () => {
  const entry = { id: 'a', name: 'Свёкла-беби', aliases: ['Свёкла мелкая'] }
  const match = matcher([entry])
  assert.equal(match(' СВЕКЛА–беби ').id, 'a')
  assert.equal(match('свекла   мелкая').id, 'a')
  assert.equal(match('Свекла крупная').id, undefined)
  assert.deepEqual(match('свекла-беби!').suggestions, ['a'])
  assert.equal(
    matcher([entry, { id: 'b', name: 'Свекла мелкая', aliases: [] }])('свекла мелкая').status,
    'Конфликт',
  )
})
test('A duplicate is a warning, unresolved products still block execution', () => {
  const data = { clients: [{ name: 'ШЕР', aliases: [], id: '1' }], products: [], history: [] }
  const order = matchOrder('ШЕР\nСлива', data)
  assert.throws(() => resolveNames(order, data))
  data.history.push({ hash: order.hash })
  assert.ok(matchOrder('Клиент ШЕР\r\n слива', data).duplicate)
})
