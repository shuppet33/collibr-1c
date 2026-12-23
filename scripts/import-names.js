import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import path from 'node:path'
import { mergeNames, readNames } from '../electron/import-names.js'
import { openStorage } from '../electron/storage.js'
import { validate } from '../electron/schema.js'

const names = await readNames(process.argv[2])
const folder = path.join(process.env.APPDATA, 'collibr-1c')
const file = path.join(folder, 'products.json')
const store = await openStorage(folder)
const { list, added, filled, skipped } = mergeNames(store.data.products, names)
const products = validate('products', list)
if (added || filled) {
  const backup = file + '.' + Date.now() + '.bak'
  await copyFile(file, backup, constants.COPYFILE_EXCL)
  console.log('Копия', backup)
  await store.save('products', products)
}
const current = JSON.parse(await readFile(file, 'utf8')).data
const stored = new Set(current.map((item) => item.name))
if (!names.every((name) => stored.has(name))) throw new Error('Проверьте выгрузку и сохранённые имена')
await writeFile('catalogs/products-1c.json', JSON.stringify(current, null, 2) + '\n')
console.log({ added, filled, skipped, verified: names.length })
