import { chapterOf, destinations, labels, script, type Shot, type Room } from './script.ts'
import { shotDuration } from './shots.ts'

// Only representative, reachable takes. Consequences that change dialogue
// produce separate takes; alternate histories with identical lines collapse.
export function takes() {
  const list = new Map<
    string,
    { path: string[]; chapter: number; room: Room; lines: Shot[]; name: string }
  >()
  const seen = new Map<string, Set<string>>()
  // ponytail: enumerate this short script only when requesting a take.
  // Move indexing to the build step if the number of branches grows.
  function visit(path: string[]) {
    if (path.length > 128) throw Error('Invalid story path')
    const id = path[path.length - 1],
      beat = script(path)
    if (beat.lines?.length) {
      let lines = seen.get(id)
      if (!lines) {
        lines = new Set()
        seen.set(id, lines)
      }
      const signature = JSON.stringify(beat.lines)
      if (!lines.has(signature)) {
        lines.add(signature)
        const key = lines.size === 1 ? id : id + '-' + lines.size
        const prior = list.get(id)
        const subtitle = beat.lines.find((l, i) => l[2] && prior?.lines[i]?.[2] !== l[2])?.[2] ?? ''
        list.set(key, {
          path,
          room: beat.room,
          lines: beat.lines,
          chapter: chapterOf(path),
          name:
            (prior ? '↳ ' : '') +
            labels[beat.room] +
            ' · ' +
            subtitle.slice(0, 15) +
            (subtitle.length > 15 ? '…' : ''),
        })
      }
    }
    for (const target of destinations(beat)) visit([...path, target])
  }
  visit(['arrival'])
  return list
}

export function timeline(lines: Shot[], groupBy: Shot[] = lines) {
  const offsets = [0]
  for (const l of lines) offsets.push(offsets[offsets.length - 1] + shotDuration(l))
  const duration = offsets[lines.length]
  function sample(seconds: number) {
    const t = Math.max(0, Math.min(seconds, duration))
    if (!lines.length) return { i: 0, u: 0 }
    let i = 0
    while (i < lines.length - 1 && offsets[i + 1] <= t) i++
    let first = i,
      last = i
    while (first > 0 && groupBy[first - 1][0] === groupBy[i][0]) first--
    while (last + 1 < lines.length && groupBy[last + 1][0] === groupBy[i][0]) last++
    return { i, u: (t - offsets[first]) / (offsets[last + 1] - offsets[first]) }
  }
  return { offsets, duration, sample }
}

export function readDraft(raw: string | null, original: Shot[], cameras: Set<string>): Shot[] {
  const clean = original.map((line) => [...line] as Shot)
  if (!raw) return clean
  try {
    const saved = JSON.parse(raw)
    if (
      JSON.stringify(saved.from) !== JSON.stringify(original) ||
      !Array.isArray(saved.to) ||
      saved.to.length !== original.length
    )
      return clean
    if (
      saved.to.every(
        (l: unknown) =>
          Array.isArray(l) &&
          cameras.has(l[0]) &&
          typeof l[1] === 'string' &&
          l[1].length <= 20 &&
          typeof l[2] === 'string' &&
          l[2].length <= 140 &&
          (l[3] === undefined || (Number.isFinite(l[3]) && l[3] >= 0.5 && l[3] <= 30)),
      )
    )
      return saved.to
  } catch {}
  return clean
}
