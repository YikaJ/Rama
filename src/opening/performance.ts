import { ease, type OpeningClock } from './sequence'

// Explicitly choreographed glances. Eyes move ahead of the shoulders and
// weight settles after the eyes are back on the job.
function turn(s: number, a: number, b: number, c: number, d: number) {
  return ease(s, a, b) * (1 - ease(s, c, d))
}
export function acting(clock: OpeningClock) {
  const s = clock.timecode
  const first = turn(s, 13.88, 14.97, 16.38, 17.49)
  const nod = turn(s, 16.18, 16.87, 16.9, 17.65)
  const answer = turn(s, 20.87, 21.69, 23.05, 23.82)
  const deflect = turn(s, 24.44, 25.77, 27.03, 28.36)
  const banter = turn(s, 45.37, 46.53, 47.74, 48.65)
  const listen = turn(s, 48.86, 49.56, 50.23, 51.07)
  const loosen = turn(s, 50.47, 51.36, 52.31, 53.27)
  const joke = turn(s, 107.41, 108.73, 109.38, 110.65)
  return {
    partnerGlance: first + 0.46 * answer + 0.704 * deflect + 0.955 * banter,
    shoulders:
      turn(s, 13.87, 15.26, 16.48, 17.99) +
      0.414 * turn(s, 21.23, 22, 23.3, 24.28) +
      0.78 * turn(s, 45.51, 46.91, 48.08, 49.05),
    lampDip: nod,
    query: turn(s, 24.76, 25.91, 26.96, 28.27),
    toPipe: turn(s, 27.82, 28.81, 36.07, 36.76),
    hesitation: listen,
    testLoad: loosen,
    reprise: joke,
    relief: ease(s, 106.73, 108.57),
    // Match direction of travel through the two sides of the impact.
    recoil: turn(s, 65.902, 66.101, 66.28, 67.13),
  }
}
