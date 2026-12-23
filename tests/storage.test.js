import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { openStorage } from '../electron/storage.js'
import test from 'node:test'
import assert from 'node:assert/strict'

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
