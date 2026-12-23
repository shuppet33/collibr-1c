import Fuse from 'fuse.js'
import { createHash } from 'node:crypto'
import { emptyRow, productLines } from '../shared/product-lines.js'
import { clientCode, isExtraOrder, productNames } from './message.js'
import { normalize, clientKey } from '../shared/names.js'
export { normalize } from '../shared/names.js'

export function parseOrder(source) {
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const client = clientCode(lines.shift() || '')
  const errors = []
  if (isExtraOrder(client) || lines.some(isExtraOrder))
    errors.push('Дозаказы и изменения заявок не обрабатываются')
  if (lines.some((line) => /^кл[ит]ент\s/iu.test(line)))
    errors.push('Скопируйте одну заявку без переписки')
  const products = lines.flatMap(productNames)
  if (!client) errors.push('Укажите клиента в первой строке')
  if (!products.length) errors.push('Не указаны товары')
  if ([client, ...products].some((name) => name.length > 300 || /\p{Cc}/u.test(name)))
    errors.push('Некорректная строка или длина более 300 символов')
  return { source, client, products, count: products.length, errors }
}
export function fingerprint(order) {
  return createHash('sha256')
    .update(JSON.stringify([clientKey(order.client), ...order.products.map(normalize)]))
    .digest('hex')
}
export function matcher(records, toKey = normalize) {
  const rows = records.map((record) => ({
    id: record.id,
    terms: [record.name, ...record.aliases].filter(Boolean).map(toKey),
  }))
  const fuse = new Fuse(rows, { keys: ['terms'], threshold: 0.4, ignoreLocation: true })
  return (raw) => {
    const term = toKey(raw)
    const hits = rows.filter((row) => row.terms.includes(term))
    if (hits.length === 1) return { raw, id: hits[0].id, status: 'Точно', suggestions: [] }
    if (hits.length > 1) return { raw, status: 'Конфликт', suggestions: hits.map((row) => row.id) }
    return {
      raw,
      status: 'Уточните',
      suggestions: fuse.search(term, { limit: 5 }).map((hit) => hit.item.id),
    }
  }
}
export function matchOrder(source, data) {
  const order = parseOrder(source)
  if (order.errors.length) throw new Error(order.errors.join('. '))
  const hash = fingerprint(order)
  const customer = matcher(data.clients, clientKey)(order.client)
  if (customer.status === 'Уточните') customer.status = 'такого клиента нет в базе'
  const items = order.products.map(matcher(data.products))
  for (const item of items) if (item.status === 'Уточните') item.status = 'такого товара нет в базе'
  const rows = [customer, ...items]
  return { source, hash, rows, duplicate: data.history.some((entry) => entry.hash === hash) }
}
export function resolveNames(order, data) {
  const [customer, ...items] = order.rows
  const client = data.clients.find((entry) => entry.id === customer.id)
  if (!client) throw new Error(customer.status)
  const names = productLines(items, data.products).map((line) => {
    if (line.empty) return emptyRow
    if (!line.name) throw new Error(line.status)
    return line.name
  })
  return [client.name, ...names]
}
