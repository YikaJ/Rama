import { Color, MathUtils, Vector3 } from 'three'

// Ship time controls the axial lamps and the direction of the louvres.
// Heights are slopes in the tangent frame. Night still has a safety fill.
// hour, bearing, elevation, direct, sky, sunlight, skylight, haze, endcap, lamp, path lights
const keys = [
  [0, 0, 0.38, 0.026, 0.19, 0x9ebdff, 0x6c85da, 0x263768, 0x485680, 0x7d99ff, 1],
  [5, 0.48, 0.23, 0.068, 0.33, 0xffb995, 0x9f94df, 0x916993, 0x95668f, 0xff9861, 0.92],
  [6.3, 0.52, 0.28, 0.61, 0.65, 0xffb277, 0xc6b4ff, 0xffb6b1, 0xf8bdb6, 0xffb36a, 0.42],
  [8.5, 0.34, 0.55, 0.97, 0.9, 0xffdfac, 0xcbdfff, 0xf1e2cc, 0xffe3cc, 0xffebbb, 0.05],
  [12, 0, 1.1, 0.78, 1.11, 0xfff1d6, 0xd7edff, 0xc0d8f0, 0xf5faff, 0xfff8df, 0],
  [15.4, -0.32, 0.55, 1, 1, 0xffe7bb, 0xd5ebff, 0xd8e3ee, 0xfff6e9, 0xffecc6, 0],
  [17.4, -0.63, 0.37, 1.06, 0.81, 0xffc484, 0xc3cfff, 0xffcab6, 0xffd1ae, 0xffc574, 0.08],
  [18.3, -0.55, 0.26, 0.86, 0.63, 0xff9757, 0xc9b4ef, 0xfb999a, 0xf1959c, 0xff9951, 0.36],
  [19.2, -0.39, 0.21, 0.33, 0.51, 0xff7463, 0xb498ec, 0xcd779d, 0xbf658e, 0xff7750, 0.83],
  [20.4, -0.26, 0.25, 0.071, 0.32, 0xada5ff, 0x878fcf, 0x51477f, 0x6f5b91, 0xc194ee, 1],
  [24, 0, 0.38, 0.026, 0.19, 0x9ebdff, 0x6c85da, 0x263768, 0x485680, 0x7d99ff, 1],
] as const
const wrap = (h: number) => MathUtils.euclideanModulo(h, 24)
export const moments = [
  ['晨曦', 6.35],
  ['正午', 12],
  ['金色时分', 17.4],
  ['晚霞', 18.3],
  ['夜航', 22],
] as const

export function sunlight(hour: number) {
  const h = wrap(hour)
  const i = keys.findIndex((row) => row[0] > h)
  const a = keys[i - 1],
    b = keys[i]
  const u = MathUtils.smoothstep(h, a[0], b[0])
  const n = (j: number) => MathUtils.lerp(a[j], b[j], u)
  const color = (j: number) => new Color(a[j]).lerp(new Color(b[j]), u)
  const direction = new Vector3(n(1), n(2), -1).normalize()
  const lamps = n(10)
  const haze = color(7)
  const beam = color(9)
  const power = n(3)
  const fill = n(4)
  const sky = color(6)
  const direct = color(5)
  const bounce = new Color(1, 1, 1)
    .lerp(sky, 0.4)
    .lerp(direct, 0.25)
    .multiplyScalar(0.18 + 0.82 * fill)
  return { hour: h, direction, direct, sky, haze, cap: color(8), beam, power, fill, lamps, bounce }
}
export type Daylight = ReturnType<typeof sunlight>
export const timeLabel = (hour: number) => {
  const min = Math.floor(wrap(hour) * 60 + 0.00001)
  const pad = (x: number) => String(x).padStart(2, '0')
  return pad(Math.floor(min / 60)) + ':' + pad(min % 60)
}

// Continuous motion on the ship clock. Manual selection holds the chosen
// time. Story shots use their own authored time and do not read this clock.
export function daylightClock(start = 16.5, rate = 60) {
  let hour = wrap(start)
  let speed = rate
  let light = sunlight(hour)
  let mark = hour
  function set(h: number, multiplier = 0) {
    if (!Number.isFinite(h)) return
    hour = wrap(h)
    speed = multiplier
    mark = hour
    light = sunlight(hour)
  }
  return {
    get hour() {
      return hour
    },
    get speed() {
      return speed
    },
    get light() {
      return light
    },
    set,
    advance(seconds: number) {
      if (speed > 0 && seconds > 0) {
        hour = wrap(hour + (seconds * speed) / 3600)
        if (Math.abs(hour - mark) >= 1 / 360) {
          mark = hour
          light = sunlight(hour)
        }
      }
      return light
    },
  }
}
export type DayClock = ReturnType<typeof daylightClock>
