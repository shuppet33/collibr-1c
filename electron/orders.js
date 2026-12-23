import Fuse from 'fuse.js'
import { createHash } from 'node:crypto'
import {emptyRow, productLines} from '../shared/product-lines.js'

export function parseOrder(source) {
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const client = (lines.shift() || '').replace(/^клиент(?:\s+|:\s*|$)/iu, '').trim()
  const errors = []
  if (!client) errors.push('Укажите клиента в первой строке')
  if (!lines.length) errors.push('Не указаны товары')
  if ([client, ...lines].some((name) => name.length > 300 || /\p{Cc}/u.test(name)))
    errors.push('Некорректная строка или длина более 300 символов')
  return { source, client, products: lines, count: lines.length, errors }
}
export function normalize(name) {
  return name
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
}
export function fingerprint(order) {
  return createHash('sha256')
    .update(JSON.stringify([order.client, ...order.products].map(normalize)))
    .digest('hex')
}
export function matcher(records) {
  const rows = records.map((record) => ({
    id: record.id,
    terms: [record.name, ...record.aliases].map(normalize),
  }))
  const fuse = new Fuse(rows, { keys: ['terms'], threshold: 0.4, ignoreLocation: true })
  return (raw) => {
    const term = normalize(raw)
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
  const rows = [matcher(data.clients)(order.client), ...order.products.map(matcher(data.products))]
  return { source, hash, rows, duplicate: data.history.some((entry) => entry.hash === hash) }
}
export function resolveNames(order, data) {
  const [customer,...items]=order.rows
  const client=data.clients.find(entry=>entry.id===customer.id)
  if(!client) throw new Error('Сопоставьте клиента')
  const names=productLines(items,data.products).map(line=>{
    if(line.empty) return emptyRow
    if(!line.name) throw new Error('Сопоставьте все товары и проверьте замены')
    return line.name
  })
  return [client.name,...names]
}
