import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { validate } from '../electron/schema.js'
import { clientKey, normalize } from '../shared/names.js'
import { conflicts } from '../src/search.js'

const folder = path.join(process.env.APPDATA, 'collibr-1c')
const pending = []
for (const key of ['clients', 'products']) {
  const list = validate(key, JSON.parse(await readFile('catalogs/' + key + '.json', 'utf8')))
  let toKey = clientKey
  if (key === 'products') toKey = normalize
  if (conflicts(list, toKey).length) throw new Error('Конфликт имён в ' + key)
  const filename = path.join(folder, key + '.json')
  try {
    const current = JSON.parse(await readFile(filename, 'utf8'))
    if (current.version !== 1 || !Array.isArray(current.data))
      throw new Error('Проверьте файл ' + filename)
    const ids = new Set(current.data.map((entry) => entry.id))
    if (!list.every((entry) => ids.has(entry.id)))
      throw new Error('Файл уже существует, данные сохранены. ' + filename)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    pending.push({ filename, data: list })
  }
}
await mkdir(folder, { recursive: true })
for (const { filename, data } of pending) {
  await writeFile(filename, JSON.stringify({ version: 1, data }, null, 2), { flag: 'wx', flush: true })
  console.log(filename, data.length)
}
