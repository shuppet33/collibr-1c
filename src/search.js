import { normalize } from '../shared/names.js'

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
