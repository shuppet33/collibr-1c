import koffi from 'koffi'

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('Требуется Windows x64')
}
const user = koffi.load('user32.dll')
const kernel = koffi.load('kernel32.dll')
export const foreground = user.func('uintptr_t GetForegroundWindow()')
export const activate = user.func('int SetForegroundWindow(uintptr_t)')
export const keyState = user.func('int16 GetAsyncKeyState(int)')
export const mapVirtualKey = user.func('uint32 MapVirtualKeyW(uint32, uint32)')
export const setCursor = user.func('int SetCursorPos(int,int)')
export const sendInput = user.func('uint32 SendInput(uint32, void *, int)')
const guiThreadInfo = user.func('int GetGUIThreadInfo(uint32, void *)')
export function focusedControl() {
  // GUITHREADINFO on Win64: cbSize, flags, hwndActive, hwndFocus.
  const info = Buffer.alloc(72)
  info.writeUInt32LE(info.length)
  if (!guiThreadInfo(0, info)) return
  return info.readBigUInt64LE(16)
}
const getCursor = user.func('int GetCursorPos(void *)')
const hit = user.func('uintptr_t WindowFromPoint(int64)')
const ancestor = user.func('uintptr_t GetAncestor(uintptr_t, uint32)')
const bounds = user.func('int GetWindowRect(uintptr_t, void *)')
const dpiFor = user.func('uint32 GetDpiForWindow(uintptr_t)')
const monitorFor = user.func('uintptr_t MonitorFromWindow(uintptr_t, uint32)')
const getMonitorDpi = koffi
  .load('shcore.dll')
  .func('long GetDpiForMonitor(uintptr_t, int, void *, void *)')
const visible = user.func('int IsWindowVisible(uintptr_t)')
const minimized = user.func('int IsIconic(uintptr_t)')
const titleFor = user.func('int GetWindowTextW(uintptr_t, void *, int)')
const processFor = user.func('uint32 GetWindowThreadProcessId(uintptr_t, void *)')
const open = kernel.func('uintptr_t OpenProcess(uint32, int, uint32)')
const close = kernel.func('int CloseHandle(uintptr_t)')
const query = kernel.func('int QueryFullProcessImageNameW(uintptr_t, uint32, void *, void *)')
const next = user.func('uintptr_t GetWindow(uintptr_t, uint32)')
const className = user.func('int GetClassNameW(uintptr_t, void *, int)')
const top = user.func('uintptr_t GetTopWindow(uintptr_t)')

export function popupClass(parent, popup) {
  if (!popup || popup.pid !== parent.pid || popup.exe !== parent.exe) return ''
  if (next(popup.id, 4) !== parent.id) return '' // GW_OWNER
  const buffer = Buffer.alloc(512)
  const size = className(popup.id, buffer, buffer.length / 2)
  return buffer.toString('utf16le', 0, size * 2)
}

function executable(pid) {
  const handle = open(0x1000, 0, pid)
  if (!handle) return ''
  try {
    const name = Buffer.alloc(2048)
    const length = Uint32Array.of(name.length / 2)
    if (query(handle, 0, name, length)) return name.toString('utf16le', 0, length[0] * 2)
    return ''
  } finally {
    close(handle)
  }
}

export function cursor() {
  const point = new Int32Array(2)
  if (!getCursor(point)) throw new Error('Нет доступа к курсору')
  return { x: point[0], y: point[1] }
}

export function windowAt({ x, y }) {
  const point = Buffer.alloc(8)
  point.writeInt32LE(x, 0)
  point.writeInt32LE(y, 4)
  return ancestor(hit(point.readBigInt64LE()), 2)
}

export function belongsToTarget(target, actual) {
  if (!actual || actual.pid !== target.pid || actual.exe !== target.exe) return false
  if (actual.id === target.id) return true
  return !target.test && ancestor(actual.id, 3) === target.id
}

export function inspectWindow(id = foreground()) {
  if (!id || !visible(id) || minimized(id)) return null
  const rect = new Int32Array(4)
  const pid = new Uint32Array(1)
  const title = Buffer.alloc(2048)
  if (!bounds(id, rect) || !processFor(id, pid)) return null
  const size = titleFor(id, title, title.length / 2)
  const [x, y, right, bottom] = rect
  const dpi = new Uint32Array(1)
  const result = getMonitorDpi(monitorFor(id, 2), 0, dpi, new Uint32Array(1))
  if (result !== 0) return null
  return {
    id,
    pid: pid[0],
    title: title.toString('utf16le', 0, size * 2),
    exe: executable(pid[0]),
    x,
    y,
    width: right - x,
    height: bottom - y,
    dpi: dpiFor(id),
    monitorDpi: dpi[0],
  }
}

export function windows() {
  const list = []
  const seen = new Set()
  let id = top(0)
  while (id && !seen.has(id)) {
    seen.add(id)
    const info = inspectWindow(id)
    if (info?.title && info.exe) list.push(info)
    id = next(id, 2)
  }
  return list
}
