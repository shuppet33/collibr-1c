import { z } from 'zod'
import { validateScenario } from './automation/plan.js'
import { defaultScenario, mouseTypes } from '../shared/scenario.js'
import { validateReplacements } from '../shared/product-lines.js'

export const label = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .regex(/^[^\p{Cc}]+$/u)
export const id = z.string().regex(/^[\w-]{1,100}$/)
export const catalogEntry = z.object({
  id,
  name: z.union([label, z.literal('')]),
  aliases: z.array(label),
  replacementId: id.optional(),
  inStock: z.boolean().optional(),
})
function uniqueById(schema) {
  return z
    .array(schema)
    .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, 'Повторяющиеся id')
}
export const catalog = uniqueById(
  catalogEntry.refine((entry) => !!entry.name || entry.aliases.length > 0, 'Укажите название в MAX'),
)
const clients = uniqueById(catalogEntry.extend({ name: label }))
const coordinate = z.int().min(-100000).max(100000)
const size = z.int().positive().max(100000)
const geometry = z.object({
  x: coordinate,
  y: coordinate,
  width: size,
  height: size,
  dpi: size,
  monitorDpi: size,
})
const point = z.object({
  id,
  name: label,
  type: z.enum(mouseTypes),
  window: geometry,
  x: coordinate.nonnegative(),
  y: coordinate.nonnegative(),
  modal: z.boolean(),
  popup: z.object({ dx: coordinate, dy: coordinate, className: label }).optional(),
  caption: z.string().max(1024),
  context: label,
})
const profile = z.object({
  id,
  name: label,
  exe: z.string().min(1),
  test: z.boolean(),
  points: uniqueById(point),
})
const step = z.strictObject({
  type: label,
  point: id.optional(),
  gate: label.optional(),
  value: z.union([label, z.int()]).optional(),
})
const scenario = z
  .array(
    step.extend({ steps: z.array(step).max(100).optional(), between: z.literal('Down').optional() }),
  )
  .max(200)
export const shortcuts = {
  read: 'Ctrl+Shift+Q',
  resume: 'F8',
  pause: 'Ctrl+Shift+P',
  stop: 'Ctrl+Shift+Esc',
  cancel: 'F9',
}
const accelerator = z
  .string()
  .regex(/^(?:(?:Ctrl|Alt|Shift)\+){0,3}(?:F(?:[1-9]|1[0-9]|2[0-4])|Esc|[A-Z0-9])$/)
export const settings = z.object({
  active: z.string(),
  mode: z.enum(['test', 'dry', 'real']),
  delay: z.int().min(500).max(10000),
  timeout: z.int().min(500).max(60000),
  speed: z.int().min(0).max(100),
  confirmSave: z.boolean(),
  shortcuts: z.strictObject(Object.fromEntries(Object.keys(shortcuts).map((key) => [key, accelerator]))),
})
const history = z.array(
  z.object({
    date: z.string(),
    client: z.string(),
    count: z.int(),
    result: z.string(),
    last: z.string(),
    error: z.string(),
    hash: z.string(),
    mode: z.string(),
  }),
)
export const schemas = {
  rules: uniqueById(
    z.strictObject({
      id,
      group: label,
      targetId: id,
      day: z.string().regex(/^(?:\d{4}-\d{2}-\d{2})?$/),
    }),
  ),
  clients,
  products: catalog,
  profiles: uniqueById(profile),
  settings,
  scenarios: scenario,
  history,
}
export const defaults = {
  rules: [],
  clients: [],
  products: [],
  profiles: [],
  settings: {
    active: '',
    mode: 'test',
    delay: 1200,
    speed: 0,
    timeout: 5000,
    confirmSave: true,
    shortcuts,
  },
  scenarios: defaultScenario,
  history: [],
}
export function validate(key, value) {
  const parsed = schemas[key].parse(value)
  if (key === 'scenarios') validateScenario(parsed)
  if (key === 'products') validateReplacements(parsed)
  return parsed
}
