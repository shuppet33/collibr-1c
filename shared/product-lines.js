import { displayName } from './names.js'

export const emptyRow = Symbol('Намеренно пустая строка')
function fill(product, status) {
  if (!product.name) return { status: 'Укажите наименование в 1С', missingId: product.id }
  return { status, name: product.name }
}

export function productLines(rows, products) {
  const byId = new Map(products.map((item) => [item.id, item]))
  const requested = new Set(rows.map((row) => row.id))
  return rows.map((row) => {
    if (row.emptyGroup && !row.id) return { status: row.status, empty: true }
    const product = byId.get(row.id)
    if (!product) return { status: row.status }
    if (product.inStock !== false) return fill(product, row.status)
    if (row.choice === 'empty') return { status: 'Пропуск вручную', empty: true }
    let replacementId = product.replacementId
    if (row.choice === 'replace') replacementId = row.replacementId
    if (!replacementId) return { status: 'Нет на складе', empty: true }
    const replacement = byId.get(replacementId)
    if (!replacement || replacement.inStock === false || replacement.id === product.id) {
      return { status: 'Замена недоступна', empty: true }
    }
    if (requested.has(replacementId)) {
      return { status: displayName(replacement) + ' уже есть в заявке', empty: true }
    }
    return fill(replacement, 'Замена')
  })
}

export function validateReplacements(products) {
  const byId = new Map(products.map((product) => [product.id, product]))
  for (const product of products) {
    if (!product.replacementId) continue
    const target = byId.get(product.replacementId)
    if (!target || target.id === product.id)
      throw new Error(
        'Проверьте замену для «' + product.name + '». Укажите другой товар либо отключите замену.',
      )
  }
}
