import { useAtomValue } from 'jotai'
import { useState } from 'react'
import { command, stateAtom } from './store'
import { searchCatalog, conflicts } from './search'
import {Stock} from './replacement'

export function Catalog({ kind }) {
  const { data, busy } = useAtomValue(stateAtom)
  const list = data[kind]
  const products=kind==='products'
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const duplicates = conflicts(list)
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const aliases = fields
      .get('aliases')
      .split(';')
      .map((term) => term.trim())
      .filter(Boolean)
    const id = editing?.id || crypto.randomUUID()
    const name = fields.get('name').trim()
    const updated = list.filter((entry) => entry.id !== id)
    const item={ id, name, aliases }
    if(products){
      item.inStock=fields.get('stock')==='true'
      const replacementId=fields.get('replacement')
      if(replacementId) item.replacementId=replacementId
    }
    updated.push(item)
    if (await command('catalog', { key: kind, list: updated })) {
      form.reset()
      setEditing(null)
    }
  }
  function remove(entry) {
    if (!window.confirm('Удалить «' + entry.name + '»?')) return
    setEditing(null)
    command('catalog', { key: kind, list: list.filter((item) => item.id !== entry.id) })
  }
  return (
    <fieldset disabled={busy}>
      {products && <p>Перед запуском проверьте склад. Изменения в таблице сохраняются сразу для всех заявок. Замена действует только когда товара нет.</p>}
      <form key={editing?.id || 'new'} onSubmit={submit}>
        <input
          required
          name="name"
          defaultValue={editing?.name}
          placeholder="Точное наименование в 1С"
        />
        <input
          name="aliases"
          defaultValue={editing?.aliases.join('; ')}
          placeholder="Псевдонимы через ;"
        />
        {products && <>
          <select name="stock" aria-label="Наличие товара" defaultValue={String(editing?.inStock!==false)}>
            <option value="true">В наличии</option>
            <option value="false">Нет на складе</option>
          </select>
          <label>Если нет на складе <select name="replacement" defaultValue={editing?.replacementId || ''}>
            <option value="">Оставить пустую строку</option>
            {list.filter(item=>item.id!==editing?.id).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
        </>}
        <button>{(editing && 'Сохранить') || 'Добавить'}</button>
        {editing && (
          <button type="button" onClick={() => setEditing(null)}>
            Отмена
          </button>
        )}
      </form>
      <p>
        <input placeholder="Поиск" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button onClick={() => command('transfer', { key: kind, action: 'import' })}>
          Добавить из JSON
        </button>
        <button onClick={() => command('transfer', { key: kind, action: 'export' })}>
          Экспорт JSON
        </button>
      </p>
      {duplicates.length > 0 && <p role="alert">Конфликт имён — {duplicates.join(', ')}</p>}
      <table>
        <thead>
          <tr>
            <th>Наименование</th>
            <th>Псевдонимы</th>
            {products && <><th>Склад</th><th>Если нет на складе</th></>}
            <th>Действия</th>
          </tr>
        </thead>
        <tbody>
          {searchCatalog(list, query).map((entry) => (
            <tr key={entry.id}>
              <td>{entry.name}</td>
              <td>{entry.aliases.join(', ')}</td>
              {products && <><td><fieldset disabled={editing?.id===entry.id}><Stock product={entry}/></fieldset></td>
              <td>{list.find(item=>item.id===entry.replacementId)?.name || 'Пустая строка'}</td></>}
              <td>
                <button onClick={() => setEditing(entry)}>Изменить</button>
                <button onClick={() => remove(entry)}>Удалить</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </fieldset>
  )
}
