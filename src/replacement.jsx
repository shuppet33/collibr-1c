import { command } from './store'
import { displayName } from '../shared/names'

export function Stock({ product }) {
  return (
    <select
      aria-label={'Наличие — ' + displayName(product)}
      value={String(product.inStock !== false)}
      onChange={(event) => command('stock', { id: product.id, inStock: event.target.value === 'true' })}
    >
      <option value="true">В наличии</option>
      <option value="false">Нет на складе</option>
    </select>
  )
}

export function Replacement({ row, index, list }) {
  const value = (row.replacementId && 'product:' + row.replacementId) || row.choice || 'catalog'
  function change(event) {
    const value = event.target.value
    if (value.startsWith('product:')) {
      command('replacement', { index, choice: 'replace', id: value.slice('product:'.length) })
      return
    }
    command('replacement', { index, choice: value })
  }
  return (
    <select aria-label={'Замена для строки ' + index} value={value} onChange={change}>
      <option value="catalog">По справочнику</option>
      <option value="empty">Оставить пустой</option>
      {list
        .filter(
          (item) => item.id !== row.id && (item.inStock !== false || item.id === row.replacementId),
        )
        .map((item) => (
          <option key={item.id} disabled={item.inStock === false} value={'product:' + item.id}>
            {displayName(item)}
          </option>
        ))}
    </select>
  )
}
