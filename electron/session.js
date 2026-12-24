import { z } from 'zod'
import { createCalibration } from './calibration.js'
import { createCatalog } from './catalog.js'
import { createRunner } from './automation/run.js'
import { id, label, catalog, settings, schemas } from './schema.js'
import { matchOrder } from './orders.js'
import { registerShortcuts } from './shortcuts.js'
import { localDay } from '../shared/groups.js'

z.config(z.locales.ru())

function validationMessage(issue) {
  if (issue.path.at(-1) === 'id') return 'Выберите существующую запись из справочника.'
  if (issue.path[0] === 'shortcuts') return 'Проверьте сочетание клавиш в настройках.'
  const field = issue.path.join('.')
  if (!field) return issue.message
  return 'Проверьте поле «' + field + '». ' + issue.message
}

const catalogKey = z.enum(['products', 'clients'])
const orderText = z.string().max(50000)
const ruleCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('remove'), id }),
  z.strictObject({
    action: z.literal('save'),
    id: id.optional(),
    group: label,
    targetId: id,
    duration: z.enum(['today', 'permanent']),
  }),
])
export function createSession(storage, ui) {
  const { data, save } = storage
  const view = {
    data,
    state: 'idle',
    message: 'Ожидание заявки',
    busy: false,
    log: [],
    windows: [],
    preview: [],
    conflicts: [],
    waiting: true,
  }
  let shortcuts
  let pending = false
  let quickApproval
  let stopped = false
  function update(state, message) {
    view.state = state
    view.message = message
    view.log = [new Date().toLocaleTimeString() + ' ' + message, ...view.log].slice(0, 150)
    ui.send(view)
  }
  const session = { data, save, view, update }
  const calibration = createCalibration(session, ui)
  const runner = createRunner(session, ui.avoidMonitor)
  const entries = createCatalog(session)
  function parse(source) {
    view.order = null
    view.preview = []
    view.current = ''
    update('parsing', 'Проверка заявки')
    update('matching', 'Сопоставление')
    view.order = matchOrder(orderText.parse(source), data)
    entries.status()
  }
  function bind() {
    shortcuts?.dispose()
    shortcuts = registerShortcuts(data.settings.shortcuts, (action) => dispatch(action, undefined, true))
    view.conflicts = shortcuts.conflicts
  }
  async function quickStart() {
    if (!view.waiting || stopped) return
    const source = await ui.readClipboard()
    if (stopped) return
    parse(source)
    const { mode, active } = data.settings
    if (view.state === 'waitingForProduct') return ui.show()
    if (mode === 'dry') {
      runner.start({ preview: true })
      return ui.show()
    }
    if (view.order.duplicate)
      throw new Error('Заявка уже запускалась. Проверьте копию перед ручным повтором.')
    if (!view.target || !active) throw new Error('Выберите окно и профиль в «Калибровке»')
    const profile = data.profiles.find((item) => item.id === active)
    const approved =
      quickApproval?.target === view.target &&
      quickApproval.profile === profile &&
      quickApproval.mode === mode
    if (!approved) {
      const accepted = await ui.confirmQuickStart(view)
      if (stopped || !accepted) return update('cancelled', 'Быстрый запуск отменён')
    }
    runner.start({ preview: false, repeat: false, real: mode === 'real' })
    ui.send({ ...view, quickStarted: true })
    quickApproval = { target: view.target, profile, mode }
  }
  const actions = {
    snapshot: () => {},
    async openTest() {
      calibration.choose(await ui.openTest())
    },
    windows: calibration.list,
    target: (value) => calibration.choose(z.int().positive().parse(value)),
    createProfile: (value) => calibration.create(label.parse(value)),
    selectProfile: (value) => calibration.select(id.parse(value)),
    deleteProfile: calibration.remove,
    record: (value) => calibration.record(id.parse(value)),
    probe: (value) => calibration.probe(id.parse(value)),
    parse,
    rule: (value) => entries.rule(ruleCommand.parse(value)),
    expire: () => {},
    async read() {
      ui.show()
      parse(await ui.readClipboard())
    },
    waiting: (value) => {
      view.waiting = z.boolean().parse(value)
    },
    stock: (value) => entries.stock(z.object({ id, inStock: z.boolean() }).parse(value)),
    replacement: (value) =>
      entries.replacement(
        z
          .object({
            index: z.int().positive(),
            choice: z.enum(['catalog', 'empty', 'replace']),
            id: id.optional(),
          })
          .parse(value),
      ),
    deleteUnmatched: (value) =>
      entries.deleteUnmatched(z.strictObject({ sourceId: id, alias: label }).parse(value)),
    linkAlias: (value) =>
      entries.linkAlias(z.strictObject({ sourceId: id, targetId: id, alias: label }).parse(value)),
    setProductName: (value) => entries.setProductName(z.object({ id, name: label }).parse(value)),
    resolve: (value) =>
      entries.resolve(
        z
          .strictObject({
            index: z.int().nonnegative(),
            id,
            remember: z.boolean(),
          })
          .parse(value),
      ),
    catalog: ({ key, list }) => entries.change(catalogKey.parse(key), catalog.parse(list)),
    transfer: ({ key, action }) =>
      entries.transfer(catalogKey.parse(key), z.enum(['import', 'export', 'names']).parse(action)),
    async settings(value) {
      const parsed = settings.parse(value)
      if (parsed.mode !== data.settings.mode) quickApproval = null
      await save('settings', { ...parsed, active: data.settings.active })
      bind()
      update('idle', 'Настройки сохранены')
    },
    async scenario(value) {
      await save('scenarios', schemas.scenarios.parse(value))
      update('idle', 'Сценарий сохранён')
    },
    start: (value) =>
      runner.start(
        z.object({ repeat: z.boolean(), real: z.boolean(), preview: z.boolean() }).parse(value),
      ),
  }
  async function dispatch(action, value, global = false) {
    try {
      if (action === 'cancel' || action === 'stop') {
        stopped = true
        runner.cancel()
        calibration.cancel()
        return
      }
      if (action === 'pause') return runner.pause()
      if (action === 'resume' && global && view.recording) return calibration.confirm()
      if (action === 'resume') return runner.resume(!global)
      if (action === 'confirmExit') return runner.confirmExit(!global)
      if (action === 'snapshot') return view
      if (global && action === 'read' && (pending || view.busy)) return
      if (pending || view.busy) throw new Error('Завершите текущую операцию')
      pending = true
      stopped = false
      try {
        if ((await entries.expire()) && action === 'start')
          throw new Error('Дневные правила изменились. Проверьте заявку перед запуском.')
        if (!Object.hasOwn(actions, action)) throw new Error('Неизвестная команда')
        if (global && action === 'read') await quickStart()
        else await actions[action](value)
        ui.send(view)
      } finally {
        pending = false
      }
    } catch (error) {
      let message = error.message
      if (error instanceof z.ZodError) message = validationMessage(error.issues[0])
      if (view.busy) {
        if (action === 'resume' && view.gate === 'copy') view.message = message
        view.log.unshift(message)
        ui.send({ ...view, errorNotice: message })
      } else {
        update('error', message)
        if (global && action === 'read') ui.show()
      }
      return { error: message }
    }
  }
  bind()
  const tick = setInterval(() => {
    if (pending || view.busy || !data.rules.length) return
    const today = localDay()
    if (data.rules.some((rule) => rule.day && rule.day !== today)) void dispatch('expire')
  }, 1000)
  return {
    view,
    dispatch,
    dispose() {
      stopped = true
      clearInterval(tick)
      shortcuts.dispose()
      runner.cancel()
      calibration.cancel()
    },
  }
}
