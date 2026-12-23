import { randomUUID } from 'node:crypto'
import { groupScore, localDay } from '../shared/groups.js'
import { productKey } from '../shared/product-search.js'

export function activeRules(rules, day = localDay()) {
  return rules.filter((rule) => !rule.day || rule.day === day)
}

export function putRule(data, { id, group, targetId, duration }, today = localDay()) {
  const key = productKey(group)
  if (!/\p{L}{2}/u.test(key)) throw new Error('Укажите название группы')
  const target = data.products.find((item) => item.id === targetId)
  if (!target?.name) throw new Error('Выберите наименование 1С')
  if (target.inStock === false) throw new Error('Выбранного товара нет на складе')
  const day = (duration === 'today' && today) || ''
  const rules = activeRules(data.rules, today)
  if (id && !rules.some((rule) => rule.id === id)) throw new Error('Правило больше не действует')
  const existing = rules.find((rule) => productKey(rule.group) === key && rule.day === day)
  if (existing && id && existing.id !== id)
    throw new Error('У группы уже есть правило с таким сроком. Измените его отдельно.')
  const ruleId = id || existing?.id || randomUUID()
  return [...rules.filter((rule) => rule.id !== ruleId), { id: ruleId, group, targetId, day }]
}

export function applyRules(data, day = localDay()) {
  const rules = activeRules(data.rules || [], day)
  if (!rules.length) return () => null
  const products = new Map(data.products.map((item) => [item.id, item]))
  return function choose(raw, source) {
    let score = 0
    let percent = 0
    let winners = []
    for (const rule of rules) {
      const value = groupScore(raw, rule.group, data.products)
      const rank = productKey(rule.group).split(' ').length + value
      if (!value || rank < score) continue
      if (rank > score) winners = []
      winners.push(rule)
      score = rank
      percent = Math.round(value * 100)
    }
    if (!winners.length) return null
    const daily = new Set(winners.filter((rule) => rule.day).map((rule) => productKey(rule.group)))
    winners = winners.filter((rule) => rule.day || !daily.has(productKey(rule.group)))
    const ids = [...new Set(winners.map((rule) => rule.targetId))]
    const rule = winners[0]
    const row = { raw, source, ruleId: rule.id, group: rule.group, day: rule.day, suggestions: ids }
    if (ids.length > 1) return { ...row, status: 'Конфликт правил' }
    if (!products.get(rule.targetId)?.name) return { ...row, status: 'Проверьте товар в правиле' }
    const period = (rule.day && 'Сегодня') || 'Постоянно'
    return { ...row, id: rule.targetId, percent, status: period + ' · ' + rule.group }
  }
}
