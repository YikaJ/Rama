import * as T from 'three'
import { group, mesh, canvas, texture } from '../kit'
import type { Quality } from '../../quality'
import { hallKit, hallMaps } from './build'
import { hallPlan, hallX, hallY, hallZ, gateZ, tables } from './plan'
import { architecture, clockwork } from './detail'
import { earth, exhibits, desks } from './heritage'
import { winterGarden } from './flora'
import { loadBake } from '../../lighting/transport'
import { roomLight } from '../../lighting/room'

export async function hallAssets() {
  return Promise.all([loadBake(hallPlan, '/rama/hall.rgi'), hallMaps()])
}
export function buildHall(
  renderer: T.WebGLRenderer,
  park: T.Scene,
  quality: Quality,
  assets: Awaited<ReturnType<typeof hallAssets>>,
) {
  const [bake, maps] = assets
  const room = new T.Scene()
  room.position.set(hallX, hallY, hallZ)
  room.rotation.y = -Math.PI / 2
  park.add(room)
  const stage = group(room)
  const transport = roomLight(renderer, room, bake, quality)
  const uniforms = {
    ...transport.u,
    localLamp: { value: tables.map(({ x, z }) => new T.Vector3(x + 0.485, 1.457, z + 0.124)) },
  }
  const kit = hallKit(stage, bake, uniforms, maps)
  architecture(stage, kit, maps)
  const clock = clockwork(stage, kit)
  earth(kit)
  kit.finish()
  const detailStart = stage.children.length
  exhibits(kit)
  desks(kit)
  kit.finish()
  winterGarden(kit)
  kit.finish()
  const fittings = stage.children.slice(detailStart)
  // Bronze frames slide clear of the opening. The transparent doors occupy
  // the same aperture in the bake, and never occlude the fixed key light.
  const glass = new T.MeshPhysicalMaterial({
    color: 0x243d41,
    metalness: 0.22,
    roughness: 0.23,
    transparent: true,
    opacity: 0.27,
    depthWrite: false,
  })
  const copper = new T.MeshStandardMaterial({ color: 0xbd8d57, metalness: 0.83, roughness: 0.31 })
  const iron = new T.MeshStandardMaterial({ color: 0x254346, metalness: 0.6, roughness: 0.47 })
  const c = canvas(512, 192)
  c.fillStyle = '#132021'
  c.fillRect(0, 0, 512, 192)
  c.textAlign = 'center'
  c.fillStyle = '#ebcd88'
  c.font = '48px "Songti SC", serif'
  c.fillText('唤 醒 厅', 256, 89)
  c.font = '22px monospace'
  c.fillText('R A M A    |    0 3', 256, 139)
  const badge = new T.MeshBasicMaterial({ map: texture(c) })
  const doors = [-1, 1].map((s) => {
    const leaf = group(room, 0, 0, gateZ)
    mesh(leaf, new T.BoxGeometry(2.18, 3.44, 0.048), glass, 0, 1.72, 0)
    for (const x of [-1.058, 1.058]) mesh(leaf, new T.BoxGeometry(0.073, 3.46, 0.102), copper, x, 1.73, 0)
    for (const y of [0.18, 1.13, 1.16, 2.355, 3.295])
      mesh(
        leaf,
        new T.BoxGeometry(2.19, y === 0.18 ? 0.36 : 0.021, 0.076),
        y === 0.18 ? iron : copper,
        0,
        y,
        0,
      )
    for (const front of [-1, 1]) {
      const sign = mesh(leaf, new T.PlaneGeometry(0.751, 0.28), badge, 0, 1.62, 0.035 * front)
      sign.rotation.y = front === 1 ? 0 : Math.PI
      mesh(leaf, new T.CylinderGeometry(0.021, 0.021, 1.08, 12), copper, -s * 0.829, 1.34, 0.132 * front)
      for (const y of [0.86, 1.824])
        mesh(leaf, new T.BoxGeometry(0.05, 0.052, 0.14), copper, -s * 0.829, y, 0.08 * front)
    }
    return leaf
  })
  let door = 0
  function update(
    camera: T.PerspectiveCamera,
    time: number,
    dt: number,
    open: boolean,
    flash: boolean,
    bounced: boolean,
    reflection: boolean,
  ) {
    const previous = door
    door = T.MathUtils.clamp(door + (open ? 1 : -1) * dt * 0.98, 0, 1)
    const slide = T.MathUtils.smootherstep(door, 0, 1)
    doors.forEach((leaf, i) => (leaf.position.x = (2 * i - 1) * (1.095 + 2.19 * slide)))
    clock(time)
    const near =
      camera.position.x > 167 && camera.position.x < 195 && Math.abs(camera.position.z - hallZ) < 12
    // Keep the entire hall for its light probes, but only submit fittings
    // when a 7 cm detail through the entrance can cover a pixel.
    const d = camera.position.distanceTo(room.position)
    const scale = renderer.domElement.height * camera.projectionMatrix.elements[5] * 0.5
    const detail = d < 22 || 0.07 * scale > d * 0.84
    const probe = transport.u.roomSpec.value === 0 || transport.u.giGain.value !== Number(bounced)
    if (probe || detail) for (const o of fittings) o.visible = true
    transport.update(
      camera,
      time,
      flash,
      bounced,
      reflection && near,
      door !== previous,
      camera.position.x < 172 || !near ? park : room,
    )
    if (!detail) for (const o of fittings) o.visible = false
    return slide
  }
  return { room, transport, update, bake, uniforms }
}
