import { normalize } from '../shared/names.js'
import { createSearch } from '../shared/product-search.js'

const indexes = new WeakMap()
export function searchProducts(list, query) {
  if (!query.trim()) return list
  if (!indexes.has(list)) indexes.set(list, createSearch(list))
  const ranked = indexes.get(list)(query)
  const results = ranked.map((hit) => hit.entry)
  return [...new Set([...results, ...searchCatalog(list, query)])]
}

export function productOptions(list, query, suggestions) {
  if (query.trim()) {
    const results = searchProducts(list, query)
    if (list.some((item) => item.name)) return results.filter((item) => item.name).slice(0, 60)
    return results.slice(0, 60)
  }
  const lookup = new Map(list.map((item) => [item.id, item]))
  return suggestions.map((id) => lookup.get(id)).filter(Boolean)
}

export function searchCatalog(list, query, suggestions = []) {
  const needle = normalize(query)
  const matches = list.filter((entry) =>
    [entry.name, ...entry.aliases].some((term) => normalize(term).includes(needle)),
  )
  function rank(entry) {
    const index = suggestions.indexOf(entry.id)
    if (index < 0) return suggestions.length
    return index
  }
  return matches.sort((a, b) => rank(a) - rank(b))
}
export function conflicts(list, toKey) {
  const seen = new Map()
  const duplicates = new Set()
  for (const entry of list) {
    for (const term of [entry.name, ...entry.aliases]) {
      if (!term) continue
      const key = toKey(term)
      if (seen.has(key) && seen.get(key) !== entry.id) duplicates.add(key)
      seen.set(key, entry.id)
    }
  }
  return [...duplicates]
}

export function filterProductNames(list, query) {
  const parts = normalize(query)
    .split(/[^\p{L}\d]+/u)
    .filter(Boolean)
  if (!parts.length) return list
  return list.filter((item) => {
    const name = normalize(item.name)
    return parts.every((part) => name.includes(part))
  })
}
