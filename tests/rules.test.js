import { emptyRow } from '../shared/product-lines.js'
import { removeUnmatched } from '../electron/product-aliases.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { applyRules, putRule } from '../electron/rules.js'
import { localDay, suggestGroup } from '../shared/groups.js'
import { matchOrder, resolveNames } from '../electron/orders.js'
import { openStorage } from '../electron/storage.js'

function setup() {
  const names = [
    'Баклажан',
    'Баклажан имп',
    'Баклажан грунт',
    'Орех арахис баланшированный',
    'Орех арахис /жареный/',
    'Слива',
    'Сливка',
    'Груша Конференция',
    'Груша Аббат',
    'Микрозелень Горох, лоток',
  ]
  const products = names.map((name, i) => ({ name, id: String(i), aliases: [] }))
  return { products, clients: [{ id: 'c', name: 'ШЕР', aliases: [] }], rules: [], history: [] }
}
function save(data, group, targetId, duration = 'today') {
  data.rules = putRule(data, { group, targetId, duration })
}
test('Group rules override exact names, shorthand and sizes, without combining repeated lines', () => {
  const data = setup()
  save(data, 'Баклажан', '2')
  save(data, 'Арахис', '3')
  const source =
    'ШЕР\nБаклажан\nБаклажан имп\nБАКЛ\nБакжан\nБаклажаны длинные 2кг\nНебольшой баклажан\nБаклажан крупный\nАрахис очищ\nОрех арахис /жареный/'
  assert.equal(suggestGroup('Бакжан', data.products), 'Баклажан')
  assert.deepEqual(resolveNames(matchOrder(source, data), data), [
    'ШЕР',
    ...Array(7).fill('Баклажан грунт'),
    ...Array(2).fill('Орех арахис баланшированный'),
  ])
  const match = applyRules(data)
  assert.equal(match('Салат с баклажаном'), null)
  assert.equal(match('Микрозелень Баклажан'), null)
  save(data, 'Слива', '5')
  assert.equal(applyRules(data)('Сливка'), null)
  assert.equal(
    data.products.every((p) => !p.aliases.length),
    true,
  )
})
test('Scope updates and midnight are based on the local calendar and survive restart', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'collibr-rules-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const data = setup()
  save(data, 'Груша', '7', 'permanent')
  save(data, 'Груша', '7')
  save(data, 'ГРУША', '8')
  assert.equal(data.rules.length, 2)
  assert.equal(applyRules(data)('Груша Конференция').id, '8')
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  assert.equal(applyRules(data, localDay(tomorrow))('Груша').id, '7')
  const store = await openStorage(folder)
  await store.save('products', data.products)
  await store.save('rules', data.rules)
  const reopened = await openStorage(folder)
  assert.equal(applyRules(reopened.data)('Груша').id, '8')
  data.rules[1].day = '2000-01-01'
  await reopened.save('rules', data.rules)
  const after = await openStorage(folder)
  assert.equal(after.data.rules.length, 1)
  assert.equal(applyRules(after.data)('Груша').id, '7')
  const order = matchOrder('ШЕР\nГруша', data)
  order.rows[1].day = '2000-01-01'
  assert.throws(() => resolveNames(order, data), /истёк/)
})
test('Specific rules have priority, stock handling stays in force and removing a rule leaves the generic row blank', () => {
  const data = setup()
  save(data, 'Груша', '7')
  save(data, 'Груша Аббат', '8')
  const source = 'ШЕР\nГруша Аббат\nГруша'
  assert.deepEqual(resolveNames(matchOrder(source, data), data), [
    'ШЕР',
    'Груша Аббат',
    'Груша Конференция',
  ])
  data.products[8].inStock = false
  assert.throws(() => save(data, 'Груша', '8'), /складе/)
  assert.throws(() => save(data, 'Груша', 'bad'), /1С/)
  assert.equal(typeof resolveNames(matchOrder(source, data), data)[1], 'symbol')
  data.rules = []
  const order = matchOrder(source, data)
  assert.equal(order.rows[2].emptyGroup, true)
  assert.equal(resolveNames(order, data)[2], emptyRow)
})
test('Noisy group prefixes, any letter and swaps select the correct active rule', () => {
  const data = setup()
  save(data, 'Арахис', '3')
  save(data, 'Баклажан', '2', 'permanent')
  save(data, 'Груша', '7')
  const match = applyRules(data)
  for (const raw of ['орах', 'ОРАХИС', 'раахис', 'арахси', 'арахус', 'арахс', 'арахиз жареный']) {
    const row = match(raw)
    assert.equal(row?.id, '3', raw)
    assert.ok(row.percent > 0 && row.percent < 100)
  }
  assert.equal(match('наклажан имп').id, '2')
  assert.equal(match('акблажан').id, '2')
  assert.equal(match('труша').id, '7')
  assert.equal(match('ароматизатор'), null)
})

test('Removing one unmatched name preserves siblings and group positions until a rule or alias exists', () => {
  const data = setup()
  data.products.push({ id: 'pending', name: '', aliases: ['Груша', 'Груша спелая'] })
  const input = { sourceId: 'pending', alias: 'Груша' }
  data.products = removeUnmatched(data.products, input)
  assert.deepEqual(data.products.at(-1).aliases, ['Груша спелая'])
  assert.throws(() => removeUnmatched(data.products, input))
  assert.throws(() => removeUnmatched(data.products, { sourceId: '7', alias: 'Груша' }))
  const source = 'ШЕР\nГруша 2 кг\nГруша Аббат\nГруша'
  assert.deepEqual(resolveNames(matchOrder(source, data), data), [
    'ШЕР',
    emptyRow,
    'Груша Аббат',
    emptyRow,
  ])
  save(data, 'Груша', '7')
  assert.equal(resolveNames(matchOrder(source, data), data)[1], 'Груша Конференция')
  data.rules = []
  data.products[8].aliases.push('Груша')
  data.products = [...data.products]
  assert.equal(resolveNames(matchOrder(source, data), data)[1], 'Груша Аббат')
  assert.throws(() => resolveNames(matchOrder('ШЕР\nНеизвестный', data), data))
})
