import test from 'node:test'
import assert from 'node:assert/strict'
import { assignAlias, reconcileProducts } from '../electron/product-aliases.js'
import { mergeNames } from '../electron/import-names.js'
import { productMatcher } from '../electron/product-matcher.js'

const oval = {
  id: 'oval',
  name: 'Авокадо /овальный/',
  aliases: ['Авокадо овальный'],
  inStock: false,
  replacementId: 'round',
}
const round = { id: 'round', name: 'Авокадо /круглый/', aliases: [] }
const soft = { id: 'soft', name: '', aliases: ['Авокадо мягкий', 'Авокадо мягкое'] }
const pick = { sourceId: 'soft', targetId: 'round', alias: 'Авокадо мягкий' }
test('Existing 1C cards receive only unambiguous MAX groups on repeat import', () => {
  const source = [oval, round, soft, { id: 'pending', name: '', aliases: ['Авокадо овальный мягкий'] }]
  const { list, merged } = mergeNames(source, [oval.name, round.name])
  assert.equal(merged, 1)
  assert.deepEqual(list, [
    { ...oval, aliases: [...oval.aliases, 'Авокадо овальный мягкий'] },
    round,
    soft,
  ])
  assert.equal(reconcileProducts(list), list)
  assert.equal(productMatcher(list)('Авокадо овальный мягкий').id, 'oval')
  assert.equal(reconcileProducts([{ ...round, name: 'Авокадо' }, soft]).length, 1)
})
test('A manual choice moves one alias, preserves the rest and rejects stale choices', () => {
  const source = [oval, round, soft]
  const list = assignAlias(source, pick)
  assert.deepEqual(list[1].aliases, [pick.alias])
  assert.deepEqual(list[2].aliases, ['Авокадо мягкое'])
  assert.equal(productMatcher(list)(pick.alias).id, 'round')
  assert.throws(() => assignAlias(list, pick))
  assert.throws(() => assignAlias(source, { ...pick, targetId: 'unknown' }))
  assert.equal(assignAlias(list, { ...pick, alias: 'Авокадо мягкое' }).length, 2)
  assert.throws(() => assignAlias([{ ...oval, aliases: [pick.alias] }, round, soft], pick))
})
test('Different 1C names in one MAX group stay separate', () => {
  const list = reconcileProducts([
    oval,
    round,
    { id: 'a', name: '', aliases: ['Авокадо овальный', 'Авокадо круглый', 'Авокадо'] },
  ])
  assert.deepEqual(list[2].aliases, ['Авокадо'])
  assert.deepEqual(list[1].aliases, ['Авокадо круглый'])
  const chosen = assignAlias(list, { sourceId: 'a', targetId: 'oval', alias: 'Авокадо' })
  assert.equal(reconcileProducts([...chosen, soft]).length, 3)
})

test('A generic name stays undecided even if grouped with one specific shape', () => {
  const list = reconcileProducts([
    oval,
    round,
    { id: 'legacy', name: '', aliases: ['Авокадо', 'Авокадо овальный мягкий'] },
  ])
  assert.deepEqual(list[2].aliases, ['Авокадо'])
  assert.ok(list[0].aliases.includes('Авокадо овальный мягкий'))
})

test('A descriptive size maps to a base product unless 1C distinguishes sizes', () => {
  const item = { id: 'main', name: 'Кабачок', aliases: [] }
  const alias = { id: 'max', name: '', aliases: ['Кабачок длинный'] }
  assert.deepEqual(reconcileProducts([item, alias])[0].aliases, alias.aliases)
  const variant = { id: 'variant', name: 'Кабачок короткий', aliases: [] }
  assert.equal(reconcileProducts([item, variant, alias]).length, 3)
  const choices = [variant, { id: 'green', name: 'Кабачок зеленый', aliases: [] }, alias]
  const row = productMatcher(choices)('Кабачок длинный')
  assert.equal(row.id, undefined)
  assert.equal(row.status, 'Выберите вариант 1С')
  const saved = assignAlias(choices, { sourceId: 'max', targetId: 'green', alias: alias.aliases[0] })
  assert.equal(productMatcher(saved)(alias.aliases[0]).id, 'green')
})

test('An unresolved name cannot inherit a more specific sibling through fuzzy matching', () => {
  const list = [{ ...oval, aliases: ['Авокадо овальный мягкий'] }, round, soft]
  const row = productMatcher(list)('Авокадо мягкий')
  assert.equal(row.id, undefined)
  assert.equal(row.status, 'Выберите вариант 1С')
})

test('Prefer the longest matching name or alias before dropping extra descriptors', () => {
  const base = { id: 'base', name: 'Товар', aliases: [] }
  const long = { id: 'long', name: 'Товар длинный', aliases: ['Длинный плод'] }
  const special = { id: 'special', name: 'Товар особый', aliases: ['Плод длинный гладкий'] }
  const pending = {
    id: 'pending',
    name: '',
    aliases: ['Гладкий товар длинный', 'Плод гладкий длинный', 'Мягкий длинный гладкий плод'],
  }
  const result = reconcileProducts([base, long, special, pending])
  assert.equal(result.length, 3)
  assert.deepEqual(result[1].aliases, ['Длинный плод', 'Гладкий товар длинный'])
  assert.deepEqual(result[2].aliases.slice(1), pending.aliases.slice(1))
  assert.equal(productMatcher([base, long, special])('Гладкий товар длинный').id, 'long')
  assert.equal(reconcileProducts(result), result)
})

test('Equal matches, negated sizes and different packages cannot silently select a product', () => {
  const products = ['Огурцы длинные', 'Огурцы гладкие', 'Огурцы крупные', 'Салат 2 кг'].map(
    (name, i) => ({ id: String(i), name, aliases: [] }),
  )
  const pending = {
    name: '',
    aliases: ['Огурцы длинные гладкие', 'Огурцы не крупные', 'Салат 4 кг'],
    id: 'max',
  }
  const list = [...products, pending]
  assert.equal(reconcileProducts(list), list)
  assert.equal(productMatcher(products)('Огурцы длинные гладкие').id, undefined)
})
