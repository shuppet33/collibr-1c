import { assignAlias, reconcileProducts, removeUnmatched } from './product-aliases.js'
import { dialog } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { catalog } from './schema.js'
import { matchOrder } from './orders.js'
import { normalize, clientKey } from '../shared/names.js'
import { productLines } from '../shared/product-lines.js'
import { readNames, mergeNames } from './import-names.js'
import { activeRules, putRule } from './rules.js'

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
    const unresolved = view.order.rows.find((row) => !row.id && !row.emptyGroup)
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
    if (
      key === 'products' &&
      data.rules.some((rule) => !list.some((item) => item.id === rule.targetId && item.name))
    )
      throw new Error('Сначала измените или удалите правило, использующее этот товар')
    await save(key, list)
    refresh()
  }
  async function replaceRules(rules) {
    await save('rules', rules)
    if (!view.order) return update('idle', 'Правила обновлены')
    const rows = matchOrder(view.order.source, data).rows
    for (const [index, next] of rows.entries()) {
      const previous = view.order.rows[index]
      if (!previous.ruleId && !next.ruleId) continue
      if (previous.ruleId === next.ruleId && previous.id === next.id && previous.status === next.status)
        continue
      view.order.rows[index] = next
    }
    status()
  }
  async function rule(value) {
    if (value.action === 'remove') return replaceRules(data.rules.filter((rule) => rule.id !== value.id))
    return replaceRules(putRule(data, value))
  }
  async function expire() {
    const active = activeRules(data.rules)
    if (active.length === data.rules.length) return false
    await replaceRules(active)
    return true
  }
  async function deleteUnmatched(value) {
    await change('products', removeUnmatched(data.products, value))
  }
  async function linkAlias(value) {
    await change('products', assignAlias(data.products, value))
  }
  async function setProductName({ id, name }) {
    const index = data.products.findIndex((entry) => entry.id === id)
    if (index < 0) throw new Error('такого товара нет в базе')
    const target = data.products.find((item) => item.name && normalize(item.name) === normalize(name))
    if (target && target.id !== id) {
      let list = data.products
      for (const alias of data.products[index].aliases)
        list = assignAlias(list, { sourceId: id, targetId: target.id, alias })
      return change('products', list)
    }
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
    let entries = [...data[key]]
    if (!entry) throw new Error('Выберите существующую запись')
    let toKey = normalize
    if (index === 0) toKey = clientKey
    if (remember) {
      const original = toKey(row.raw)
      const conflict = entries.some(
        (record) =>
          record.id !== entry.id &&
          (record.name || !entry.name) &&
          [record.name, ...record.aliases].some((term) => toKey(term) === original),
      )
      if (conflict)
        throw new Error('Конфликт псевдонима. Снимите флажок запоминания или исправьте справочник.')
      if (![entry.name, ...entry.aliases].some((term) => toKey(term) === original)) {
        entries[entries.indexOf(entry)] = { ...entry, aliases: [...entry.aliases, row.raw] }
      }
    }
    if (remember && key === 'products' && entry.name) {
      for (const source of data.products) {
        if (source.name) continue
        const alias = source.aliases.find((term) => normalize(term) === normalize(row.raw))
        if (alias) entries = assignAlias(entries, { sourceId: source.id, targetId: id, alias })
      }
    }
    if (remember) await save(key, entries)
    delete row.emptyGroup
    row.id = entry.id
    delete row.ruleId
    delete row.day
    delete row.group
    delete row.percent
    delete row.choice
    delete row.replacementId
    row.status = 'Вручную'
    if (remember) {
      for (const other of view.order.rows.slice(1)) {
        if (
          key === 'products' &&
          !other.id &&
          normalize(other.raw) === normalize(row.raw) &&
          !/\d/.test(entry.name) &&
          other.status !== 'Выберите вариант 1С'
        ) {
          other.id = entry.id
          other.status = 'Псевдоним'
          delete other.percent
        }
      }
    }
    status()
  }
  async function importNames() {
    const { filePaths } = await dialog.showOpenDialog({
      title: 'Выберите выгрузку номенклатуры 1С',
      filters: [{ name: 'Наименования 1С', extensions: ['xlsx', 'csv', 'txt'] }],
      properties: ['openFile'],
    })
    if (!filePaths.length) return
    const names = await readNames(filePaths[0])
    const { list, added, filled, skipped, merged } = mergeNames(data.products, names)
    if (!added && !filled && !merged) return update('idle', 'Все наименования уже есть в справочнике')
    const details = [
      'Новых наименований — ' + added + '. Заполнится пустых полей по совпадению — ' + filled + '.',
      'Записей MAX с новыми соответствиями 1С — ' + merged + '.',
      'Уже есть или повторяются — ' + skipped + '. Одинаковые названия учитываются один раз.',
      'Существующие названия и склад сохранятся. Выборы в открытой заявке сбросятся.',
      '',
      ...names.slice(0, 5),
    ]
    const { response } = await dialog.showMessageBox({
      type: 'question',
      message: 'Загрузить названия из 1С?',
      detail: details.join('\n'),
      buttons: ['Загрузить', 'Отмена'],
      defaultId: 1,
      cancelId: 1,
    })
    if (response === 0) await change('products', list)
  }
  async function transfer(key, action) {
    if (action === 'names' && key === 'products') return importNames()
    if (action === 'names') throw new Error('Выберите справочник товаров')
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
    let list = [...data[key], ...imported]
    if (key === 'products') list = reconcileProducts(catalog.parse(list))
    await change(key, list)
  }
  return {
    deleteUnmatched,
    linkAlias,
    change,
    resolve,
    transfer,
    status,
    replacement,
    stock,
    setProductName,
    rule,
    expire,
  }
}
