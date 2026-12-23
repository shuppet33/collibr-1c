import { useState } from 'react'
import { command } from './store'
import { searchCatalog } from './search'
import { displayName } from '../shared/names'

export function Resolve({ row, index, list }) {
  const [query, setQuery] = useState('')
  const [id, setId] = useState('')
  const [remember, setRemember] = useState(false)
  const options = searchCatalog(list, query, row.suggestions)
  if (index === 0 && row.status === 'такого клиента нет в базе')
    return <>Проверьте код в справочнике клиентов</>
  return (
    <>
      <input
        placeholder="Поиск по справочнику"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setId('')
        }}
      />
      <select value={id} onChange={(event) => setId(event.target.value)}>
        <option value="">Выберите существующую запись</option>
        {options.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {displayName(entry)} {row.suggestions.includes(entry.id) && ' (вариант)'}
          </option>
        ))}
      </select>
      <label>
        <input
          type="checkbox"
          checked={remember}
          onChange={(event) => setRemember(event.target.checked)}
        />
        Запомнить псевдоним
      </label>
      <button disabled={!id} onClick={() => command('resolve', { index, id, remember })}>
        Применить
      </button>
    </>
  )
}
