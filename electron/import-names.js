import { reconcileProducts } from './product-aliases.js'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import readXlsxFile from 'read-excel-file/node'
import { parse } from 'csv-parse/sync'
import { clientKey } from '../shared/names.js'
import { productKey } from '../shared/product-search.js'
import { label } from './schema.js'

const header =
  /^(?:наименование(?: (?:товара|номенклатуры|1с|полное))?|номенклатура(?:\.наименование)?|название(?: товара)?|товар)$/iu
function isTitle(value) {
  return header.test(String(value).trim())
}
export function nameColumn(rows) {
  const start = rows.slice(0, 40).findIndex((row) => row.some(isTitle))
  let column = 0
  if (start >= 0) {
    column = rows[start].findIndex(isTitle)
    const preferred = rows[start].findIndex((cell) => /^наименование$/iu.test(String(cell).trim()))
    if (preferred >= 0) column = preferred
  } else if (rows.some((row) => row.filter((cell) => String(cell ?? '').trim()).length > 1)) {
    throw new Error('Укажите заголовок «Наименование» или оставьте один столбец с названиями.')
  }
  const names = []
  for (const row of rows.slice(start + 1)) {
    const cell = String(row[column] ?? '').trim()
    if (!cell || isTitle(cell) || /^итого:?$/iu.test(cell)) continue
    if (!label.safeParse(cell).success)
      throw new Error('Проверьте наименование «' + cell.slice(0, 60) + '»')
    names.push(cell)
  }
  if (!names.length) throw new Error('В выбранном столбце нет наименований')
  return names
}
function textRows(buffer) {
  let text = buffer.toString('utf8')
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1251').decode(buffer)
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  let delimiter = ';'
  if (lines.some((line) => line.includes('\t'))) delimiter = '\t'
  else if (
    !text.includes(';') &&
    lines.some((line) => line.split(',').some((field) => isTitle(field.replaceAll('"', ''))))
  )
    delimiter = ','
  return parse(text, {
    delimiter,
    trim: true,
    bom: true,
    relax_column_count: true,
    skip_empty_lines: true,
  })
}
export async function readNames(file) {
  if (path.extname(file).toLowerCase() === '.xlsx') return nameColumn(await readXlsxFile(file))
  return nameColumn(textRows(await readFile(file)))
}

export function mergeNames(products, names) {
  const list = [...products]
  const known = new Set()
  const empty = new Map()
  for (const [index, product] of products.entries()) {
    if (product.name) {
      known.add(clientKey(product.name))
      continue
    }
    for (const alias of product.aliases) {
      const key = productKey(alias)
      if (!empty.has(key)) empty.set(key, new Set())
      empty.get(key).add(index)
    }
  }
  const unique = new Map()
  for (const name of names) {
    if (!known.has(clientKey(name))) unique.set(clientKey(name), name)
  }
  const matches = new Map()
  for (const name of unique.values()) {
    const indices = empty.get(productKey(name))
    if (indices?.size !== 1) continue
    const [index] = indices
    if (matches.has(index)) matches.set(index, null)
    else matches.set(index, name)
  }
  let filled = 0
  for (const [index, name] of matches) {
    if (!name) continue
    list[index] = { ...list[index], name }
    unique.delete(clientKey(name))
    filled++
  }
  for (const name of unique.values()) list.push({ id: randomUUID(), name, aliases: [] })
  const merged = reconcileProducts(list)
  return {
    list: merged,
    merged: list.filter((item) => !item.name && !merged.includes(item)).length,
    added: unique.size,
    filled,
    skipped: names.length - unique.size - filled,
  }
}
