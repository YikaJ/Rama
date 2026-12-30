import * as T from 'three'
import { uploadPrefix } from '../../rendering/instances'
import { Batch, flat, group } from '../kit'
import { radius, random } from '../plan'
import { streetGlass } from '../quarter'
import { ringHeight, ringLength, railRadius } from './network'
import type { Corridor } from './track'
import { otherTrack } from './service'
import { finish } from '../landscape'
import type { Palette } from './palette'

// Share the same edge vertices between consecutive road sections. A row
// of rigid rectangular street tiles leaves triangular gaps on the outside
// of every curved switch, especially when viewed from above the train.
function pavement(root: T.Group, period: number, tile: number) {
  const sections = 320
  const columns = [-143, -36, -19, -11, -6, 6, 11, 19, 36, 143]
  const stride = columns.length
  const g = new T.BufferGeometry()
  const count = (sections + 1) * stride
  const xyz = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const uv = new T.BufferAttribute(new Float32Array(count * 2), 2)
  const normal = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const index = new T.BufferAttribute(new Uint16Array(sections * (stride - 1) * 6), 1)
  g.setAttribute('position', xyz)
  g.setAttribute('uv', uv)
  g.setAttribute('normal', normal)
  g.setIndex(index)
  const material = new T.MeshLambertMaterial()
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 lane;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n lane=uv;')
    s.fragmentShader =
      'varying vec2 lane;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float r=abs(lane.y);
      float aa=clamp(fwidth(r)*.7,.02,1.3);
      vec3 verge=vec3(.119,.173,.095)*(.9+.1*sin(lane.x*.038));
      vec3 road=vec3(.038,.072,.091);
      if(r<6.73) verge=vec3(.051,.1,.063);
      if(abs(r-9.02)<2.32 || abs(r-33.5)<2.)verge=vec3(.38,.389,.326);
      float margin=abs(r-25.56);
      float paint=1.-smoothstep(.045,.085+aa,abs(margin-5.01));
      float dash=1.-smoothstep(.05,.08+aa,margin);
      dash*=1.-smoothstep(2.23,2.48,abs(mod(lane.x,8.)-4.));
      road=mix(road,vec3(.86,.67,.28),paint*.1/max(.1,aa));
      road=mix(road,vec3(.94),dash*.1/max(.1,aa));
      diffuseColor.rgb=mix(road,verge,smoothstep(5.89-aa,5.89+aa,margin));
    `,
      )
  }
  const surface = new T.Mesh(g, material)
  surface.receiveShadow = true
  surface.frustumCulled = false
  root.add(surface)
  const frame = new T.Matrix4(),
    v = new T.Vector3()
  const step = period / sections
  return (rail: Corridor, station: number, parkX: number) => {
    let length = 0
    for (let i = 0; i <= sections; i++) {
      const x = (i - sections / 2) * step + (station % step)
      const height = rail.frame(frame, x)
      for (let j = 0; j < stride; j++) {
        const z = columns[j],
          p = i * stride + j
        const h = Math.abs(z) <= 11 ? 0.29 : 0.39
        v.set(0, h - height, z + otherTrack / 2).applyMatrix4(frame)
        xyz.setXYZ(p, v.x, v.y, v.z)
        normal.setXYZ(p, frame.elements[4], frame.elements[5], frame.elements[6])
        uv.setXY(p, ((x - station) / period) * 2240, z)
      }
      const park = parkX - x + step * 0.5
      if (!i || (park > -1.5 * tile && park < 3.5 * tile)) continue
      for (let j = 1; j < stride; j++) {
        const p = i * stride + j
        index.array[length++] = p - stride - 1
        index.array[length++] = p
        index.array[length++] = p - 1
        index.array[length++] = p - stride - 1
        index.array[length++] = p - stride
        index.array[length++] = p
      }
    }
    g.setDrawRange(0, length)
    index.needsUpdate = xyz.needsUpdate = uv.needsUpdate = normal.needsUpdate = true
  }
}

// The transport easement in the city atlas is 198 m wide. Resolve it in
// metres under a passing carriage, down to the service lane and garden
// paths. No changes to the city origin or to the travel distance.
export function streets(root: T.Group, m: Palette, leaves: T.Material) {
  const y = -ringHeight + 0.295,
    base = otherTrack / 2
  const n = 20
  // An integer number of street tiles around the circumference keeps
  // façades, trees and service traffic continuous at the atlas boundary.
  const period = ringLength / Math.round(ringLength / (112 * n))
  const side = period / n
  const pave = pavement(root, period, side)
  const reserved = (s: number) => s > -1.5 * side && s < 3.5 * side
  const road = finish('limestone'),
    glass = streetGlass(),
    neon = flat(0xffecbc)
  const pillar = new T.CylinderGeometry(0.7, 1, 1, 7)
  const stone = [0xd4d4c6, 0xbfc8be, 0xbcd1d1, 0xa9babe, 0xdfd7bc]
  const units = Array.from({ length: n }, (_, index) => {
    const r = random(1749 + index * 827 + 108)
    const cell = group(root)
    const structures = new Batch(m.bar, road),
      steel = new Batch(m.bar, m.dark),
      light = new Batch(m.bar, neon),
      faces = new Batch(m.bar, glass),
      trees = new Batch(m.sheet, leaves),
      wood = new Batch(pillar, road)
    // Empty the lot behind A exit at an unfinished stop. Street lights,
    // sidewalks, bus lanes and trees remain independent of the tenant.
    const site = group(cell)
    const lots = {
      road: new Batch(m.bar, road),
      faces: new Batch(m.bar, glass),
      steel: new Batch(m.bar, m.dark),
      light: new Batch(m.bar, neon),
    }
    const center = index - n / 2
    const w = (side * radius) / railRadius + 0.026
    // Pedestrian walk, maintenance lanes, water recirculation channel.
    for (const s of [-1, 1]) {
      const z = (d: number) => base + d * s
      for (let j = 0; j < 14; j++) {
        const x = -52 + j * 8
        if (j % 2 === 0) {
          steel.add(x, y + 3.81, z(19.4), 0.118, 7.65, 0.12, 0x60696a)
          steel.add(x, y + 7.45, z(20.683), 0.143, 0.18, 2.58, 0x455863)
          light.add(x, y + 7.35, z(21.6), 0.21, 0.18, 1.44, 0xffe2ab)
        }
      }
      // Covered crossing street at each block boundary.
      structures.add(-52, y + 0.056, z(85), 7.4, 0.128, 100, 0x445459)
      structures.add(-52, y + 0.135, z(88), 0.13, 0.02, 90, 0xc3b67a)
      const facade = s === 1 ? lots : { road: structures, faces, steel, light }
      facade.road.add(-15, y + 0.12, z(64), 67.5, 0.265, 54, 0x858c7b)
      if ((index + s * 2) % 5 === 0) {
        facade.road.add(0, y + 0.213, z(65), w, 0.412, 58, 0x547d71)
        for (let j = 0; j < 18; j++)
          facade.road.add(-51 + 6 * j, y + 0.56, z(65), 2.5, 0.223, 53, 0x729d73)
      } else {
        const height = 14 + 4.07 * Math.floor(4 * r())
        const front = 42 + r() * 5.44,
          depth = 25 + r() * 14,
          centerZ = z(front + 0.5 * depth)
        facade.faces.add(-15, y + height * 0.5, centerZ, 68, height, depth, stone[index % stone.length])
        facade.road.add(-15, y + 2.84, z(front - 1.1), 68, 0.481, 3.9, 0x899995)
        for (let k = 0; k < 7; k++) {
          const x = -43 + 9.4 * k
          facade.steel.add(x, y + 1.48, z(front - 2.35), 0.32, 2.96, 0.32, 0x395356)
          facade.light.add(x + 2.05, y + 2.54, z(front - 2.35), 3.4, 0.036, 0.18, 0xffd5a4)
        }
        facade.road.add(-15, y + height, centerZ, 70, 0.61, depth + 2.3, 0xe4dbc3)
        for (let i = 1; i <= 4; i++) {
          const f = i / 4
          facade.road.add(-15, y + height * f - 0.5, z(front - 0.41), 69, 0.47, 1.527, 0xa8b5ab)
          facade.steel.add(-15, y + height * f - 1.2, z(front - 0.12), 69, 0.24, 0.392, 0x476261)
          facade.light.add(-15, y + height * f - 0.686, z(front - 0.94), 66, 0.058, 0.094, 0xe6edcd)
        }
        for (let j = 0; j <= 9; j++)
          facade.road.add(
            -48 + 7.5 * j,
            y + height / 2,
            z(front - 1),
            0.401,
            height + 0.49,
            0.773,
            0xc7cbc0,
          )
        for (let j = 0; j < 8; j++) {
          const x = -45 + j * 8
          facade.road.add(x, y + height + 0.6, centerZ, 6.773, 1.24, 9.41, 0x59686b)
          facade.steel.add(x, y + height + 1.42, centerZ, 6.69, 0.53, 8.94, 0x355767, 0, 0.086)
        }
      }
      if (r() < 0.69) {
        const X = 32 + r() * 3,
          h = 28 + r() * 53
        const col = stone[Math.floor(r() * stone.length)]
        facade.faces.add(X, y + h * 0.5, z(102), 34, h, 33, col)
        for (let k = 0; k < 4; k++) {
          facade.road.add(X, y + (k + 1) * h * 0.25, z(102), 36.3, 1.12, 35.5, col)
          facade.steel.add(X, y + (k + 1) * h * 0.25 + 0.79, z(102), 33, 0.56, 34.44, 0x557860)
        }
        for (const q of [-1, 1]) {
          facade.road.add(X + q * 15, y + h * 0.5, z(84.3), 1.34, h + 2, 3.47, col)
          facade.light.add(X + q * 15, y + h * 0.8, z(82.5), 0.18, h * 0.34, 0.342, 0xffdfbc)
        }
        facade.faces.add(X + 3, y + h + 2.19, z(105), 18, 6.56, 17, 0x527273)
      }
      // Layer the verge with true branch cutouts across gaps in the skyline.
      for (let k = 0; k < 32; k++) {
        const x = (k % 16) * 7 + r() * 2 - 54,
          d = (k < 16 ? 15 : 38.26) + (r() - 0.5) * 2.68
        const h = 5.38 + r() * 7.65
        const tone = [0x64854b, 0x48684b, 0x667c39, 0x365d4b, 0x98a451][Math.floor(r() * 5)]
        wood.add(x, y + h * 0.263, z(d), 0.19, h * 0.58, 0.19, 0x473b29)
        wood.add(x, y + 0.092, z(d), h * 0.29, 0.104, h * 0.28, 0x4c673b)
        for (let j = 0; j < 4; j++)
          trees.add(
            x,
            y + h * 0.686,
            z(d),
            h * 0.992,
            h * 0.837,
            1,
            tone,
            0.83 * j + r() * 0.38,
            0.19 * (r() - 0.5),
            j === 3 ? 1.027 : 0.29,
          )
      }
      for (let j = 0; j < 4; j++) {
        const x = j * 28 - 42
        structures.add(x, y + 0.6, z(4), 7.29, 1.24, 2.88, 0x3a4f40)
        for (let k = 0; k < 3; k++)
          trees.add(x, y + 1.47, z(4), 9.16, 2.64, 1, 0x92a854, k * 0.366, 0.04, k * 0.49)
      }
    }
    for (const batch of [structures, steel, light, faces, trees, wood]) batch.build(cell, batch !== light)
    for (const batch of Object.values(lots)) batch.build(site, batch !== lots.light)
    return { cell, center, site }
  })
  const movers = [-1, 1].map((s) => {
    const bus = group(root)
    const body = new Batch(m.bar, m.paint),
      panes = new Batch(m.bar, m.dark),
      lights = new Batch(m.bar, m.light)
    const r = random(s + 7781)
    for (let i = 0; i < 30; i++) {
      const x = -760 + 51.5 * i + 17 * r(),
        z = base + s * (23.43 + 4.1 * (i % 2)),
        len = i % 6 === 1 ? 13.52 : 4.6 + 1.42 * r()
      const color = i % 7 === 1 ? 0xd6994b : i % 5 === 2 ? 0x3f7465 : 0xeceadb
      body.add(x, y + 0.787, z, len, 1.034, 2.45, color)
      panes.add(x, y + 1.441, z, len - 0.42, 1.344, 2.41, 0x14393d)
      body.add(x, y + 2.012, z, len - 0.23, 0.324, 2.49, color)
      lights.add(x + s * 0.5 * len, y + 0.975, z, 0.105, 0.19, 1.86, 0xe5feff)
    }
    const parts = [body, panes, lights].map((batch) => {
      const mesh = batch.build(bus)
      const local = Array.from({ length: mesh.count }, (_, j) => {
        const m = new T.Matrix4()
        mesh.getMatrixAt(j, m)
        const x = m.elements[12]
        m.elements[12] = 0
        return { x, m }
      })
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      return { mesh, local }
    })
    return { s, parts }
  })
  const aligned = new T.Group(),
    pose = new T.Matrix4()
  const flowSpan = ringLength / Math.round(ringLength / 1545)
  let parkX = Infinity
  function align(rail: Corridor, park: number, yard: number) {
    parkX = park
    const station = rail.phase(period)
    pave(rail, station, parkX)
    for (const { cell, center, site } of units) {
      const dx =
        T.MathUtils.euclideanModulo(center * side + station + period * 0.5, period) - period * 0.5
      cell.visible = !reserved(parkX - dx)
      site.visible = Math.abs(dx - yard) > 104
      if (cell.visible) rail.place(cell, dx, ringHeight)
    }
  }
  function animate(rail: Corridor, time: number) {
    for (const { s, parts } of movers) {
      const offset = rail.phase(flowSpan) + time * s * 13.17
      for (const { mesh, local } of parts) {
        let i = 0
        for (const { x, m } of local) {
          const dx = T.MathUtils.euclideanModulo(x + offset + flowSpan * 0.5, flowSpan) - flowSpan * 0.5
          if (reserved(parkX - dx)) continue
          rail.place(aligned, dx, ringHeight)
          mesh.setMatrixAt(i++, pose.multiplyMatrices(aligned.matrix, m))
        }
        mesh.count = i
        uploadPrefix(mesh.instanceMatrix, i)
      }
    }
  }
  return { align, animate }
}
