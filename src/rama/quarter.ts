import * as T from 'three'
import { Batch, flat, group } from './kit'
import { platformZ, random } from './plan'
import { grainMap } from '../rendering/grain'
import { districtBed } from './grade'

// Bake the slope into the instance transforms once. This keeps the floors,
// façades, gardens and shadow casters in the same frame as the road.
export function gradeDistrict(district: T.Group) {
  const m = new T.Matrix4(),
    tangent = new T.Matrix4()
  district.traverse((piece) => {
    if (!(piece instanceof T.InstancedMesh)) return
    for (let i = 0; i < piece.count; i++) {
      piece.getMatrixAt(i, m)
      const x = m.elements[12],
        y = districtBed(x)
      if (!y) continue
      const slope = Math.atan(districtBed(x + 0.5) - districtBed(x - 0.5))
      tangent.makeRotationZ(slope).setPosition(x * (1 - Math.cos(slope)), y - x * Math.sin(slope), 0)
      piece.setMatrixAt(i, m.premultiply(tangent))
    }
    piece.instanceMatrix.needsUpdate = true
    piece.boundingSphere = null
  })
}

// A module has real roof depth and a much cheaper repeated bay than the
// two council towers. Material coordinates are metres, not a stretched UV.
export function streetGlass() {
  const m = new T.MeshStandardMaterial({ roughness: 0.334, metalness: 0.39 })
  m.onBeforeCompile = (s) => {
    const vary = 'varying vec3 pc,dimensions;varying float blockId;\n'
    s.vertexShader =
      vary +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     dimensions=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
     pc=position*dimensions;
     blockId=fract(dot(instanceMatrix[3].xz,vec2(.713,.876)));
   `,
      )
    s.uniforms.blockNoise = { value: grainMap() }
    s.fragmentShader =
      vary +
      'uniform sampler2D blockNoise;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
     #include <color_fragment>
     vec3 q=pc+dimensions*.5;
     if(abs(pc.y)<dimensions.y*.5-.0001 || abs(dFdx(pc.y))+abs(dFdy(pc.y))>.0001){
       float x=q.x+q.z;
       vec2 sec=vec2(x/(blockId>.6?3.72:2.47),q.y/3.64);
       vec2 pixel=max(vec2(.001),fwidth(sec));
       vec2 pane=abs(fract(sec)-.5);
       vec3 id=texture2D(blockNoise,(floor(sec)+vec2(blockId*411.,23.4))/512.).rgb;
       float sky=smoothstep(.09,1.,q.y/dimensions.y);
       float openings=(1.-smoothstep(.27,.34+pixel.y*.33,pane.y))*(1.-smoothstep(.373,.447+pixel.x*.26,pane.x));
       float blind=step(.48,id.y)*step(.46+.42*id.x,fract(sec.y));
       vec3 glass=vec3(.034,.074,.094)*(.46+id.z+.6*sky)+vec3(.18,.148,.124)*blind;
       float jamb=1.-smoothstep(.44,.471+pixel.x*.29,pane.x);
       float dark=smoothstep(.046,.19,fract(sec.y));
       diffuseColor.rgb*=.49+.54*sky;
       diffuseColor.rgb=mix(diffuseColor.rgb,glass,openings);
       diffuseColor.rgb*=.67+.33*mix(jamb,dark,.51);
       float warm=step(.737,id.r)*openings;
       diffuseColor.rgb+=vec3(.76,.42,.18)*warm*id.g;
       diffuseColor.rgb*=.62+.38*smoothstep(0.,7.,q.y);
     }else{
        vec2 unit=abs(fract(q.xz*.24)-.5);
        diffuseColor.rgb*=.785-.18*smoothstep(.368,.49,max(unit.x,unit.y));
     }
   `,
      )
  }
  return m
}

const stone = [0xced1c3, 0x8e9ba0, 0xded7c2, 0xa8bab6, 0xb5ab96, 0x86929a]
const trim = [0xbfa179, 0xe5e7dc, 0x819398, 0xaaa695, 0xf3e8cf]

