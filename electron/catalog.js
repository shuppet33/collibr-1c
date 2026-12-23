import { randomUUID } from 'node:crypto'
import { dialog } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { catalog } from './schema.js'
import { matchOrder, normalize } from './orders.js'
import {productLines} from '../shared/product-lines.js'

export function createCatalog(session) {
  const { data, view, save, update } = session
  function refresh() {
    view.preview=[]
    if (!view.order) return update('idle', 'Справочник обновлён')
    view.order = matchOrder(view.order.source, data)
    status()
  }
  function status() {
    view.preview=[]
    if (view.order.rows.some((row) => !row.id))
      return update('waitingForProduct', 'Уточните соответствия')
    const lines=productLines(view.order.rows.slice(1),data.products)
    const blanks=lines.filter(line=>line.empty).length
    if(blanks) return update('idle','Пустых строк в номенклатуре — '+blanks+'. Проверьте позиции перед запуском.')
    update('idle', 'Все соответствия определены')
  }
  async function stock({id,inStock}){
    const products=[...data.products]
    const index=products.findIndex(item=>item.id===id)
    if(index<0) throw new Error('Товар не найден')
    products[index]={...products[index],inStock}
    await save('products',products)
    if(!view.order) return update('idle','Наличие на складе обновлено')
    for(const row of view.order.rows.slice(1)){
      if(row.id!==id) continue
      delete row.choice
      delete row.replacementId
    }
    status()
  }
  function replacement({index,choice,id}){
    const row=view.order?.rows[index]
    if(!row?.id) throw new Error('Сначала сопоставьте товар')
    if(!data.products.some(item=>item.id===row.id && item.inStock===false)) throw new Error('Товар есть на складе')
    if(choice==='replace' && !data.products.some(item=>item.id===id && item.id!==row.id && item.inStock!==false)){
      throw new Error('Выберите другой товар в наличии')
    }
    row.choice=choice
    delete row.replacementId
    if(choice==='replace') row.replacementId=id
    status()
  }
  async function change(key, list) {
    await save(key, list)
    refresh()
  }
  async function resolve({ index, id, name, remember }) {
    const row = view.order?.rows[index]
    if (!row) throw new Error('Позиция недоступна')
    let key = 'products'
    if (index === 0) key = 'clients'
    let entry = data[key].find((record) => record.id === id)
    const entries = [...data[key]]
    if (name) {
      entry = { name, id: randomUUID(), aliases: [] }
      entries.push(entry)
    }
    if (!entry) throw new Error('Выберите запись или создайте новую')
    if (remember) {
      const original = normalize(row.raw)
      const conflict = entries.some(
        (record) =>
          record.id !== entry.id &&
          [record.name, ...record.aliases].some((term) => normalize(term) === original),
      )
      if (conflict)
        throw new Error('Конфликт псевдонима. Снимите флажок запоминания или исправьте справочник.')
      if (![entry.name, ...entry.aliases].some((term) => normalize(term) === original)) {
        entries[entries.indexOf(entry)] = { ...entry, aliases: [...entry.aliases, row.raw] }
      }
    }
    if (name || remember) await save(key, entries)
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
  return { change, resolve, transfer, status,replacement,stock }
}
