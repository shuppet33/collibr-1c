import { normalize } from './names.js'

function words(text) {
  return (
    normalize(text)
      .match(/\d+(?:[.,]\d+)?|\p{L}+/gu)
      ?.map((word) => word.replace(',', '.')) || []
  )
}
// A bare unit may finish a name in 1C. A numeric package size is always significant.
export function productKey(text) {
  const tokens = words(text)
  if (
    tokens.length > 1 &&
    !tokens.some((token) => /^\d/.test(token)) &&
    /^(кг|шт|лоток|уп|гр)$/.test(tokens.at(-1))
  )
    tokens.pop()
  return tokens.join(' ')
}
function grams(tokens) {
  const counts = new Map()
  for (const token of tokens) {
    const word = '^' + token + '$'
    for (const size of [2, 3]) {
      for (let i = 0; i <= word.length - size; i++) {
        const part = word.slice(i, i + size)
        counts.set(part, (counts.get(part) || 0) + 1)
      }
    }
  }
  return counts
}
export function distance(a, b) {
  // Restricted Damerau-Levenshtein: one transposition of adjacent letters costs one edit.
  let before
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1]
    for (let j = 0; j < b.length; j++) {
      let cost = 1
      if (a[i] === b[j]) cost = 0
      next.push(Math.min(prev[j] + cost, prev[j + 1] + 1, next[j] + 1))
      if (i && j && a[i] === b[j - 1] && a[i - 1] === b[j])
        next[j + 1] = Math.min(next[j + 1], before[j - 1] + 1)
    }
    before = prev
    prev = next
  }
  return prev[b.length]
}
export function tokenScore(a, b) {
  if (a === b) return 1
  if (/^\d/.test(a) || /^\d/.test(b)) return 0
  if (b.startsWith(a) && a.length >= 2) return 0.91
  if ((/^солен/u.test(a) && /^зелен/u.test(b)) || (/^зелен/u.test(a) && /^солен/u.test(b))) return 0
  if (a.length >= 4 && b.length >= 4) {
    const simplify = (value) => value.replace(/(\p{L})\1+/gu, '$1').replace(/[ыи]$/u, '')
    if (simplify(a) === simplify(b)) return 0.94
  }
  const length = Math.max(a.length, b.length)
  if (length > 50 || Math.min(a.length, b.length) < 3) return 0
  let prefix = 0
  if (a.length >= 4 && a.length < b.length && distance(a, b.slice(0, a.length)) === 1)
    prefix = (1 - 1 / a.length) * Math.pow(0.96, b.length - a.length)
  if (Math.abs(a.length - b.length) > 2) return prefix
  const edits = distance(a, b)
  if (edits > 2 || edits / length > 0.35) return prefix
  return Math.max(prefix, 1 - edits / length)
}
export function coverage(query, tokens, scoreWord = tokenScore) {
  const remaining = [...tokens]
  let total = 0
  let all = true
  for (const word of query) {
    let best = 0
    let index = -1
    for (const [i, token] of remaining.entries()) {
      const score = scoreWord(word, token)
      if (score > best) {
        best = score
        index = i
      }
    }
    if (index < 0) all = false
    else remaining.splice(index, 1)
    total += best
  }
  return { all, value: total / query.length }
}
function vector(counts, postings, count) {
  let norm = 0
  const values = new Map()
  for (const [part, tf] of counts) {
    const df = postings.get(part)?.length || 0
    const weight = tf * (1 + Math.log((count + 1) / (df + 1)))
    values.set(part, weight)
    norm += weight * weight
  }
  return { values, norm: Math.sqrt(norm) }
}
// A shared size or colour alone is not evidence that the goods are related.
function mainWord(query) {
  if (query.length < 2) return
  const attribute =
    /^(?:з[её]л|красн|желт|бел|черн|фиолет|розов|круп|мелк|мел$|средн|маленьк|больш|длин|мини$|микрозелень$)/u
  return query.find((word) => word.length >= 3 && !attribute.test(word) && !/^\d/.test(word))
}

// Character TF-IDF narrows the candidates. Words then distinguish varieties and abbreviations.
export function createSearch(entries) {
  const postings = new Map()
  const terms = []
  for (const entry of entries) {
    for (const text of new Set([entry.name, ...entry.aliases].filter(Boolean))) {
      const tokens = words(productKey(text))
      const term = { entry, tokens, counts: grams(tokens) }
      terms.push(term)
      for (const part of term.counts.keys()) {
        if (!postings.has(part)) postings.set(part, [])
        postings.get(part).push(term)
      }
    }
  }
  for (const term of terms) term.vector = vector(term.counts, postings, terms.length)
  return function search(text, source = '') {
    const query = words(text)
    if (!query.length) return []
    const head = mainWord(query)
    const numbers = words(source).filter((word) => /^\d/.test(word))
    const input = vector(grams(query), postings, terms.length)
    const dots = new Map()
    for (const [part, weight] of input.values) {
      for (const term of postings.get(part) || []) {
        dots.set(term, (dots.get(term) || 0) + weight * term.vector.values.get(part))
      }
    }
    const hits = new Map()
    const scores = new Map()
    function scoreWord(word, token) {
      const key = word + ' ' + token
      if (!scores.has(key)) scores.set(key, tokenScore(word, token))
      return scores.get(key)
    }
    for (const [term, dot] of dots) {
      const { entry, tokens } = term
      const cosine = dot / (input.norm * term.vector.norm)
      const match = coverage(query, tokens, scoreWord)
      if (!match.all && head && !tokens.some((token) => scoreWord(head, token) > 0)) continue
      if (!match.all && (cosine < 0.16 || (match.value === 0 && cosine < 0.4))) continue
      const extra = Math.max(0, tokens.length - query.length)
      let score = 0.7 * match.value + 0.3 * cosine - Math.min(0.15, extra * 0.035)
      // Short noisy names may have support from both a category and a product word.
      if (
        query.length === 1 &&
        extra &&
        tokens.filter((token) => scoreWord(query[0], token) > 0).length > 1
      )
        score += 0.08
      if (match.all && numbers.some((n) => tokens.includes(n))) score += 0.22
      const percent = Math.min(99, Math.max(1, Math.round(score * 100)))
      const old = hits.get(entry.id)
      if (!old || score > old.score)
        hits.set(entry.id, { entry, score, all: match.all, value: match.value, percent })
    }
    return [...hits.values()].sort((a, b) => b.score - a.score)
  }
}
