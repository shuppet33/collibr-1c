import styles from './app.module.css'
import { command } from './store'
import { suggestGroup, groupScore } from '../shared/groups'

export function ProductChoice({ row, line, index, products, entry }) {
  if (row.ruleId || entry.inStock === false) return line.name
  const group = suggestGroup(row.raw, products, entry.name)
  const byId = new Map(products.map((item) => [item.id, item]))
  const options = new Set([
    entry,
    ...row.suggestions.map((id) => byId.get(id)).filter((item) => item?.name),
  ])
  for (const item of products) {
    if (!item.name) continue
    if (groupScore(item.name, group, products)) options.add(item)
  }
  return (
    <select
      className={styles.productChoice}
      aria-label={'Товар 1С — ' + index}
      value={entry.id}
      onChange={(event) => command('resolve', { index, id: event.target.value, remember: false })}
    >
      {[...options].map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
          {row.scores?.[item.id] && ' · ' + row.scores[item.id] + '%'}
          {item.inStock === false && ' — нет на складе'}
        </option>
      ))}
    </select>
  )
}
