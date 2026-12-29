import { pageURL } from './scene/paths.ts'
import { touchGame } from './scene/phone.ts'
// Locked per view, independent of playback or camera motion.
export const profiles = {
  ultra: {
    name: '极致',
    pixels: 5300000,
    dpr: 2,
    shadow: 4096,
    reflection: 1280,
    occlusion: 24,
    blur: 16,
  },
  veryHigh: {
    name: '超高',
    pixels: 3300000,
    dpr: 1.75,
    shadow: 3072,
    reflection: 960,
    occlusion: 16,
    blur: 10,
  },
  high: {
    name: '高',
    pixels: 1840000,
    dpr: 1.45,
    shadow: 2048,
    reflection: 704,
    occlusion: 10,
    blur: 6,
  },
  medium: {
    name: '中',
    pixels: 1320000,
    dpr: 1.16,
    shadow: 1536,
    reflection: 512,
    occlusion: 7,
    blur: 4,
  },
  low: {
    name: '低',
    pixels: 880000,
    dpr: 1,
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
  return [Math.round(width * ratio), Math.round(height * ratio)]
}
