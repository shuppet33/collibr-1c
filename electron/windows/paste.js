import { clipboard } from 'electron'
import { clipboardVersion } from './native.js'
import { press, typeCharacter } from './input.js'

export async function paste(text, guard, wait, speed = 0) {
  guard()
  const startingVersion = clipboardVersion()
  const before = await clipboard.readText()
  const rich = await clipboard.has('text/html')
  if (speed || rich || (!before && startingVersion) || (await clipboard.has('image/png'))) {
    for (const character of text) {
      typeCharacter(character, guard)
      await wait(speed || 12)
    }
    return
  }
  guard()
  if (clipboardVersion() !== startingVersion) throw new Error('Содержимое буфера изменилось')
  await clipboard.writeText(text)
  const version = clipboardVersion()
  try {
    if ((await clipboard.readText()) !== text || clipboardVersion() !== version)
      throw new Error('Буфер обмена изменился')
    press('Ctrl+V', guard)
    await wait(160)
  } finally {
    if (
      clipboardVersion() === version &&
      (await clipboard.readText()) === text &&
      clipboardVersion() === version
    ) {
      if (before) await clipboard.writeText(before)
      else clipboard.clear()
    }
  }
}
