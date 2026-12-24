import { normalize } from '../shared/names.js'
import { productKey } from '../shared/product-search.js'

// Don't drop a size if it distinguishes two actual 1C names.
const quality =
  /^(некрупн|немелк|закрыт|мягк|спел|гладк|больш|тверд|длинн|коротк|крупн|мелк|средн|небольш|маленьк|обычн|хорош)(ый|ий|ая|ое|ые|ой|яя|ее|ие)$/u
function description(key) {
  return key.replace(/(^| )не (крупн|мелк)/gu, '$1не$2')
}
function base(key) {
  return key
    .split(' ')
    .filter((word) => !quality.test(word))
    .join(' ')
}
function indexProducts(products) {
  const exact = new Map()
  const terms = new Map()
  const variants = new Set()
  const colors = new Set()
  const prefixes = new Map()
  const names = new Set()
  for (const product of products) {
    if (!product.name) continue
    for (const term of [product.name, ...product.aliases]) {
      const key = productKey(term)
      if (!key) continue
      if (!exact.has(key)) exact.set(key, new Set())
      exact.get(key).add(product.id)
      addTerm(terms, key, product.id)
      const allWords = lookupKey(description(key))
      const withoutColor = removeColor(allWords)
      if (withoutColor !== allWords) colors.add(base(withoutColor))
    }
    const key = productKey(product.name)
    names.add(key)
    const sorted = lookupKey(description(key))
    const parts = key.split(' ')
    while (parts.length > 1) {
      parts.pop()
      const prefix = parts.join(' ')
      prefixes.set(prefix, (prefixes.get(prefix) || 0) + 1)
    }
    if (sorted !== base(sorted)) variants.add(base(sorted))
    const short = key.replace(/^(салат|специи|орех) /u, '')
    if (short !== key) addTerm(terms, short, product.id)
  }
  for (const [prefix, count] of prefixes) {
    if (count > 1 && !names.has(prefix)) variants.add(base(lookupKey(prefix)))
  }
  return { exact, variants, terms, colors }
}

function lookupKey(key) {
  return key
    .replace(/^шампиньоны /u, 'шампиньон ')
    .replace(/^лист лайма$/u, 'листья лайма')
    .replace(/ импорт$/u, ' имп')
    .replace(/ маринованн(ый|ая)$/u, ' маринованый')
    .replace(/ мелкие$/u, ' мелкий')
    .replace(/ средние$/u, ' средний')
    .replace(/ крупные$/u, ' крупный')
    .split(' ')
    .sort()
    .join(' ')
}
// Each bucket shares the same non-optional words, including variety, colour and pack size.
function addTerm(terms, key, id) {
  const words = lookupKey(description(key))
  const core = base(words)
  if (!core) return
  if (!terms.has(core)) terms.set(core, new Map())
  const entries = terms.get(core)
  if (!entries.has(words)) entries.set(words, new Set())
  entries.get(words).add(id)
}

function containsAll(words, required) {
  let next = 0
  for (const word of words) {
    if (word === required[next]) next++
  }
  return next === required.length
}

function removeColor(key) {
  return key
    .split(' ')
    .filter((word) => !/^(красн|бел|зелен|желт|черн)(ый|ая|ое|ые)$/u.test(word))
    .join(' ')
}

function bestTerms(sorted, { terms, variants }) {
  const core = base(sorted)
  const entries = terms.get(core)
  if (entries?.has(sorted)) return entries.get(sorted)
  const words = sorted.split(' ')
  let longest = 0
  const winners = new Set()
  for (const [term, ids] of entries || []) {
    const required = term.split(' ')
    if (required.length < longest || !containsAll(words, required)) continue
    if (required.length > longest) winners.clear()
    longest = required.length
    for (const id of ids) winners.add(id)
  }
  if (longest > core.split(' ').length) return winners
  if (!core || variants.has(core)) return new Set()
  if (winners.size) return winners
}

export function createNameLookup(products) {
  const index = indexProducts(products)
  return function lookup(alias) {
    const key = productKey(alias)
    if (index.exact.has(key)) return index.exact.get(key)
    const sorted = lookupKey(description(key))
    const result = bestTerms(sorted, index)
    if (result) return result
    if (/\d/.test(sorted)) return new Set()
    const specific = removeColor(sorted)
    if (specific === sorted || !specific.includes(' ') || index.colors.has(base(specific))) return
    // A colour alone cannot decide a generic group. Require the full remaining name.
    return index.terms.get(base(specific))?.get(specific)
  }
}

function includeAliases(entry, aliases) {
  const seen = new Set(entry.aliases.map(normalize))
  const next = [...entry.aliases]
  for (const alias of aliases) {
    if (!seen.has(normalize(alias))) next.push(alias)
    seen.add(normalize(alias))
  }
  return { ...entry, aliases: next }
}

export function reconcileProducts(products) {
  let changed = false
  const lookup = createNameLookup(products)
  const result = new Map(products.map((item) => [item.id, item]))
  const references = new Set(products.map((item) => item.replacementId))
  for (const source of products) {
    if (source.name || source.replacementId || source.inStock === false || references.has(source.id))
      continue
    const matches = source.aliases.map(lookup)
    const targets = new Set(matches.flatMap((ids) => [...(ids || [])]))
    if (!targets.size) continue
    const remaining = []
    for (const [n, alias] of source.aliases.entries()) {
      // Existing MAX groups already contain alternative spellings for one product.
      const owners = matches[n] || targets
      if (owners.size !== 1) {
        remaining.push(alias)
        continue
      }
      const [id] = owners
      result.set(id, includeAliases(result.get(id), [alias]))
      changed = true
    }
    if (!remaining.length) result.delete(source.id)
    else if (remaining.length !== source.aliases.length)
      result.set(source.id, { ...source, aliases: remaining })
  }
  if (!changed) return products
  return [...result.values()]
}

export function assignAlias(products, { sourceId, targetId, alias }) {
  const source = products.find((item) => item.id === sourceId)
  const target = products.find((item) => item.id === targetId)
  if (!source || source.name || !source.aliases.includes(alias) || !target?.name)
    throw new Error('Проверьте название из MAX и выберите товар из списка 1С.')
  const owners = indexProducts(products).exact.get(productKey(alias))
  if (owners && [...owners].some((id) => id !== targetId))
    throw new Error('Это название уже связано с другим товаром 1С. Проверьте его карточку.')
  return removeUnmatched(products, { sourceId, alias }).map((item) => {
    if (item !== target) return item
    return includeAliases(target, [alias])
  })
}

export function removeUnmatched(products, { sourceId, alias }) {
  const source = products.find((item) => item.id === sourceId)
  if (!source || source.name || !source.aliases.includes(alias))
    throw new Error('Название уже удалено или сопоставлено.')
  const remaining = source.aliases.filter((term) => term !== alias)
  const linked = products.some((item) => item.replacementId === sourceId)
  if (!remaining.length && (linked || source.replacementId || source.inStock === false))
    throw new Error('Проверьте склад и замены для этой записи перед объединением.')
  return products.flatMap((item) => {
    if (item !== source) return [item]
    if (!remaining.length) return []
    return [{ ...source, aliases: remaining }]
  })
}
