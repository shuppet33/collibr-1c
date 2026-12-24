import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { openStorage } from '../electron/storage.js'
import { defaultScenario } from '../shared/scenario.js'
import test from 'node:test'
import assert from 'node:assert/strict'

test('Existing scenarios switch to manual copy once, preserving waits and a backup', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'collibr-test-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const gate = defaultScenario.findIndex((step) => step.gate === 'copy')
  const expected = defaultScenario.toSpliced(gate + 1, 0, { type: 'wait', value: 500 })
  const old = expected.toSpliced(
    gate - 1,
    2,
    { type: 'pause', value: 'Выберите оригинал вручную и продолжите', gate: 'document' },
    { type: 'click', point: 'copy' },
    {
      type: 'pause',
      gate: 'copy',
      value:
        'Проверьте, что открыта новая копия. Разрешить статус «Реализовано» и удаление старых строк в копии?',
    },
  )
  const packet = { version: 1, data: old }
  await writeFile(path.join(folder, 'scenarios.json'), JSON.stringify(packet))
  assert.deepEqual((await openStorage(folder)).data.scenarios, expected)
  assert.deepEqual((await openStorage(folder)).data.scenarios, expected)
  const backups = (await readdir(folder)).filter((name) => name.endsWith('.bak'))
  assert.equal(backups.length, 1)
  assert.deepEqual(JSON.parse(await readFile(path.join(folder, backups[0]), 'utf8')), packet)
})

test('Local files survive a restart and corrupt ones are preserved', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'collibr-test-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const store = await openStorage(folder)
  const products = [{ id: '1', name: 'Лук', aliases: ['Лук красный'] }]
  await Promise.all([store.save('products', []), store.save('products', products)])
  assert.deepEqual((await openStorage(folder)).data.products, products)
  const stock = [
    { ...products[0], inStock: false, replacementId: '2' },
    { id: '2', name: 'Лук белый', aliases: [], inStock: true },
  ]
  await store.save('products', stock)
  assert.deepEqual((await openStorage(folder)).data.products, stock)
  const file = path.join(folder, 'products.json')
  await writeFile(file, 'broken')
  await assert.rejects(openStorage(folder), /products.json/)
  assert.equal(await readFile(file, 'utf8'), 'broken')
})

test('Valid short delays survive restart and legacy delays migrate to 800 ms', async (t) => {
  const folder = await mkdtemp(path.join(tmpdir(), 'collibr-delay-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const store = await openStorage(folder)
  assert.equal(store.data.settings.delay, 800)
  for (const delay of [150, 200, 499, 1200]) {
    await store.save('settings', { ...store.data.settings, delay })
    assert.equal((await openStorage(folder)).data.settings.delay, delay)
  }
  for (const delay of [80, 149]) {
    const packet = { version: 1, data: { ...store.data.settings, delay } }
    await writeFile(path.join(folder, 'settings.json'), JSON.stringify(packet))
    assert.equal((await openStorage(folder)).data.settings.delay, 800)
  }
})
