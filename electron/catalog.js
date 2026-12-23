import { dialog } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { catalog } from './schema.js'
import { matchOrder } from './orders.js'
import { normalize, clientKey } from '../shared/names.js'
import { productLines } from '../shared/product-lines.js'

export function createCatalog(session) {
  const { data, view, save, update } = session
  function refresh() {
    view.preview = []
    if (!view.order) return update('idle', 'Справочник обновлён')
    view.order = matchOrder(view.order.source, data)
    status()
  }
  function status() {
    view.preview = []
    const unresolved = view.order.rows.find((row) => !row.id)
    if (unresolved) return update('waitingForProduct', unresolved.status + ' — ' + unresolved.raw)
    const lines = productLines(view.order.rows.slice(1), data.products)
    if (lines.some((line) => line.missingId))
      return update('waitingForProduct', 'Укажите наименование в 1С для отмеченных товаров')
    const blanks = lines.filter((line) => line.empty).length
    if (blanks)
      return update(
        'idle',
        'Пустых строк в номенклатуре — ' + blanks + '. Проверьте позиции перед запуском.',
      )
    update('idle', 'Все соответствия определены')
  }
  async function stock({ id, inStock }) {
    const products = [...data.products]
    const index = products.findIndex((item) => item.id === id)
    if (index < 0) throw new Error('Товар не найден')
    products[index] = { ...products[index], inStock }
    await save('products', products)
    if (!view.order) return update('idle', 'Наличие на складе обновлено')
    for (const row of view.order.rows.slice(1)) {
      if (row.id !== id) continue
      delete row.choice
      delete row.replacementId
    }
    status()
  }
  function replacement({ index, choice, id }) {
    const row = view.order?.rows[index]
    if (!row?.id) throw new Error('Сначала сопоставьте товар')
    if (!data.products.some((item) => item.id === row.id && item.inStock === false))
      throw new Error('Товар есть на складе')
    if (
      choice === 'replace' &&
      !data.products.some((item) => item.id === id && item.id !== row.id && item.inStock !== false)
    ) {
      throw new Error('Выберите другой товар в наличии')
    }
    row.choice = choice
    delete row.replacementId
    if (choice === 'replace') row.replacementId = id
    status()
  }
  async function change(key, list) {
    await save(key, list)
    refresh()
  }
  async function setProductName({ id, name }) {
    const index = data.products.findIndex((entry) => entry.id === id)
    if (index < 0) throw new Error('такого товара нет в базе')
    const products = [...data.products]
    products[index] = { ...products[index], name }
    await save('products', products)
    if (view.order) status()
    else update('idle', 'Наименование 1С сохранено')
  }
  async function resolve({ index, id, remember }) {
    const row = view.order?.rows[index]
    if (!row) throw new Error('Позиция недоступна')
    let key = 'products'
    if (index === 0) key = 'clients'
    if (index === 0 && row.status === 'такого клиента нет в базе') throw new Error(row.status)
    const entry = data[key].find((record) => record.id === id)
    const entries = [...data[key]]
    if (!entry) throw new Error('Выберите существующую запись')
    let toKey = normalize
    if (index === 0) toKey = clientKey
    if (remember) {
      const original = toKey(row.raw)
      const conflict = entries.some(
        (record) =>
          record.id !== entry.id &&
          [record.name, ...record.aliases].some((term) => toKey(term) === original),
      )
      if (conflict)
        throw new Error('Конфликт псевдонима. Снимите флажок запоминания или исправьте справочник.')
      if (![entry.name, ...entry.aliases].some((term) => toKey(term) === original)) {
        entries[entries.indexOf(entry)] = { ...entry, aliases: [...entry.aliases, row.raw] }
      }
    }
    if (remember) await save(key, entries)
    row.id = entry.id
    row.status = 'Вручную'
    if (remember) {
      for (const other of view.order.rows.slice(1)) {
        if (key === 'products' && !other.id && normalize(other.raw) === normalize(row.raw)) {
          other.id = entry.id
          other.status = 'Псевдоним'
        }
      }
    }
    status()
  }
  async function transfer(key, action) {
    const filters = [{ name: 'JSON', extensions: ['json'] }]
    if (action === 'export') {
      const { filePath } = await dialog.showSaveDialog({ defaultPath: key + '.json', filters })
      if (filePath) await writeFile(filePath, JSON.stringify(data[key], null, 2))
      return
    }
    const { filePaths } = await dialog.showOpenDialog({ filters, properties: ['openFile'] })
    if (!filePaths.length) return
    const packet = JSON.parse((await readFile(filePaths[0], 'utf8')).replace(/^\uFEFF/, ''))
    const imported = catalog.parse(packet.data || packet)
    await change(key, [...data[key], ...imported])
  }
  return { change, resolve, transfer, status, replacement, stock, setProductName }
}
