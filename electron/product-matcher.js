import { createNameLookup } from './product-aliases.js'
import { createSearch, productKey, tokenScore } from '../shared/product-search.js'

const cache = new WeakMap()
function indexTerms(products) {
  const index = new Map()
  for (const entry of products) {
    for (const term of [entry.name, ...entry.aliases].filter(Boolean)) {
      const key = productKey(term)
      if (!key) continue
      if (!index.has(key)) index.set(key, new Set())
      index.get(key).add(entry)
    }
  }
  return index
}

function packagesFor(products) {
  const families = new Set()
  for (const entry of products) {
    const key = productKey(entry.name)
    const start = key.search(/\s\d+(?:\.\d+)?\s(?:кг|г|гр|шт|л|мл)(?:\s|$)/u)
    if (start > 0) families.add(key.slice(0, start))
  }
  return families
}

function groupVariants(products) {
  const groups = new Map()
  for (const item of products) {
    const words = productKey(item.name).split(' ')
    while (words.length > 1) {
      words.pop()
      const prefix = words.join(' ')
      if (!groups.has(prefix)) groups.set(prefix, new Map())
      groups.get(prefix).set(productKey(item.name), item.id)
    }
  }
  return groups
}

export function productMatcher(products) {
  if (cache.has(products)) return cache.get(products)
  const exact = indexTerms(products)
  const named = products.filter((item) => item.name)
  const families = packagesFor(named)
  const groups = groupVariants(named)
  const lookup = createNameLookup(named)
  const search = createSearch(named)
  const pending = createSearch(products.filter((item) => !item.name))
  function match(raw, source = raw) {
    const key = productKey(raw)
    const hits = [...(exact.get(key) || [])]
    const ready = hits.filter((item) => item.name)
    const row = { raw, source, suggestions: [] }
    const direct = ready[0]
    if (ready.length > 1) {
      const literal = ready.filter(
        (entry) => entry.name.trim().toLowerCase() === raw.trim().toLowerCase(),
      )
      if (literal.length === 1 && ready.every((item) => productKey(item.name) === key))
        return { ...row, id: literal[0].id, percent: 100, status: 'Точно' }
    }
    if (ready.length === 1) {
      const name = productKey(direct.name)
      const checkPack =
        (families.has(name) && (key !== name || /\d/.test(source))) ||
        (key !== name && /\d/.test(name) && /\d/.test(source))
      if (!checkPack) return { ...row, id: direct.id, percent: 100, status: 'Точно' }
    }
    const variants = groups.get(key)
    if (!hits.length && variants?.size > 1 && !families.has(key)) {
      return {
        ...row,
        emptyGroup: true,
        status: 'Группа без правила',
        suggestions: [...variants.values()],
      }
    }
    let preferredId
    if (!hits.length && !families.has(key)) {
      const matches = lookup(raw)
      if (matches?.size > 1) return { ...row, status: 'Выберите вариант 1С', suggestions: [...matches] }
      if (matches?.size === 1) {
        const [id] = matches
        const target = named.find((item) => item.id === id)
        if (!families.has(productKey(target.name)) && !/\d/.test(target.name)) preferredId = id
      }
    }
    // MAX synonyms can expand the search, but cannot displace a specific 1C match.
    let ranked = search(raw, source)
    for (const item of hits) {
      const term = item.name || item.aliases[0]
      if (productKey(term) !== key) ranked.push(...search(term, source))
    }
    const first = key.split(' ')[0]
    const micro = tokenScore(first, 'микрозелень') > 0
    ranked = ranked.filter((hit) => {
      const isMicro = productKey(hit.entry.name).startsWith('микрозелень ')
      if (micro) return isMicro
      if (
        isMicro &&
        /^(горох|укроп|кинза|базилик|петрушка|руккола|редис|мята|лук|щавель|шпинат|морковь|брокколи|дайкон|горчица|мангольд|фенхель|кейл|кервель)$/u.test(
          first,
        )
      )
        return false
      return true
    })
    ranked.sort((a, b) => b.score - a.score)
    const full = new Set(ranked.filter((hit) => hit.all).map((hit) => hit.entry.id))
    if (!ranked.length && !ready.length && hits.length === 1)
      return { ...row, id: hits[0].id, status: 'Укажите наименование в 1С' }
    const suggestions = new Set()
    const scores = new Map()
    const preferred = preferredId && ranked.find((hit) => hit.entry.id === preferredId)
    if (preferredId && !preferred)
      return { ...row, id: preferredId, status: 'Автоподбор', suggestions: [preferredId] }
    if (preferred) {
      suggestions.add(preferredId)
      scores.set(preferredId, preferred.percent)
    }
    for (const hit of ranked) {
      if ((full.size && !hit.all) || suggestions.has(hit.entry.id)) continue
      suggestions.add(hit.entry.id)
      scores.set(hit.entry.id, hit.percent)
    }
    for (const item of ready) suggestions.add(item.id)
    if (!named.length) {
      for (const item of hits) suggestions.add(item.id)
      for (const hit of pending(raw, source)) suggestions.add(hit.entry.id)
    }
    row.suggestions = [...suggestions].slice(0, Math.max(12, full.size, ready.length))
    row.scores = Object.fromEntries(row.suggestions.map((id) => [id, scores.get(id)]))
    const best = preferred || ranked.find((hit) => suggestions.has(hit.entry.id) && hit.value > 0)
    if (ready.length > 1 || (!named.length && hits.length > 1)) row.status = 'Конфликт'
    else if (
      !ready.length &&
      hits.length &&
      row.suggestions.length &&
      !hits.some((item) => item.inStock === false)
    )
      row.status = 'Выберите вариант 1С'
    else if (best && !hits.some((item) => !item.name && item.inStock === false)) {
      return { ...row, id: best.entry.id, status: 'Автоподбор', percent: best.percent }
    } else if (full.size > 1 || ready.length) row.status = 'Выберите вариант 1С'
    else if (hits.length || full.size) row.status = 'Проверьте название 1С'
    else row.status = 'такого товара нет в базе'
    return row
  }
  cache.set(products, match)
  return match
}
