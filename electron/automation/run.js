import { inspectWindow } from '../windows/native.js'
import { buildPlan } from './plan.js'
import { prepare, createDriver, focusTarget } from './driver.js'
import { createExecutor } from './executor.js'
import { resolveNames } from '../orders.js'
import { describe } from '../../shared/scenario.js'
import { emptyRow } from '../../shared/product-lines.js'

export function createRunner(session, avoidMonitor) {
  const { view, data, save, update } = session
  let job
  let driver
  let target
  let lastResume = 0
  function resume(fromPanel) {
    if (!job || job.cancelled || job.state === 'running' || Date.now() - lastResume < 450) return
    if (job.gate === 'exit') throw new Error('Для выхода нажмите кнопку «Документ проверен — выйти»')
    if (fromPanel && job.gate === 'copy')
      throw new Error('Перейдите в открытую копию и нажмите ' + data.settings.shortcuts.resume)
    if (fromPanel) focusTarget(target)
    driver.confirm(job.gate)
    lastResume = Date.now()
    job.resume(true)
  }
  function confirmExit(fromPanel) {
    if (!job || job.cancelled || job.gate !== 'exit') throw new Error('Документ ещё не готов к выходу')
    driver.confirmExit(fromPanel)
    job.resume(true)
  }
  function report(event) {
    Object.assign(view, event)
    update(event.state, event.message)
  }
  async function execute(plan, entry) {
    try {
      focusTarget(target)
      await job.wait(data.settings.delay)
      await job.run(plan, driver, data.settings.delay)
      if (target.test) {
        if (!inspectWindow(target.id)?.title.endsWith('• Закрыто'))
          throw new Error('Тестовая форма не подтвердила выход из сохранённого документа')
      }
      entry.result = 'completed'
    } catch (error) {
      entry.result = 'error'
      if (job.cancelled) entry.result = 'cancelled'
      entry.error = error.message
    } finally {
      entry.last = job.last
      let message =
        entry.error || 'Сохранение подтверждено пользователем. Отправлен Esc. Ожидание заявки.'
      try {
        await save('history', [entry, ...data.history])
      } catch (error) {
        message += ' Ошибка записи истории — ' + error.message
        entry.result = 'error'
      }
      view.order.duplicate = true
      job = null
      view.gate = ''
      view.busy = false
      update(entry.result, message)
    }
  }
  function start({ repeat, real, preview }) {
    if (!view.order) throw new Error('Сначала разберите заявку')
    const [client, ...products] = resolveNames(view.order, data)
    const profile = data.profiles.find((item) => item.id === data.settings.active)
    target = view.target
    const plan = prepare(buildPlan(data.scenarios, client, products), profile, target)
    const { mode, confirmSave } = data.settings
    if (target.test && !confirmSave) {
      const index = plan.findIndex((step) => step.gate === 'save')
      plan.splice(index, 1)
    }
    if (preview || mode === 'dry') {
      view.preview = plan.map((step) => [describe(step), step.preview].filter(Boolean).join(' → '))
      return update('idle', 'Пробный план готов. Ввод отключён.')
    }
    if (view.conflicts.includes(data.settings.shortcuts.resume))
      throw new Error('Клавиша продолжения занята. Измените её в настройках перед запуском.')
    if (view.order.duplicate && !repeat) throw new Error('Заявка уже встречалась. Подтвердите повтор.')
    if (mode === 'test' && !target.test) throw new Error('Разрешена только тестовая форма')
    if (target.test && !inspectWindow(target.id)?.title.endsWith('• Поиск')) {
      throw new Error('Верните тестовое окно к началу кнопкой «Сбросить форму».')
    }
    if (mode === 'real') {
      if (!real || target.test) throw new Error('Подтвердите работу в тестовой базе 1С')
    }
    view.busy = true
    view.preview = []
    view.last = ''
    view.current = ''
    const statusPoint = plan.find((step) => step.point === 'status').location
    driver = createDriver(target, data.settings, statusPoint, products.at(-1) === emptyRow, avoidMonitor)
    job = createExecutor(report, driver.mouse)
    update('running', 'Переключение на целевое окно')
    void execute(plan, {
      client,
      count: products.length,
      mode,
      date: new Date().toISOString(),
      hash: view.order.hash,
      error: '',
    })
  }
  return { start, resume, confirmExit, pause: () => job?.pause(), cancel: () => job?.cancel() }
}
