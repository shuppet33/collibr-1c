export function clientKey(name) {
  return name.toLowerCase().replace(/\s+/g, ' ').trim()
}
export function normalize(name) {
  return clientKey(name)
    .replace(/[ёë]/g, 'е')
    .replace(/[‐‑‒–—−]/g, '-')
}
export function displayName(entry) {
  return entry.name || entry.aliases[0]
}
