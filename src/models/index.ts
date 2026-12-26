import * as T from 'three'
import { gallery, galleryX } from './gallery'
import { quay } from './structure'
import { portRing } from './trafficGeometry'
import { shuttle } from './shuttle'
import config from '../station.json'
import { hub } from './hub'
import { ring } from './ring'
import { solar } from './solar'
import { berth07, dock } from './dock'
import { antenna } from './antenna'
import type { Params } from './parts'

export const defaults = config.parameters
export const terminalCount = config.placements.find(
  (row) => row.anchor === 'rim',
)!.count!
let terminals: { height: number; model: T.Group } | undefined
function remotePorts(arm: number) {
  if (!terminals || terminals.height !== arm) {
    terminals?.model.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.geometry.dispose()
    })
    terminals = { height: arm, model: portRing(terminalCount, arm) }
  }
  return copy(terminals.model)
}

export function station(p: Params) {
  const station = new T.Group()
  station.name = 'station'
  for (const row of config.placements) {
    const frame = new T.Group()
    frame.rotation.y = T.MathUtils.degToRad(row.azimuth ?? 0)
    if (!Object.hasOwn(catalog, row.model) || row.model === 'station')
      throw new Error('未知模块 ' + row.model)
    const child = instance(row.model, p)
    switch (row.anchor) {
      case 'rim':
        child.position.set(0, quay.floor, quay.radius)
        frame.add(remotePorts(p.portLength))
        break
      case 'lower':
        child.position.y = -2400 * p.height
        break
      case 'upper':
        child.position.y = 2820 * p.height
        break
    }
    if (row.model === 'solar' && row.azimuth === 180) child.rotation.x *= -1
    frame.add(child)
    station.add(frame)
  }
  return station
}

type Field = keyof Params
export const fields: Record<Field, [string, number, number, number]> = {
  sectors: ['居住舱段数', 36, 72, 4],
  spokes: ['辐条数量', 4, 10, 2],
  height: ['塔身比例', 0.87, 1.25, 0.01],
  portLength: ['装卸臂高度比例', 0.75, 1.6, 0.05],
  bays: ['翼板列数', 3, 6, 1],
  tilt: ['翼板倾角 °', -30, 50, 1],
  dish: ['天线半径 · 米', 19, 30, 1],
}
type Entry = { name: string; build: (p: Params) => T.Group; keys: Field[] }
export const catalog: Record<string, Entry> = {
  station: {
    name: '轨道城',
    build: station,
    keys: Object.keys(fields) as Field[],
  },
  ring: {
    name: '轮辐居住环',
    build: ring,
    keys: ['sectors', 'spokes', 'height'],
  },
  hub: { name: '中央塔', build: hub, keys: ['height'] },
  dock: { name: '停泊港', build: dock, keys: ['portLength'] },
  solar: { name: '太阳翼', build: solar, keys: ['bays', 'tilt'] },
  gallery: { name: '出发廊桥', build: gallery, keys: [] },
  shuttle: { name: '运输艇', build: shuttle, keys: [] },
  antenna: { name: '通信天线', build: antenna, keys: ['dish'] },
}

// Attach the ship to a fresh dock, never to the cached platform. The standalone
// preview and station use the same berth coordinates, in metres.
export function instance(key: string, p: Params): T.Group {
  if (key === 'station') return station(p)
  const model = asset(key, p)
  if (key === 'dock') {
    const ship = asset('shuttle', p)
    ship.position.set(berth07.x, berth07.y, berth07.z)
    const hall = asset('gallery', p)
    hall.position.set(galleryX, 0, 0)
    model.add(ship, hall)
  }
  return model
}

// Every placement owns its transform and shares the source geometry.
const assets = new Map<string, { signature: string; source: T.Group }>()
function asset(key: string, p: Params): T.Group {
  const entry = catalog[key]
  const signature = entry.keys.map((k) => p[k]).join(',')
  const last = assets.get(key)
  if (last?.signature === signature) return copy(last.source)
  const source = entry.build(p)
  last?.source.traverse((o) => {
    if (o instanceof T.Mesh) o.geometry.dispose()
  })
  assets.set(key, { signature, source })
  return copy(source)
}

// Each placement owns its transform and any per-instance GPU buffers.
function copy(source: T.Group) {
  const g = source.clone(false)
  for (const child of source.children) g.add(child.clone())
  return g
}
