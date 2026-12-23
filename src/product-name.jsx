import { useAtomValue } from 'jotai'
import { stateAtom, command } from './store'
import { displayName } from '../shared/names'

export function ProductName({ id }) {
  const { data } = useAtomValue(stateAtom)
  const product = data.products.find((item) => item.id === id)
  if (!product) return null
  if (product.name) return product.name
  const title = displayName(product)
  function save(event) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name').trim()
    if (name) command('setProductName', { id, name })
  }
  return (
    <form onSubmit={save}>
      <label>
        {title} <input required maxLength={300} name="name" placeholder="Точное название в 1С" />
      </label>
      <button>Сохранить</button>
    </form>
  )
}
