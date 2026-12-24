import { defaultScenario, mouseTypes, allowedKeys } from '../../shared/scenario.js'
import { emptyRow } from '../../shared/product-lines.js'

function requirePlan(condition) {
  if (!condition) throw new Error('Проверьте сценарий, порядок обязательных шагов и подтверждения')
}

function validateExtra(step) {
  requirePlan(!step.gate && !step.steps && !step.between)

  if (step.type === 'wait')
    return requirePlan(Number.isInteger(step.value) && step.value >= 0 && step.value <= 60000)

  if (['pause', 'verify', 'waitForWindow', 'typeText'].includes(step.type))
    return requirePlan(typeof step.value === 'string' && step.value.trim())

  if (step.type === 'hotkey') return requirePlan(allowedKeys.includes(step.value))

  if (step.type === 'clearField') return

  requirePlan(mouseTypes.includes(step.type) && /^custom-[\w-]+$/.test(step.point))
}

function validateSequence(steps, template) {
  let index = 0

  const copyIndex = defaultScenario.findIndex((step) => step.gate === 'copy')
  const reviewIndex = defaultScenario.findIndex((step) => step.gate === 'save')

  for (const step of steps) {
    const reference = template[index]

    requirePlan(reference)

    if (
      reference.type !== step.type ||
      reference.point !== step.point ||
      reference.gate !== step.gate ||
      reference.between !== step.between ||
      reference.value !== step.value
    ) {
      validateExtra(step)

      const clearing = ['Ctrl+A', 'Delete'].includes(reference.value)

      if (template === defaultScenario && (index <= copyIndex || index >= reviewIndex || clearing)) {
        requirePlan(['wait', 'waitForWindow', 'pause', 'verify'].includes(step.type))
      }

      if (template !== defaultScenario)
        requirePlan(['wait', 'waitForWindow', 'pause', 'verify'].includes(step.type))

      continue
    }

    if (reference.type === 'repeat') {
      requirePlan(Array.isArray(step.steps))
      validateSequence(step.steps, reference.steps)
    } else {
      requirePlan(!step.steps)
    }

    index++
  }

  requirePlan(index === template.length)
}

export function validateScenario(steps) {
  validateSequence(steps, defaultScenario)
  return steps
}

function substitute(step, values) {
  if (step.type !== 'typeText') return step

  const value = step.value.replace(/\{(\w+)\}/g, (_, name) => {
    if (!Object.hasOwn(values, name)) throw new Error('Неизвестная переменная ' + name)

    return values[name]
  })

  return { ...step, value }
}

export function buildPlan(steps, clientName, products) {
  validateScenario(steps)

  if (
    !clientName ||
    !products.length ||
    products.some((name) => name !== emptyRow && (typeof name !== 'string' || !name.trim()))
  ) {
    throw new Error('Уточните все соответствия')
  }

  const names = products.map((name) => {
    if (name === emptyRow) return ''
    return name
  })

  const common = {
    clientName,
    products: names.join(', '),
    productsCount: products.length,
  }

  const plan = []

  for (const step of steps) {
    if (step.type !== 'repeat') {
      plan.push(substitute(step, common))
      continue
    }

    for (const [index, productName] of names.entries()) {
      const productIndex = index + 1
      const blank = !productName

      for (const action of step.steps) {
        if (blank && action.type === 'typeText') {
          plan.push({
            type: 'leaveBlank',
            productIndex,
            productsCount: products.length,
          })
          continue
        }

        if (blank && action.type === 'hotkey') continue

        const item = substitute(action, {
          ...common,
          productIndex,
          productName,
        })

        plan.push({
          ...item,
          productIndex,
          productsCount: products.length,
        })
      }
    }
  }

  return plan
}
