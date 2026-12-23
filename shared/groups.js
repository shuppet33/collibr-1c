import { coverage, tokenScore, productKey } from './product-search.js'

export function localDay(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')
}

const adjective =
  /^(?:мелк|крупн|длинн|маленьк|небольш|коротк|больш|красн|черн|бел|желт|зелен|средн|свеж|спел|сладк|молод)(?:ая|яя|ие|ые|ой|ый|ий|ое|ее)$/u
function tokens(text) {
  const parts = productKey(text).split(' ')
  if (parts.length > 1 && adjective.test(parts[0])) parts.push(parts.shift())
  return parts
}
function groupWords(words) {
  if (words.length > 1 && /^(?:орех|орехи|специи|грибы|ягоды|фрукты|овощи)$/u.test(words[0]))
    return words.slice(1)
  return words
}

function strength(word, base, known) {
  if (word === base) return 1
  if (!word || !base || word.length < 3) return 0
  if (word.replace(/[аыяиу]$/u, '') === base.replace(/[аыяиу]$/u, '')) return 0.96
  if (known.has(word)) return 0
  if (word.length === 3 && base.length > 4) return 0
  return tokenScore(word, base)
}

const indexes = new WeakMap()
function productIndex(products) {
  if (indexes.has(products)) return indexes.get(products)
  const known = new Set()
  const aliases = new Map()
  for (const item of products) {
    const main = groupWords(tokens(item.name || item.aliases[0]))
    if (item.name) {
      known.add(main[0])
      known.add(tokens(item.name)[0])
    }
    for (const alias of item.aliases) {
      const key = productKey(alias)
      if (!aliases.has(key)) aliases.set(key, [])
      aliases.get(key).push(main)
    }
  }
  const index = { known, aliases }
  indexes.set(products, index)
  return index
}

export function suggestGroup(raw, products, targetName) {
  const { known, aliases } = productIndex(products)
  const words = groupWords(tokens(raw))
  let root = words[0]
  const primary = aliases.get(productKey(raw))
  if (primary?.length === 1 && primary[0][0]) root = primary[0][0]
  if (
    !known.has(root) &&
    words.length > 1 &&
    known.has(words[1]) &&
    /^(?:зел|красн|черн|бел|желт|мелк|крупн)$/u.test(root)
  )
    root = words[1]
  if (!known.has(root)) {
    if (targetName) {
      const selected = groupWords(tokens(targetName))[0]
      if (strength(root, selected, known)) root = selected
    }
  }
  if (!known.has(root)) {
    const candidates = [...known]
      .map((base) => ({ base, score: strength(root, base, known) }))
      .sort((a, b) => b.score - a.score)
    if (candidates[0]?.score && candidates[0].score !== candidates[1]?.score) root = candidates[0].base
  }
  if (root === 'микрозелень' && words[1]) root += ' ' + words[1]
  return root.charAt(0).toUpperCase() + root.slice(1)
}

export function groupScore(raw, group, products) {
  const { known, aliases } = productIndex(products)
  const base = tokens(group)
  if (!base[0]) return 0
  const primary = tokens(raw)
  const variants = new Set([primary, groupWords(primary), ...(aliases.get(productKey(raw)) || [])])
  if (primary.length > 1 && /^(?:зел|красн|черн|бел|желт|мелк|крупн)$/u.test(primary[0]))
    variants.add([...primary.slice(1), primary[0]])
  let best = 0
  for (const words of variants) {
    if (words.length < base.length) continue
    const match = coverage(words.slice(0, base.length), base, (word, part) =>
      strength(word, part, known),
    )
    if (match.all) best = Math.max(best, match.value)
  }
  return best
}