export function neighbourhood(root: T.Group, foliage: T.Material, connected = false) {
  const district = group(root)
  const r = random(64604)
  const streets = new Batch()
  const structures = new Batch(),
    glazing = new Batch(undefined, streetGlass())
  const rounded = new Batch(new T.CylinderGeometry(1, 1, 1, 18), streetGlass())
  const rims = new Batch(new T.CylinderGeometry(1, 1, 1, 18))
  const lamps = new Batch(undefined, flat(0xffebbd))
  const trees = new Batch(new T.PlaneGeometry(), foliage)
  function bush(x: number, y: number, z: number, d: number) {
    const shade = [0x34533f, 0x416139, 0x668546, 0x556e48][Math.floor(r() * 4)]
    for (let i = 0; i < 3; i++)
      trees.add(
        x,
        y + d * 0.54,
        z,
        d * 1.18,
        d * 1.37,
        1,
        shade,
        i * 1.046,
        0.41 + r() * 0.15,
        0.29 * r(),
      )
  }
  function roof(x: number, y: number, z: number, w: number, d: number) {
    const r1 = r()
    const color = r1 < 0.42 ? 0x71825c : r1 < 0.64 ? 0xb2b8aa : 0x63797c
    structures.add(x, y + 0.41, z, w - 1.45, 0.46, d - 1.4, color)
    const n = Math.floor(w / 9)
    for (let i = 0; i < n; i++) {
      const u = x - w * 0.5 + i * 8.4 + 5.67
      structures.add(u, y + 0.94, z + 1.74, 7.81, 0.64, d * 0.38, 0x334653)
      structures.add(u, y + 1.31, z + 1.65, 7.54, 0.24, d * 0.32, 0x678b94, 0, 0, 0.119)
      if (i % 2 === 0) structures.add(u, y + 0.93, z + d * 0.34, 4.61, 1.2, 2.41, 0xafb9b4)
    }
    structures.add(x + 0.26 * w, y + 1.34, z - 0.34 * d, w * 0.31, 2.51, d * 0.22, 0x87908c)
    structures.add(x + 0.26 * w, y + 2.69, z - 0.34 * d, w * 0.33, 0.33, d * 0.237, 0xdfdfd5)
  }
  function wing(x: number, z: number, w: number, d: number, y: number, h: number, color: number) {
    glazing.add(x, y + h * 0.5, z, w, h, d, color)
    structures.add(x, y + h - 0.22, z, w + 1.24, 0.72, d + 1.44, 0xd1cfbe)
    roof(x, y + h, z, w, d)
    if (r() < 0.45) lamps.add(x, y + h - 1.16, z + d * 0.5 + 0.03, w * 0.66, 0.22, 0.19, 0xefd6af)
  }
  function atrium(x: number, z: number, index: number) {
    // Twin drums share a covered court, utility spine and glass lift tower.
    const height = 26 + Math.floor(r() * 11) * 3.76
    const band = trim[index % 5]
    for (const sign of [-1, 1]) {
      const X = x + sign * 15.3
      const h = sign === 1 ? height : height * (0.55 + 0.37 * r())
      rounded.add(X, h / 2, z, 13.56, h, 20.23, stone[index % 6])
      const n = Math.max(2, Math.floor(h / 9))
      for (let i = 0; i <= n; i++) {
        rims.add(X, (h * i) / n, z, 14.75, 0.96, 21.4, band)
      }
      rims.add(X, h + 0.88, z, 11.65, 1.26, 17.74, 0x657866)
      rounded.add(X, h + 2.25, z, 7.67, 1.78, 10.21, 0x5d736f)
      structures.add(X + sign * 12.56, h * 0.456, z + 1, 3.84, h * 0.96, 8.67, band)
    }
    wing(x, z - 19.64, 24.8, 12.96, 0, height * 0.48, 0x677a7d)
  }
  function residence(x: number, z: number, index: number) {
    const height = Math.floor(3 + r() * 5) * 3.62
    const c = stone[index % 6]
    for (const sign of [-1, 1]) {
      const Y = Math.max(10.86, height + (sign === 1 ? 3.62 : 0))
      wing(x, z + sign * 19.54, 51, 14.5, 0, Y, c)
      for (let j = 1; j < Y / 4; j++)
        structures.add(x, j * 3.62, z + sign * 27.3, 51.5, 0.413, 1.93, 0xc8ccbf)
      structures.add(x + sign * 13.9, Y * 0.5, z + sign * 26.67, 4.3, Y + 1.71, 3.98, trim[index % 5])
    }
    wing(x + 21, z, 10.6, 24, 0, height * 0.85, 0x718c86)
    for (let i = 0; i < 4; i++) bush(x - 15 + i * 8, 0, z + (r() - 0.5) * 9, 6.13 + r() * 2.4)
  }
  function office(x: number, z: number, index: number, limit: number) {
    const h = limit * (0.51 + r() * 0.48)
    const w = 19.7 + 13 * r(),
      d = 22 + 12 * r()
    wing(x, z, 53, 48, 0, 9.4, 0x77867e)
    const sign = (index % 2) * 2 - 1
    const X = x + 6 * sign
    const shell = trim[index % 5]
    const levels = 2 + Math.floor(r() * 3)
    for (let i = 0; i < levels; i++) {
      const t = h / levels
      const u = X - sign * i * 2.34
      const y = 9.41 + i * t
      const width = w - i * 1.81
      wing(u, z, width, d - i * 3.26, y, t - 0.56, stone[index % 6])
      for (const side of [-1, 1]) {
        structures.add(u + side * width * 0.49, y + t * 0.48, z, 1.42, t, 5.54, shell)
        for (let k = -1; k <= 1; k++)
          structures.add(
            u + width * k * 0.274,
            y + t * 0.48,
            z + side * (d - i * 3.26) * 0.5,
            1.24,
            t,
            1.12,
            shell,
          )
      }
    }
    glazing.add(x - 18.5 * sign, h * 0.33, z - 2, 9.25, h * 0.66, 17.51, shell)
    structures.add(x - 18.5 * sign, h * 0.66, z - 2, 10.29, 0.931, 18.32, shell)
    structures.add(x - 18.46 * sign, h * 0.34, z + 7.26, 6.67, h * 0.691, 1.1, 0x394c56)
  }
  // The ground between the two inland train stations is a pedestrian
  // cross-axis with narrower parallel streets and planted medians.
  const n = 10,
    pitch = 80
  for (let i = -n; i <= n; i++) {
    const x = i * pitch
    // Keep kilometre-long roads out of the building bounds.
    for (const j of [-1, 1]) {
      if (i < -2 || i > 4) {
        streets.add(x + j * 3.25, 0.063, 0, 5.21, 0.116, 1580, 0x485252)
        streets.add(x + j * 6.12, 0.092, 0, 0.36, 0.158, 1578, 0xb9b6a3)
      } else {
        streets.add(x + j * 3.25, 0.065, -553, 5.21, 0.117, 448, 0x424c55)
        streets.add(x + j * 3.25, 0.067, 505, 5.21, 0.115, 547, 0x434f50)
      }
    }
    if (i <= -5 || i >= 3)
      for (let q = -780; q <= 780; q += 20) streets.add(q, 0.086, x, 20.02, 0.103, 12, 0x4d585d)
  }
  for (let i = -10; i < 10; i++)
    for (let j = -10; j < 10; j++) {
      const x = (i + 0.5) * pitch,
        z = (j + 0.5) * pitch
      if (z >= -310 && z < 230 && x >= -180 && x < 429) continue
      if (Math.abs(z - platformZ) < (connected ? 164 : 39)) continue
      if (j === -4 || (z >= -312 && z <= -275 && Math.abs(x) < 418)) continue
      const hash = Math.floor(r() * 30)
      const density = Math.max(Math.abs(x), Math.abs(z))
      structures.add(x, 0.055, z, 68, 0.12, 68, hash % 4 ? 0x96a49a : 0x7f9573)
      if (z < -318 && Math.abs(x) < 238) {
        if (Math.abs(x) < 81) {
          residence(x, z, hash)
        } else if (r() < 0.53) atrium(x, z, hash)
        else office(x, z, hash, 51)
      } else if (hash % 5 === 1 && density < 611) atrium(x, z, hash)
      else if (hash % 4 === 0 || hash % 3 === 2) residence(x, z, hash)
      else office(x, z, hash, 38 + 98 * r())
      if (density < 630)
        for (let k = 0; k < 8; k++) bush(x - 29 + 8.51 * k, 0.12, z + 31, 3.98 + r() * 3.45)
    }
  // Concourse and rows of trees follow the rear viaduct. A break in
  // the median between each pair of arches serves the crossing streets.
  for (let i = -29; i <= 29; i++) {
    const x = i * 10
    structures.add(x, 0.034, -311, 9.99, 0.19, 21, 0x7f827b)
    structures.add(x, 0.076, -280, 9.99, 0.23, 19, 0x8b8e7c)
    if (i % 8 === 0) continue
    structures.add(x, 0.19, -295, 9.94, 0.28, 4.24, 0x3e5346)
    bush(x, 0.35, -295, 7 + r() * 4.25)
    bush(x + 3.6, 0.38, -296, 4.5 + r() * 3.35)
    if (i % 3 === 0) lamps.add(x, 1.6, -293, 0.16, 2.72, 0.16, 0xffd1af)
  }
  for (let i = -22; i < 22; i++) {
    const x = i * 8
    structures.add(x, 0.114, -768, 8.02, 0.27, 43, 0x55625c)
    for (const z of [-762, -776]) {
      bush(x, 0.14, z, 6 + r() * 4)
      bush(x + r() * 4, 0.14, z + 3.5, 4 + r() * 3)
    }
  }
  streets.build(district)
  structures.buildTiles(district, 320)
  for (const b of [rounded, rims]) b.buildTiles(district, 480)
  for (const b of [glazing, trees, lamps]) b.build(district)
  gradeDistrict(district)
  return district
}
