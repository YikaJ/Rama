import * as T from 'three'
import { groundAt } from './grade.ts'
import { flowerPlan } from './flowerPlan.ts'
import { Batch, visibleInstances } from '../rendering/instances.ts'
import type { SceneView } from '../rendering/visibility.ts'
import { random, tau } from './plan.ts'
import { windGLSL, plantShadowGLSL } from '../rendering/foliage.ts'
import type { Quality } from '../quality'
import type { Daylight } from './daylight'

// Each LOD shares the stem curve and centre of the blossom. At arm's length
// the rays have a cupped cross section, veins and a broken outer lip.
export function flowerGeometry(spike: boolean, detail: number) {
  const p: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    petal: number[] = []
  const V = T.Vector3
  const stem = (u: number) => new V(0.058 * u * u, 0.43 * u, 0.015 * Math.sin(u * 4.3))
  const r = random(spike ? 113 : 171)
  function vertex(x: T.Vector3, c: T.Color, tint = 0) {
    p.push(x.x, x.y, x.z)
    colors.push(c.r, c.g, c.b)
    petal.push(tint)
    return petal.length - 1
  }
  function ribbon(rows: number, cols: number, point: (u: number, v: number) => void) {
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const k = petal.length
        point(i / rows, (2 * j) / cols - 1)
        if (i < rows && j < cols) indices.push(k, k + 1, k + cols + 2, k, k + cols + 2, k + cols + 1)
      }
  }
  const c = new T.Color()
  if (detail > 0) {
    ribbon(detail === 2 ? 4 : 1, 3, (u, v) => {
      const a = v * Math.PI,
        w = 0.0029 - 0.00152 * u
      vertex(
        stem(u).add(new V(w * Math.cos(a), 0, w * Math.sin(a))),
        c.setRGB(0.024 + 0.08 * u, 0.067 + 0.12 * u, 0.012 + 0.024 * u),
      )
    })
  }
  const leafCount = detail === 2 ? 10 : detail === 1 ? 6 : 3
  for (let i = 0; i < leafCount; i++) {
    const a = i * 2.39996,
      dx = Math.cos(a),
      dz = Math.sin(a)
    const h = (i / leafCount) ** 2 * 0.65
    const root = stem(h)
    const length = (0.092 + 0.085 * r()) * (1 - h * 0.68)
    const width = (0.012 + 0.016 * r()) * (1 - h * 0.52)
    const rise = (0.12 + 0.18 * r()) * (1 - h)
    ribbon(detail === 2 ? 3 : 2, detail === 2 ? 2 : 1, (u, v) => {
      const w = width * (0.038 + Math.sin(u * 2.91)) * v
      const y = rise * u * (1.34 - 0.77 * u) - Math.abs(w) * 0.45
      const lum = 0.16 + u * 0.7 + 0.14 * Math.cos(u * 2.4)
      vertex(
        new V(dx * length * u - w * dz, y, dz * length * u + w * dx).add(root),
        c.setRGB(0.058 * lum, 0.155 * lum, 0.024 * lum).multiplyScalar(1 - 0.13 * Math.abs(v)),
      )
    })
  }
  const up = new V(0.59, 0.88, 0.2).normalize()
  const right = new V().crossVectors(up, new V(0, 0, 1)).normalize()
  const front = new V().crossVectors(right, up)
  const point = (center: T.Vector3, a: number, rad: number, w: number, y: number) => {
    const x = rad * Math.cos(a) - w * Math.sin(a),
      z = rad * Math.sin(a) + w * Math.cos(a)
    return center.clone().addScaledVector(right, x).addScaledVector(front, z).addScaledVector(up, y)
  }
  if (spike) {
    // A tapering raceme with opposing whorls of small violet flowers.
    const n = detail === 2 ? 24 : detail === 1 ? 13 : 7
    for (let i = 0; i < n; i++) {
      const f = i / n,
        a = 2.4 * i
      const s = (0.021 - 0.011 * f) * (detail === 2 ? 1 : 1.28)
      const base = stem(0.67 + 0.33 * f)
      const length = s * (1.2 + r() * 0.49)
      ribbon(detail === 2 ? 2 : 1, detail === 2 ? 2 : 1, (u, v) => {
        const d = length * u,
          o = s * v * (0.1 + 0.59 * u)
        const y = length * (u * u * 0.63 + u * 0.15 - 0.13 * Math.abs(v))
        vertex(
          new V(d * Math.cos(a) - o * Math.sin(a), y, d * Math.sin(a) + o * Math.cos(a)).add(base),
          c.setRGB(0.52 + 0.84 * u, 0.28 + 0.72 * u, 0.62 + 0.52 * u),
          1,
        )
      })
    }
  } else {
    const top = stem(1)
    const n = detail === 0 ? 6 : 9
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n + 0.04 * r(),
        l = 0.043 + 0.014 * r(),
        frill = 0.009 + r() * 0.013
      ribbon(detail === 2 ? 4 : 1, detail === 2 ? 2 : 1, (u, v) => {
        const width =
          detail === 2 ? 0.018 * Math.pow(Math.sin(0.073 + 2.45 * u), 0.83) : 0.004 + 0.016 * u
        const length = (0.006 + l * u) * (1 - 0.065 * v * v * u)
        const h = u * (frill + 0.012 * Math.sin(u * 3.44)) - 0.0045 * v * v * u
        const light = 0.52 + 0.74 * Math.sin(0.07 + 2.47 * u) + 0.074 * v
        vertex(
          point(top, a, length, width * v, h),
          c.setRGB(light, light * (0.54 + 0.46 * u), light * (0.69 + 0.31 * u)),
          1,
        )
      })
    }
    if (detail > 0) {
      ribbon(2, detail === 2 ? 10 : 5, (u, v) => {
        const a = v * Math.PI
        vertex(
          point(top, a, 0.0125 * Math.sqrt(1 - u * u), 0, 0.003 + 0.015 * u),
          c.setRGB(0.69 + 0.55 * u, 0.18 + 0.48 * u, 0.018 + 0.027 * u),
        )
      })
      if (detail === 2)
        for (let k = 0; k < 11; k++) {
          const a = (k * tau) / 11
          const v = vertex(point(top, a, 0.007, -0.002, 0.007), c.setHex(0xc67315))
          vertex(point(top, a, 0.012, 0.0024, 0.01), c)
          vertex(point(top, a, 0.01, 0, 0.017 + 0.002 * r()), c.setHex(0xffdb59))
          indices.push(v, v + 1, v + 2)
        }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('blossom', new T.Float32BufferAttribute(petal, 1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function floweringBorders(root: T.Group, quality: Quality) {
  const herb = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  const time = { value: 0 },
    glow = { value: new T.Color() }
  herb.onBeforeCompile = (s) => {
    s.uniforms.weather = time
    s.uniforms.bloomLight = glow
    s.vertexShader =
      windGLSL +
      '\nattribute float blossom;varying float openPetal;\n' +
      s.vertexShader
        .replace(
          '#include <color_vertex>',
          `
         vColor=color*mix(vec3(1.),instanceColor,blossom);
         openPetal=blossom;
       `,
        )
        .replace(
          '#include <project_vertex>',
          `
        vec3 bed=instanceMatrix[3].xyz;
        float h=clamp(position.y*2.35,0.,1.);
        float sway=gustAt(bed)+.22*sin(3.14*weather+bed.z*5.4+bed.x*2.);
        vec3 bend=h*h*(sway-.52)*vec3(.056,.002,.024);
        vec4 mvPosition=viewMatrix*(modelMatrix*instanceMatrix*vec4(transformed,1.)+vec4(bend,0.));
        gl_Position=projectionMatrix*mvPosition;`,
        )
    s.fragmentShader =
      'uniform vec3 bloomLight; varying float openPetal;\n' +
      s.fragmentShader
        .replace('#include <shadowmap_pars_fragment>', plantShadowGLSL)
        .replace(
          '#include <normal_fragment_begin>',
          `
       #include <normal_fragment_begin>
       normal=normalize(normal*.74+mat3(viewMatrix)*vec3(0.,.92,0.));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       // Thin petal transmission on the shaded side.
       outgoingLight+=diffuseColor.rgb*bloomLight*(.17+.53*openPetal);
       #include <opaque_fragment>`,
        )
  }
  const distance = quality === 'low' ? 0.6 : quality === 'medium' ? 0.82 : 1
  const meshes = [false, true].map((spike) => [0, 1, 2].map((i) => flowerGeometry(spike, i)))
  const plan = flowerPlan()
  const beds = new Float32Array(plan.length * 20)
  const pose = new T.Object3D(),
    tint = new T.Color()
  const sphere = new T.Sphere()
  const counts = [0, 0]
  for (const [i, f] of plan.entries()) {
    const species = Number(f.kind === 1)
    counts[species]++
    pose.position.set(f.x, f.y, f.z)
    pose.scale.set(f.size, f.height, f.size)
    pose.rotation.y = f.yaw
    pose.updateMatrix()
    pose.matrix.toArray(beds, i * 20)
    tint.setHex(f.tint).toArray(beds, i * 20 + 16)
    beds[i * 20 + 19] = species
  }
  const streams = meshes.map((set, i) =>
    set.map((shape) => visibleInstances(root, shape, herb, counts[i])),
  )
  return (t: number, view: SceneView, day: Daylight) => {
    time.value = t
    glow.value
      .copy(day.sky)
      .lerp(day.direct, 0.41)
      .multiplyScalar(0.22 + 0.68 * day.fill)
    if (!view.changed) return
    // Choose a mesh per plant, not by the centre of a 6 m tile. Large
    // beds straddling the camera used to submit every detailed petal.
    for (let i = 0; i < beds.length; i += 20) {
      const x = beds[i + 12],
        y = beds[i + 13],
        z = beds[i + 14]
      const h = beds[i + 5]
      sphere.center.set(x, y + h * 0.24, z)
      sphere.radius = 0.29 * h + 0.165
      const d2 = sphere.center.distanceToSquared(view.eye) / (distance * distance)
      if (d2 > 64 * 64 || !view.frustum.intersectsSphere(sphere)) continue
      const species = beds[i + 19]
      const tier = d2 < 5.6 ** 2 ? 2 : d2 < 16 ** 2 ? 1 : 0
      streams[species][tier].append(beds, i)
    }
    for (const species of streams) for (const stream of species) stream.commit()
  }
}

// Recessed amber markers among the flowers. A conforming mesh receives
// the small pools of light without spawning dozens of shadow-casting lights.
export function aisleLights(root: T.Group) {
  const lamp = new T.MeshBasicMaterial({ color: 0xffce7a })
  const caps = new Batch(
    new T.CylinderGeometry(0.048, 0.057, 1, 9),
    new T.MeshStandardMaterial({ color: 0x55493c, metalness: 0.53 }),
  )
  const glass = new Batch(new T.CylinderGeometry(0.042, 0.043, 1, 9), lamp)
  const xyz: number[] = [],
    colour: number[] = [],
    idx: number[] = []
  const { sin, cos } = Math
  for (const side of [-1, 1])
    for (let i = 0; i < 13; i++) {
      const x = side * 1.57,
        z = 33.06 - i * 3.35,
        y = groundAt(x, z)
      caps.add(x, y + 0.11, z, 1, 0.24, 1, 0x714c35)
      caps.add(x, y + 0.356, z, 1.14, 0.028, 1.14, 0xeed08a)
      glass.add(x, y + 0.287, z, 1, 0.117, 1, 0xfff4e1)
      const base = xyz.length / 3
      for (let row = 0; row <= 8; row++)
        for (let col = 0; col < 24; col++) {
          const a = (tau * col) / 24,
            r = row / 8,
            px = x + r * 1.39 * cos(a),
            pz = z + r * 1.48 * sin(a)
          xyz.push(px, groundAt(px, pz) + 0.009, pz)
          const f = (1 - r) ** 2.4
          colour.push(f * 0.53, f * 0.209, f * 0.062)
          if (!row) continue
          const left = base + (row - 1) * 24 + col,
            right = base + (row - 1) * 24 + ((col + 1) % 24)
          idx.push(left, right, left + 24, left + 24, right, right + 24)
        }
    }
  caps.build(root)
  glass.build(root)
  const body = new T.BufferGeometry()
  body.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  body.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  body.setIndex(idx)
  const light = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  })
  light.forceSinglePass = true
  const pools = new T.Mesh(body, light)
  root.add(pools)
  return (amount: number) => {
    lamp.color.setRGB(0.24 + amount * 6, 0.18 + amount * 2.89, 0.086 + amount * 0.92)
    pools.visible = amount > 0.08
    light.opacity = 0.78 * amount
  }
}
