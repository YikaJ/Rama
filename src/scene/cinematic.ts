import type { CinemaInput } from './thirdPerson'

export type Cue =
  | { kind: 'choice'; options: readonly string[]; initial?: number }
  | { kind: 'qte'; code: string; seconds: number }
export type Result =
  | { kind: 'choice'; index: number }
  | { kind: 'qte'; hit: boolean }
  | { kind: 'cancel' }

// Only the director receives input during an authored sequence. A held key
// cannot accept the next cue and the clock is independent of investigation.
export function cinematic(cue: Cue, finish: (result: Result) => void) {
  const n = cue.kind === 'choice' ? cue.options.length : 0
  if (cue.kind === 'choice' && n === 0) throw Error('Empty cinematic choice')
  if (cue.kind === 'qte' && !(Number.isFinite(cue.seconds) && cue.seconds > 0))
    throw Error('Invalid QTE duration')
  let selected =
    cue.kind === 'choice' ? Math.min(n - 1, Math.max(0, cue.initial ?? 0)) : 0
  let elapsed = 0,
    done = false
  function resolve(result: Result) {
    if (done) return
    done = true
    finish(result)
  }
  function choose(index: number) {
    if (n && index >= 0 && index < n) resolve({ kind: 'choice', index })
  }
  const input: CinemaInput = {
    handle(code) {
      if (done) return
      if (code === 'Escape') return resolve({ kind: 'cancel' })
      if (cue.kind === 'qte') {
        if (code === cue.code) resolve({ kind: 'qte', hit: true })
        return
      }
      if (['ArrowLeft', 'ArrowUp', 'KeyA', 'KeyW'].includes(code))
        selected = (selected + n - 1) % n
      if (['ArrowRight', 'ArrowDown', 'KeyD', 'KeyS'].includes(code))
        selected = (selected + 1) % n
      if (code === 'KeyE' || code === 'Enter') choose(selected)
    },
    tick(dt) {
      if (done) return
      elapsed += dt
      if (cue.kind === 'qte' && elapsed >= cue.seconds)
        resolve({ kind: 'qte', hit: false })
    },
  }
  return {
    input,
    choose,
    get selected() {
      return selected
    },
    get elapsed() {
      return elapsed
    },
  }
}
