import { setTimeout as sleep } from 'node:timers/promises'
import { describe } from '../../shared/scenario.js'

export function createExecutor(report, mouse) {
  let automatic = false
  let interruptions = 0
  let state = 'running'
  let reason = ''
  let last = ''
  let current = ''
  let cancelled = false
  let gate = ''
  function update(next, message) {
    state = next
    reason = message
    report({ state, message, current, last, gate })
  }
  function stopCheck() {
    if (cancelled) throw new Error('Выполнение отменено')
  }
  function checkMouse() {
    if (state !== 'running' && !automatic) return
    const action = mouse?.poll()
    if (action === 'manual') {
      pause('Проверьте окно и поле ввода. Продолжите вручную.')
    } else if (action === 'moving') {
      automatic = true
      interruptions++
      update('paused', 'Мышь перемещена. Продолжение через 5 секунд покоя или по кнопке «Продолжить».')
    } else if (action === 'resume' && automatic) resume(false)
  }
  async function checkpoint() {
    stopCheck()
    checkMouse()
    while (state !== 'running') {
      await sleep(20)
      stopCheck()
      checkMouse()
    }
  }
  async function wait(ms) {
    let remaining = ms
    while (remaining > 0) {
      await checkpoint()
      const tick = Math.min(remaining, 25)
      await sleep(tick)
      remaining -= tick
    }
    await checkpoint()
  }
  function pause(message = 'Пауза') {
    if (cancelled || (state !== 'running' && !automatic)) return
    automatic = false
    interruptions++
    update('paused', message)
  }
  function resume(confirmed) {
    if (cancelled || state === 'running') return
    if (gate && !confirmed) throw new Error(reason)
    automatic = false
    mouse?.reset()
    gate = ''
    update('running', 'Продолжение')
  }
  async function run(plan, driver, delay) {
    for (const [index, step] of plan.entries()) {
      await checkpoint()
      current = index + 1 + '/' + plan.length + ' ' + describe(step)
      update('running', current)
      await driver.ready(step, { wait, pause, checkpoint })
      await checkpoint()
      if (step.type === 'pause' || step.type === 'verify') {
        gate = step.gate || step.type
        let next = 'waitingForConfirmation'
        if (gate === 'copy') next = 'waitingForDocument'
        update(next, step.value)
        await checkpoint()
      } else if (step.type === 'wait') await wait(step.value)
      else if (step.type !== 'leaveBlank')
        await driver.perform(step, {
          wait,
          pause,
          checkpoint,
          ensureRunning,
          interruptions: () => interruptions,
        })
      last = current
      await wait(delay)
    }
    await checkpoint()
    return last
  }
  function ensureRunning() {
    stopCheck()
    if (state !== 'running') throw new Error('Действие прервано. Проверьте результат вручную.')
  }
  return {
    run,
    wait,
    pause,
    resume,
    ensureRunning,
    get state() {
      return state
    },
    get gate() {
      return gate
    },
    get last() {
      return last
    },
    get cancelled() {
      return cancelled
    },
    cancel() {
      cancelled = true
    },
  }
}
