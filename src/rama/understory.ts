import * as T from 'three'
import { random, tau } from './plan'
import { grassRoot } from './lawn'
import { windGLSL, plantShadowGLSL } from '../rendering/foliage'
import { visibleInstances } from '../rendering/instances'
import type { Quality } from '../quality'
import type { Daylight } from './daylight'

// Each plant has several fans, with offset crowns so that looking down
// reveals a mix of overlapping blades rather than the edges of a billboard.
type Cover = 'blade' | 'tuft' | 'clover'
export function grassShape(kind: Cover) {
  const r = random(kind === 'blade' ? 752 : 1021)
  const xyz: number[] = [],
    rgb: number[] = [],
    normals: number[] = [],
    indices: number[] = []
  const point = (x: number, y: number, z: number, dx: number, dz: number, light: number, tip = 0) => {
    xyz.push(x, y, z)
    normals.push(dx, 0.91, dz)
    rgb.push(light * (0.84 + 0.39 * tip), light, light * (0.81 - 0.25 * tip))
  }
  const n = kind === 'clover' ? 4 : kind === 'tuft' ? 14 : 13
  for (let j = 0; j < n; j++) {
    const a = j * 2.39996 + r() * 0.71,
      c = Math.cos(a),
      s = Math.sin(a)
    const reach = r() ** 1.3
    const zone = kind === 'tuft' ? 0.099 : 0.052
    const x = c * zone * reach,
      z = s * zone * reach
    const lean = 0.028 + 0.074 * r() + 0.036 * reach
    const h = (0.063 + 0.089 * r()) * (1.12 - 0.44 * reach)
    const w = (0.0025 + 0.0025 * r()) * (kind === 'tuft' ? 1.4 : 1)
    const curl = (r() - 0.5) * 0.044
    const value = 0.67 + 0.59 * r()
    if (kind === 'clover') {
      const y = 0.041 + h * 0.44
      const stem = xyz.length / 3
      for (const t of [0, 1]) {
        const d = t ? 0.0011 : 0.0019
        for (const side of [-1, 1])
          point(
            x * (0.8 + 0.2 * t) + side * d * s,
            t * y,
            z * (0.8 + 0.2 * t) - side * d * c,
            0.24 * c,
            0.24 * s,
            0.31 + t * 0.45,
          )
      }
      indices.push(stem, stem + 1, stem + 2, stem + 1, stem + 3, stem + 2)
      for (let k = 0; k < 3; k++) {
        const b = a + (k * tau) / 3,
          ux = Math.cos(b),
          uz = Math.sin(b)
        const size = 0.021 + r() * 0.018
        const start = xyz.length / 3
        point(x, y, z, c * 0.08, s * 0.08, 0.54)
        for (const [d, v] of [
          [0.74, -0.62],
          [1.1, -0.37],
          [1.02, 0],
          [1.12, 0.35],
          [0.75, 0.63],
          [0.37, 0],
        ]) {
          point(
            x + size * (d * ux - v * uz),
            y + size * (0.26 * d + 0.14 * Math.abs(v)),
            z + size * (d * uz + v * ux),
            v * uz * 0.52,
            -v * ux * 0.52,
            value * (v === 0 ? 1.18 : 0.94),
          )
        }
        for (let q = 0; q < 6; q++) indices.push(start + 6, start + q, start + ((q + 1) % 6))
      }
      continue
    }
    const steps = kind === 'blade' && j % 4 === 1 ? 3 : kind === 'tuft' && j % 4 !== 0 ? 1 : 2
    for (let k = 0; k <= steps; k++) {
      const t = k === 1 && steps === 2 ? 0.61 : k / steps
      const d = lean * (0.21 * t + 0.79 * t * t)
      const y = h * t * (1.19 - 0.19 * t) - 0.24 * lean * t ** 4
      const twist = curl * t * t
      const width = w * (1 - t * t)
      const leafLight = value * (0.23 + 1.05 * t)
      const u = xyz.length / 3
      for (const edge of k === steps ? [0] : [-1, 1]) {
        const off = twist + edge * width
        point(
          x + c * d - s * off,
          y,
          z + s * d + c * off,
          0.34 * c - 0.19 * s * edge,
          0.34 * s + 0.19 * c * edge,
          leafLight * (1 + 0.162 * edge),
          t,
        )
      }
      if (k > 0) {
        indices.push(u - 2, u - 1, u)
        if (k !== steps) indices.push(u - 1, u + 1, u)
      }
    }
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  shape.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  shape.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  shape.setIndex(indices)
  return shape
}

// Two live soles, plus a short elastic recovery after a foot lifts.
// The bones already include the animation, turns and the ground elevation.
export function shoePrints(root: T.Group) {
  const feet = ['l', 'r'].map((side) => ({
    heel: root.getObjectByName('foot_' + side)!,
    toe: root.getObjectByName('ball_' + side)!,
  }))
  const heel = new T.Vector3(),
    toe = new T.Vector3()
  const prints = Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0))
  let last = 0
  return (time: number) => {
    const dt = Math.max(0, time - last)
    last = time
    for (let i = 2; i < prints.length; i++) prints[i].w *= Math.exp(-4 * dt)
    for (let i = 0; i < feet.length; i++) {
      const foot = feet[i]
      heel.setFromMatrixPosition(foot.heel.matrixWorld)
      toe.setFromMatrixPosition(foot.toe.matrixWorld)
      const p = prints[i]
      const weight = 1 - T.MathUtils.smoothstep(toe.y - root.position.y, 0.066, 0.19)
      const angle = Math.atan2(toe.x - heel.x, toe.z - heel.z)
      heel.lerp(toe, 0.57)
      if (p.w > 0.45 && (weight <= 0.45 || Math.hypot(p.x - heel.x, p.y - heel.z) > 0.088)) {
        prints[i + 4].copy(prints[i + 2])
        prints[i + 2].copy(p)
      }
      p.set(heel.x, heel.z, angle, weight)
    }
    return prints
  }
}

