import { reconcileProducts } from './product-aliases.js'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { validate, defaults } from './schema.js'
import { migrate } from './migration.js'
import { activeRules } from './rules.js'

export async function openStorage(folder) {
  await mkdir(folder, { recursive: true })
  const data = {}
  let queue = Promise.resolve()
  function filename(key) {
    if (key === 'profiles') return path.join(folder, 'calibration-profiles.json')
    return path.join(folder, key + '.json')
  }
  function save(key, value) {
    const checked = validate(key, value)
    const write = async () => {
      const target = filename(key)
      const temp = target + '.' + randomUUID() + '.tmp'
      await writeFile(temp, JSON.stringify({ version: 1, data: checked }, null, 2), {
        flag: 'wx',
        flush: true,
      })
      await rename(temp, target)
      data[key] = checked
    }
    const pending = queue.then(write)
    queue = pending.catch(() => {})
    return pending
  }
  for (const [key, initial] of Object.entries(defaults)) {
    const file = filename(key)
    try {
      const packet = JSON.parse(await readFile(file, 'utf8'))
      if (packet.version !== 1) throw new Error('Неизвестная версия файла')
      let value = migrate(key, packet.data)
      if (key === 'products') {
        const checked = validate(key, value)
        const merged = reconcileProducts(checked)
        if (merged !== checked) value = merged
      }
      if (value !== packet.data) {
        validate(key, value)
        await writeFile(file + '.' + randomUUID() + '.bak', JSON.stringify(packet, null, 2), {
          flag: 'wx',
        })
        await save(key, value)
      } else data[key] = validate(key, value)
    } catch (error) {
      if (error.code !== 'ENOENT')
        throw new Error(
          'Ошибка чтения ' + file + '. Файл сохранён без изменений. ' + error.message.slice(0, 250),
        )
      await save(key, initial)
    }
  }
  const rules = activeRules(data.rules)
  if (rules.length !== data.rules.length) await save('rules', rules)
  return { data, save, flush: () => queue }
}
