import { typeCharacter } from './input.js'

// The prepared step owns its text. Never read or replace the user's clipboard during input.
export async function paste(text, guard, wait, speed = 0) {
  for (const character of text) {
    typeCharacter(character, guard)
    await wait(speed || 12)
  }
}
