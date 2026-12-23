export function searchCatalog(list, query, suggestions = []) {
  const needle = query.trim().toLowerCase()
  const matches = list.filter((entry) =>
    [entry.name, ...entry.aliases].some((term) => term.toLowerCase().includes(needle)),
  )
  function rank(entry) {
    const index = suggestions.indexOf(entry.id)
    if (index < 0) return suggestions.length
    return index
  }
  return matches.sort((a, b) => rank(a) - rank(b))
}
export function conflicts(list) {
  const seen = new Map()
  const duplicates = new Set()
  for (const entry of list) {
    for (const term of [entry.name, ...entry.aliases]) {
      const key = term
        .trim()
        .toLowerCase()
        .replaceAll('ё', 'е')
        .replace(/[‐‑‒–—−]/g, '-')
        .replace(/\s+/g, ' ')
      if (seen.has(key) && seen.get(key) !== entry.id) duplicates.add(key)
      seen.set(key, entry.id)
    }
  }
  return [...duplicates]
}
