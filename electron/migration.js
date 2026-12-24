import { isDeepStrictEqual } from 'node:util'
import { defaultScenario } from '../shared/scenario.js'

const oldLoop = [
  { type: 'click', point: 'add' },
  { type: 'click', point: 'item' },
  { type: 'typeText', value: '{productName}' },
  { type: 'click', point: 'choose' },
]

function migrateCopy(data) {
  const select = data.findIndex((step) => step?.gate === 'document')
  const click = data.findIndex((step) => step?.point === 'copy')
  const confirm = data.findIndex((step) => step?.gate === 'copy')

  if (select < 0 || click <= select || confirm <= click) return data

  const gate = defaultScenario.findIndex((step) => step.gate === 'copy')
  const steps = [...data]

  steps[select] = defaultScenario[gate - 1]
  steps[confirm] = defaultScenario[gate]

  steps.splice(click, 1)

  return steps
}

export function migrate(key, data) {
  if (key === 'settings' && Number.isInteger(data?.delay) && data.delay >= 80 && data.delay < 500) {
    return { ...data, delay: 1200 }
  }

  if (key !== 'scenarios' || !Array.isArray(data)) return data

  data = migrateCopy(data)

  const add = data.findIndex(
    (step) => step?.type === 'repeat' && step.steps?.some((s) => s?.point === 'add'),
  )

  const fill = data.findIndex((step) => step?.type === 'repeat' && step.between === 'Down')

  if (add >= 0 && fill > add) {
    const between = data.slice(add + 1, fill).filter((step) => step?.point !== 'firstRow')

    const actions = data[fill].steps
    const enter = actions.findIndex((step) => step?.type === 'hotkey' && step.value === 'Enter')

    const input = actions.filter((step, index) => index === enter || step?.value !== 'Enter')

    const steps = [...data[add].steps, ...between, ...input]

    data = data.toSpliced(add, fill - add + 1, {
      type: 'repeat',
      steps,
    })
  }

  const table = data.findIndex((step) => step?.point === 'table')

  if (table >= 0 && data[table + 1]?.point === 'select' && data[table + 2]?.point === 'remove') {
    let end = table + 3

    if (data[end]?.point === 'confirm') end++

    const first = defaultScenario.findIndex((step) => step.point === 'firstRow')

    data = [...data.slice(0, table), ...defaultScenario.slice(first, first + 3), ...data.slice(end)]
  }

  const loop = data.findIndex((step) => step?.type === 'repeat')

  if (loop < 0 || !isDeepStrictEqual(data[loop].steps, oldLoop)) return data

  if (data.at(-1)?.point !== 'save' || data.at(-2)?.gate !== 'save' || loop !== data.length - 3) {
    return data
  }

  const start = defaultScenario.findIndex((step) => step.type === 'repeat')

  return [...data.slice(0, loop), ...defaultScenario.slice(start)]
}
