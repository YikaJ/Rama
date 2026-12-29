import { pageURL } from './scene/paths.ts'
import { touchGame } from './scene/phone.ts'
// Upper bounds for the 3D scene only. The display does not change size when
// the player changes quality or the frame budget reduces the internal image.
export const profiles = {
  ultra: {
    name: '极致',
    pixels: 4096 * 4096,
    dpr: 4,
    shadow: 4096,
    reflection: 1280,
    occlusion: 24,
    blur: 16,
  },
  veryHigh: {
    name: '超高',
    pixels: 5120 * 2880,
    dpr: 3.5,
    shadow: 3072,
    reflection: 960,
    occlusion: 16,
    blur: 10,
  },
  high: {
    name: '高',
    pixels: 3840 * 2160,
    dpr: 3,
    shadow: 2048,
    reflection: 704,
    occlusion: 10,
    blur: 6,
  },
  medium: {
    name: '中',
    pixels: 2560 * 1440,
    dpr: 2.5,
    shadow: 1536,
    reflection: 512,
    occlusion: 7,
    blur: 4,
  },
  low: {
    name: '低',
    pixels: 1920 * 1080,
    dpr: 1.5,
    shadow: 1024,
    reflection: 320,
    occlusion: 4,
    blur: 2,
  },
}
export type Quality = keyof typeof profiles
export function isQuality(q: unknown): q is Quality {
  return typeof q === 'string' && Object.hasOwn(profiles, q)
}
export function readQuality() {
  const url = pageURL().searchParams.get('quality')
  if (isQuality(url)) return url
  try {
    const saved = localStorage.getItem('gm407-quality')
    if (isQuality(saved)) return saved
  } catch {}
  return touchGame() ? 'medium' : 'high'
}
type Size = [number, number]
const pixels = (width: number, height: number, scale: number): Size => [
  Math.max(1, Math.round(width * scale)),
  Math.max(1, Math.round(height * scale)),
]

export function dimensions(
  width: number,
  height: number,
  pixelRatio: number,
  key: Quality,
) {
  const p = profiles[key]
  const ratio = Math.min(
    pixelRatio,
    p.dpr,
    Math.sqrt(p.pixels / (width * height)),
  )
  return pixels(width, height, ratio)
}

export function frameSize(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  quality: Quality,
  scale: number,
  maxSide = 8192,
  handheld = false,
) {
  const screen = pixels(cssWidth, cssHeight, dpr)
  // A large external monitor or browser zoom can exceed a WebGL surface.
  // Cap both axes together, with a smaller memory budget for a phone.
  const maxArea = handheld ? 4194304 : 16777216
  const output = pixels(
    ...screen,
    Math.min(
      1,
      maxSide / Math.max(...screen),
      Math.sqrt(maxArea / (screen[0] * screen[1])),
    ),
  )
  const base = dimensions(cssWidth, cssHeight, dpr, quality)
  const nominal = pixels(
    ...base,
    Math.min(1, output[0] / base[0], output[1] / base[1]),
  )
  const scene = pixels(...nominal, Math.min(1, scale))
  const viewport: Size = [cssWidth, cssHeight]
  return { viewport, screen, output, scene }
}
export type FrameSize = ReturnType<typeof frameSize>

export function resolutionText({ screen, output, scene }: FrameSize) {
  const native = output[0] === screen[0] && output[1] === screen[1]
  const full = scene[0] === screen[0] && scene[1] === screen[1]
  const percent = full
    ? 100
    : Math.min(99, Math.round((100 * scene[0]) / screen[0]))
  return (
    '场景 ' +
    scene.join(' × ') +
    '  ' +
    percent +
    '%\n输出 ' +
    output.join(' × ') +
    (native ? '  原生' : '  屏幕 ' + screen.join(' × '))
  )
}
