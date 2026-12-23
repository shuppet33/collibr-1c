import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeNames, nameColumn } from '../electron/import-names.js'
import { matchOrder, resolveNames } from '../electron/orders.js'
import { productMatcher } from '../electron/product-matcher.js'
import { productOptions } from '../src/search.js'
import { distance } from '../shared/product-search.js'

function catalog(names) {
  const { list } = mergeNames([], names)
  return { products: list, clients: [{ id: 's', name: 'ШЕР', aliases: [] }], history: [] }
}

test('Import preserves existing names, stock and aliases and is repeatable', () => {
  const names = nameColumn([
    ['Отчет'],
    ['Код', 'Наименование'],
    [1, 'Лук зеленый'],
    [2, 'Груша Аббат'],
    [3, 'Груша Аббат'],
  ])
  const initial = [
    { id: 'onion', name: '', aliases: ['Лук зелёный', 'Зел лук'], inStock: false },
    { id: 'pear', name: 'Груша Конференция', aliases: ['Груша кф'] },
  ]
  const result = mergeNames(initial, names)
  assert.equal(result.added, 1)
  assert.equal(result.skipped, 1)
  assert.equal(result.filled, 1)
  assert.deepEqual(result.list[0], { ...initial[0], name: 'Лук зеленый' })
  assert.deepEqual(result.list[1], initial[1])
  assert.deepEqual(mergeNames(result.list, names).list, result.list)
  assert.throws(() => nameColumn([['123', 'Огурец']]))
  assert.equal(mergeNames([{ id: 'b', aliases: ['А', 'Б'], name: '' }], ['А', 'Б']).filled, 0)
})
test('Confident abbreviations, reordered tokens and typos resolve to verbatim 1C names', () => {
  const names = [
    'Лук зеленый',
    'Огурцы колючие',
    'Огурцы длинные',
    'Картофель голандка',
    'Помидоры черри',
    'Банан',
    'Груша Конференция',
    'Микрозелень Горох, лоток',
  ]
  const data = catalog(names)
  data.products[6].aliases = ['Груша кф']
  data.products[5].aliases = ['Бананы']
  const order = matchOrder(
    'ШЕР\nзЕл. ЛуК 1 кг\nОгур кол\nОгур дл\nКартоф гол\nПомидор чери\nБаннаны\nГруша кф\nГорох 1шт',
    data,
  )
  assert.deepEqual(resolveNames(order, data), ['ШЕР', ...names])
  assert.equal(order.rows[1].source, 'зЕл. ЛуК 1 кг')
  assert.equal(productOptions(data.products, 'дл огур', [])[0].name, 'Огурцы длинные')
})
test('Closest names and packaging are preselected, an unknown row still blocks input', () => {
  const data = catalog([
    'Товар',
    'Товар 2,5 кг',
    'Товар 0,7 кг',
    'Товар мини',
    'Груша Конференция',
    'Груша Форель, кг',
  ])
  data.products.push({ id: 'empty', name: '', aliases: ['Груша'] })
  const order = matchOrder('ШЕР\nТовар 0,7 кг\nГруша 2 кг\nТовар мини\nНеведомый', data)
  const [, item, pear, mini, unknown] = order.rows
  assert.equal(item.id, data.products[2].id)
  assert.equal(item.suggestions[0], data.products[2].id)
  assert.ok(item.suggestions.includes(data.products[1].id))
  assert.equal(pear.id, pear.suggestions[0])
  assert.ok(pear.percent > 0 && pear.percent < 100)
  assert.equal(pear.suggestions.length, 2)
  assert.equal(mini.id, data.products[3].id)
  assert.equal(unknown.status, 'такого товара нет в базе')
  assert.throws(() => resolveNames(order, data))
})
test('A shared colour or abbreviation alone does not suggest a different product', () => {
  const data = catalog(['Банан', 'Манго желтый', 'Груша Конференция', 'Грибы Лисичка'])
  data.products[2].aliases = ['Груша кф']
  const match = productMatcher(data.products)
  assert.deepEqual(match('Банан желтый').suggestions, [data.products[0].id])
  assert.deepEqual(match('Грибы кф').suggestions, [data.products[3].id])
})
test('Closest available description is selected while exact duplicate identities conflict', () => {
  const data = catalog([
    'Перец зеленый',
    'Шампиньон /мелкий/',
    'Картофель голандка',
    'Картофель голандка молодой',
    'Киви 1 кг',
  ])
  const match = productMatcher(data.products)
  for (const raw of ['Перец красный', 'Шампиньон', 'Картоф гол', 'Киви', 'Картофель голандка крупный']) {
    const row = match(raw)
    assert.ok(row.id, raw)
    assert.equal(row.id, row.suggestions[0])
  }
  assert.equal(match('Картофель голандка').id, data.products[2].id)
  const conflict = productMatcher([
    { id: '1', name: 'Товар', aliases: [] },
    { id: '2', name: 'Товар', aliases: [] },
  ])
  assert.equal(conflict('товар').status, 'Конфликт')
})
test('First, middle, last letters and adjacent transpositions work for ordinary products', () => {
  const { products } = catalog([
    'Морковь',
    'Свекла',
    'Банан',
    'Лук зеленый',
    'Укроп',
    'Микрозелень Горох, лоток',
  ])
  const match = productMatcher(products)
  assert.equal(distance('абв', 'бав'), 1)
  for (const raw of ['Норковь', 'Орковь', 'Морквоь', 'Морквь', 'Морковы', 'Моорковь', 'Омрковь']) {
    const row = match(raw)
    assert.equal(row.id, products[0].id, raw)
    assert.ok(row.percent > 0 && row.percent < 100)
  }
  assert.equal(match('лук зелнеый').id, products[3].id)
  assert.equal(match('Микрозелень Укроп').id, undefined)
  assert.notEqual(match('Горох').id, products[5].id)
  assert.equal(match('Морковь').percent, 100)
})