function grassMaterial(limit: number) {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  const uniforms = {
    weather: { value: 0 },
    grassRange: { value: limit },
    leafLight: { value: new T.Color() },
    prints: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) },
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      windGLSL +
      `
      uniform float grassRange;
      uniform vec4 prints[6];
      varying float tip;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float d=length((cameraPosition-root)*vec3(1.,.76,1.));
      float edge=grassRange*(.84+.16*sin(dot(root.xz,vec2(237.83,103.7))));
      float growth=1.-smoothstep(.59*edge,edge,d);
      tip=smoothstep(.0,.117,position.y);
      vec2 footBend=vec2(0.);
      float pressed=0.;
      if(distance(prints[0].xy,root.xz)<3.4){
        vec2 p=(instanceMatrix*vec4(position,1.)).xz;
        for(int i=0;i<6;i++){
          vec4 boot=prints[i];
          vec2 delta=p-boot.xy;
          if(boot.w<.001 || dot(delta,delta)>.061)continue;
          vec2 forward=vec2(sin(boot.z),cos(boot.z));
          vec2 off=delta-forward*clamp(dot(delta,forward),-.086,.106);
          float pressure=boot.w*(1.-smoothstep(.038,.156,length(off)));
          if(pressure>pressed){
            pressed=pressure;
            footBend=(off*1.4+.18*forward)*pressed;
          }
        }
      }
      float gust=gustAt(root)-.52;
      float flutter=sin(2.44*weather+root.x*2.98+root.z*5.31);
      vec2 bend=(vec2(.029,.018)*gust+vec2(.007,-.004)*flutter)*(1.-pressed)+footBend*.42;
      // Transform wind into the local azimuth of this particular tuft.
      transformed.xz+=vec2(dot(bend,instanceMatrix[0].xz),dot(bend,instanceMatrix[2].xz))*tip*tip;
      transformed.y*=growth*(1.-.91*pressed);
      transformed.xz*=sqrt(growth);
      vColor.rgb*=(1.-.27*pressed)*(1.+.31*(1.-growth));
    `,
      )
    shader.fragmentShader =
      'varying float tip; uniform vec3 leafLight;\n' +
      shader.fragmentShader
        .replace('#include <shadowmap_pars_fragment>', plantShadowGLSL)
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal*=faceDirection;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Transmitted light is strongest at the thin, exposed end.
        float back=.5+.5*max(0.,dot(normalize(vViewPosition),normal));
        outgoingLight+=diffuseColor.rgb*leafLight*(.046+.24*tip*back);
        #include <opaque_fragment>
      `,
        )
  }
  return { material, uniforms }
}

// A toroidal pool reuses geometry and instance buffers. Only rows entering
// the neighbourhood need new roots. A world cell has the same seed on return.
const side = 3
export function understory(root: T.Group, quality: Quality) {
  const density = { low: 0.41, medium: 0.64, high: 1, veryHigh: 1.15, ultra: 1.26 }[quality]
  const range = quality === 'low' ? 0.76 : quality === 'medium' ? 0.87 : 1
  function layer(kind: Cover, perMetre: number, extent: number, seed: number) {
    const radius = range * extent
    const span = Math.ceil((2 * radius) / side) + 2
    const count = Math.ceil(perMetre * density * side ** 2)
    const { material, uniforms } = grassMaterial(radius)
    const shape = grassShape(kind)
    const stream = visibleInstances(root, shape, material, span * span * count)
    stream.mesh.name = 'Grass ' + kind
    // 16 matrix entries, three linear colour channels and squared fade radius.
    const pool = Array.from({ length: span ** 2 }, () => ({
      cellX: Infinity,
      cellZ: Infinity,
      count: 0,
      data: new Float32Array(20 * count),
      bounds: new T.Box3(),
    }))
    const sphere = new T.Sphere(new T.Vector3(), kind === 'clover' ? 0.39 : 0.47)
    const m = new T.Matrix4(),
      rgb = new T.Color()
    function plant(cell: (typeof pool)[number], i: number, j: number) {
      const { data } = cell
      const r = random(Math.imul(i, 0x29a2c7d3) ^ Math.imul(j, 0x16a1813d) ^ seed)
      let n = 0,
        min = Infinity,
        max = -Infinity
      for (let k = 0; k < count; k++) {
        const x = (i + r()) * side,
          z = (j + r()) * side
        const growth = grassRoot(x, z)
        if (!growth) continue
        const { y, height, damp, summer, tuft, tread } = growth
        if (kind === 'clover' && (damp + 0.44 * tuft < 0.83 || tread > 0.25)) continue
        const h = height * (0.66 + r() * 0.57) * (kind === 'tuft' ? 9.76 : kind === 'blade' ? 8.47 : 10.2)
        const width = (0.78 + 0.54 * r()) * (1 + 0.64 * (1 - density)) * (1 - 0.33 * tread)
        const a = r() * tau,
          c = Math.cos(a) * width,
          s = Math.sin(a) * width
        const lean = (0.14 + 0.34 * tuft) * h
        m.set(c, lean * 0.63, -s, x, 0, h, 0, y - 0.003, s, lean * 0.39, c, z, 0, 0, 0, 1)
        const dry = summer * 0.58 + r() ** 5 * 0.39
        const shade = (0.73 + 0.47 * r()) * (0.87 + 0.32 * tuft)
        if (kind === 'clover') rgb.setRGB(0.115, 0.306, 0.034)
        else
          rgb.setRGB(
            0.096 + 0.183 * dry + 0.043 * (1 - damp),
            0.22 + 0.035 * dry + 0.067 * damp,
            0.034 + 0.042 * dry + 0.013 * damp,
          )
        const index = 20 * n++
        m.toArray(data, index)
        rgb.multiplyScalar(shade).toArray(data, index + 16)
        // Match the shader's final zero-growth distance. Leave a small
        // tolerance for the driver's single-precision trigonometry.
        const phase = data[index + 12] * 237.83 + data[index + 14] * 103.7
        data[index + 19] = (radius * (0.84 + 0.16 * Math.sin(phase)) + 0.054) ** 2
        min = Math.min(min, y)
        max = Math.max(max, y)
      }
      cell.count = n
      cell.bounds.min.set(i * side - 0.49, min - 0.12, j * side - 0.49)
      cell.bounds.max.set((i + 1) * side + 0.49, max + 0.61, (j + 1) * side + 0.49)
    }
    return (
      t: number,
      eye: T.Vector3,
      day: Daylight,
      prints?: T.Vector4[],
      view?: T.Frustum,
      changed = true,
    ) => {
      uniforms.weather.value = t
      if (prints) uniforms.prints.value = prints
      uniforms.leafLight.value
        .copy(day.sky)
        .lerp(day.direct, 0.38)
        .multiplyScalar(0.27 + 0.63 * day.fill)
      if (!changed) return
      if (
        eye.y > radius * 1.33 + 3 ||
        eye.x > 248 ||
        eye.x < -67 - radius ||
        eye.z < -104 - radius ||
        eye.z > 79 + radius
      )
        return stream.commit()
      const left = Math.floor((eye.x - radius) / side),
        right = Math.floor((eye.x + radius) / side)
      const back = Math.floor((eye.z - radius) / side),
        front = Math.floor((eye.z + radius) / side)
      for (let i = left; i <= right; i++) {
        if (i * side > 238 || (i * side > 46 && (i + 1) * side < 118)) continue
        for (let j = back; j <= front; j++) {
          const dx = Math.max(0, Math.abs(eye.x - (i + 0.5) * side) - side * 0.5)
          const dz = Math.max(0, Math.abs(eye.z - (j + 0.5) * side) - side * 0.5)
          if (dx * dx + dz * dz > radius ** 2) continue
          const slot = pool[(((j % span) + span) % span) * span + (((i % span) + span) % span)]
          if (slot.cellX !== i || slot.cellZ !== j) {
            slot.cellX = i
            slot.cellZ = j
            plant(slot, i, j)
          }
          if (!slot.count || (view && !view.intersectsBox(slot.bounds))) continue
          const data = slot.data
          for (let offset = 0; offset < slot.count * 20; offset += 20) {
            const x = data[offset + 12],
              y = data[offset + 13],
              z = data[offset + 14]
            const d = (eye.x - x) ** 2 + ((eye.y - y) * 0.76) ** 2 + (eye.z - z) ** 2
            if (d > data[offset + 19]) continue
            sphere.center.set(x, y + 0.125, z)
            if (!view || view.intersectsSphere(sphere)) stream.append(data, offset)
          }
        }
      }
      stream.commit()
    }
  }
  const near = layer('blade', 129, 8.15, 82173)
  const accents = layer('clover', 17, 8.4, 178)
  const far = layer('tuft', 37, 18.8, 86102)
  return (
    t: number,
    eye: T.Vector3,
    day: Daylight,
    prints?: T.Vector4[],
    view?: T.Frustum,
    changed = true,
  ) => {
    near(t, eye, day, prints, view, changed)
    accents(t, eye, day, prints, view, changed)
    far(t, eye, day, prints, view, changed)
  }
}
