import styles from './app.module.css'
import { useState } from 'react'
import { command } from './store'
import { productOptions, searchCatalog } from './search'
import { displayName } from '../shared/names'
import { RuleButton } from './rules'

export function Resolve({ row, index, list, done }) {
  const [query, setQuery] = useState((row.id && row.raw) || '')
  const [id, setId] = useState('')
  const [remember, setRemember] = useState(false)
  if (index === 0 && row.status === 'такого клиента нет в базе')
    return <>Проверьте код в справочнике клиентов</>
  let options
  if (index === 0) options = searchCatalog(list, query, row.suggestions)
  else {
    options = productOptions(list, query, row.suggestions)
  }
  async function apply() {
    if (await command('resolve', { index, id, remember })) done()
  }
  return (
    <div className={styles.resolve}>
      <b>{row.source || row.raw}</b>
      <select
        aria-label={'Варианты 1С — ' + index}
        value={id}
        disabled={!options.length}
        onChange={(event) => setId(event.target.value)}
      >
        <option value="">{(options.length > 0 && 'Выберите вариант') || 'Нет совпадений'}</option>
        {options.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {displayName(entry)}
            {row.scores?.[entry.id] && ' · ' + row.scores[entry.id] + '%'}
            {entry.inStock === false && ' — нет на складе'}
          </option>
        ))}
      </select>
      <input
        type="text"
        placeholder="Поиск по справочнику"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setId('')
        }}
      />
      <label>
        <input
          type="checkbox"
          checked={remember}
          onChange={(event) => setRemember(event.target.checked)}
        />
        Запомнить псевдоним
      </label>
      <button disabled={!id} onClick={apply}>
        Применить
      </button>
      {index > 0 && <RuleButton row={row} targetId={id} />}
    </div>
  )
}
