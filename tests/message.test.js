import test from 'node:test'
import assert from 'node:assert/strict'
import { matchOrder, parseOrder, resolveNames } from '../electron/orders.js'
import { validate } from '../electron/schema.js'

test('MAX lines with weights, bullets, pack sizes, notes and numbered names', () => {
  const order = parseOrder(
    '**КЛИЕНТ ОПРО 2**\nОСНОВНОЙ СПИСОК\n• Банан — 5 кг (спелый!)\n1) Лук зел 0,5\n2) Картофель беби мелкий 3кг\nЗЕЛЕНЬ\nУкроп 700гр\nБанан 5 шт.',
  )
  assert.deepEqual(order.products, ['Банан', 'Лук зел', 'Картофель беби мелкий', 'Укроп', 'Банан'])
  assert.equal(order.client, 'ОПРО 2')
  assert.equal(order.errors.length, 0)
})
test('Greenery in pieces becomes microgreens, with no double prefix', () => {
  const order = parseOrder(
    'ШЕР\nГорох 1шт\nУкроп 2 ШТ.\nМикро горох — 3 штуки\nКинза 1 штука\nУкроп 0,5 кг\nМикрозелень горох 1шт\nЛимон 2шт\nАйсберг 3шт',
  )
  assert.deepEqual(order.products, [
    'Микрозелень Горох',
    'Микрозелень Укроп',
    'Микрозелень Горох',
    'Микрозелень Кинза',
    'Укроп',
    'Микрозелень Горох',
    'Лимон',
    'Айсберг',
  ])
})
test('Additional orders and corrections are excluded', () => {
  for (const source of [
    'Дозаказ\nКлиент А\nБанан',
    'ШЕР\nДо заказ\nГорох',
    'Клиент Б\nКорректировка\nЧерри 1 кг',
    'А\nпредзаказ\nТомат',
  ])
    assert.ok(parseOrder(source).errors.length)
})
test('Unmapped clients and products and pending 1C names are different failures', () => {
  const products = validate('products', [{ id: 'banana', name: '', aliases: ['Банан', 'Бананы'] }])
  assert.throws(() => validate('clients', products))
  const data = {
    clients: [
      { id: 'a', name: 'СЁМА', aliases: [] },
      { id: 'b', name: 'СЕМА', aliases: [] },
    ],
    history: [],
    products,
  }
  const unknown = matchOrder('Клиент НОВЫЙ\nБананчик', data)
  assert.equal(unknown.rows[0].status, 'такого клиента нет в базе')
  assert.equal(unknown.rows[1].status, 'такого товара нет в базе')
  assert.throws(() => resolveNames(unknown, data))
  const found = matchOrder('Клиент Сёма\nБананы 3кг', data)
  assert.equal(found.rows[0].id, 'a')
  assert.equal(found.rows[1].id, 'banana')
  assert.throws(() => resolveNames(found, data), /Укажите наименование в 1С/)
  products[0].name = 'Точное имя'
  assert.deepEqual(resolveNames(found, data), ['СЁМА', 'Точное имя'])
})
