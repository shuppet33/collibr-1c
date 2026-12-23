import { command } from './store'
import { displayName } from '../shared/names'

export function CatalogForm({ kind, list, editing, setEditing }) {
  const products = kind === 'products'
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const aliases = fields
      .get('aliases')
      .split(';')
      .map((term) => term.trim())
      .filter(Boolean)
    const id = editing.id
    const name = fields.get('name').trim()
    const index = list.findIndex((entry) => entry.id === id)
    if (index < 0) return
    const item = { id, name, aliases }
    if (products) {
      item.inStock = fields.get('stock') === 'true'
      const replacementId = fields.get('replacement')
      if (replacementId) item.replacementId = replacementId
    }
    const updated = [...list]
    updated[index] = item
    if (await command('catalog', { key: kind, list: updated })) {
      form.reset()
      setEditing(null)
    }
  }

  return (
    <form key={editing.id} onSubmit={submit}>
      <input
        required={!products}
        name="name"
        defaultValue={editing.name}
        placeholder={(products && 'Точное наименование в 1С') || 'Код для поиска в 1С'}
      />
      <input name="aliases" defaultValue={editing.aliases.join('; ')} placeholder="Псевдонимы через ;" />
      {products && (
        <>
          <select
            name="stock"
            aria-label="Наличие товара"
            defaultValue={String(editing.inStock !== false)}
          >
            <option value="true">В наличии</option>
            <option value="false">Нет на складе</option>
          </select>
          <label>
            Если нет на складе{' '}
            <select name="replacement" defaultValue={editing.replacementId || ''}>
              <option value="">Оставить пустую строку</option>
              {list
                .filter((item) => item.id !== editing.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {displayName(item)}
                  </option>
                ))}
            </select>
          </label>
        </>
      )}
      <button>Сохранить</button>
      <button type="button" onClick={() => setEditing(null)}>
        Отмена
      </button>
    </form>
  )
}
