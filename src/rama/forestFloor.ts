import * as T from 'three'
import { visibleInstances } from '../rendering/instances'
import type { SceneView } from '../rendering/visibility'
import { parkMaps } from './ground'
import { groundAt, islandGrade } from './grade'
import { plantersByPath } from './grounds'
import { grove } from './grove'
import { windGLSL, plantShadowGLSL } from '../rendering/foliage'
import { random, tau, fountainZ } from './plan'

// Deciduous understorey in broken drifts. Slow soil changes are shared
// with the walk surface. Only rock-hard kerbs use a constant elevation.
export function forestFloor(root: T.Group) {
  const { plants, tuft, shrub, fern } = parkMaps()
  const weather = { value: 0 }
  const r = random(29107)
  function vegetation(keys: string[], pair: typeof fern) {
    const mat = new T.MeshLambertMaterial({ ...pair, side: T.DoubleSide, alphaTest: 0.28 })
    mat.onBeforeCompile = (s) => {
      s.uniforms.weather = weather
      s.vertexShader =
        windGLSL +
        '\nvarying float tip;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
         #include <begin_vertex>
         vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
         float w=gustAt(p)*sin(.89*weather+p.x*.24+.48*p.z);
         vec2 forward=normalize(instanceMatrix[0].xz);
         float freeEnd=clamp(position.y*3.1,0.,1.);
         transformed.xz+=vec2(forward.x,forward.y)*freeEnd*freeEnd*(.061*w+.019*sin(weather*3.49+p.z*3.66));
         tip=freeEnd;
      `,
        )
      s.fragmentShader =
        'varying float tip;\n' +
        s.fragmentShader
          .replace('#include <shadowmap_pars_fragment>', plantShadowGLSL)
          .replace(
            '#include <normal_fragment_begin>',
            '#include <normal_fragment_begin>\n normal*=faceDirection; normal=normalize(normal+mat3(viewMatrix)*vec3(.0,.87,.0));',
          )
          .replace(
            '#include <opaque_fragment>',
            `
        outgoingLight=(outgoingLight+diffuseColor.rgb*.297)*(.43+.74*tip);
        #include <opaque_fragment>
      `,
          )
    }
    return keys.map((k) => ({ k, mat, packed: [] as number[] }))
  }
  const ferns = vegetation(['fern0', 'fern2'], fern)
  const weeds = vegetation(['shrub2', 'shrub3'], shrub)
  const grasses = vegetation(['tuft2', 'tuft3'], tuft)
  const green = new T.Color(),
    pose = new T.Object3D()
  function place(batches: typeof ferns, x: number, y: number, z: number, size: number) {
    const index = r() > 0.55 ? 1 : 0
    const s = size * (0.74 + r() * 0.55)
    const tint = 0.72 + r() * 0.41
    green.setRGB(tint, 0.83 + 0.28 * r(), tint * (0.64 + 0.47 * r()))
    pose.position.set(x, y - 0.012, z)
    pose.scale.set(s, s * (0.86 + 0.37 * r()), s)
    const ry = tau * r(),
      rz = 0.27 * (r() - 0.5)
    pose.rotation.set(0.139 * (r() - 0.5), ry, rz, 'ZXY')
    pose.updateMatrix()
    batches[index].packed.push(...pose.matrix.elements, green.r, green.g, green.b, s)
  }
  function drift(x: number, z: number, d: number, n: number, scale: number, shore = false) {
    const type = r()
    for (let i = 0; i < n; i++) {
      const dist = d * Math.sqrt(r())
      const a = r() * tau
      const px = x + dist * Math.cos(a),
        pz = z + dist * Math.sin(a) * 0.821
      if (!shore) {
        const side = Math.abs(px)
        if (
          side < 8.18 ||
          side > 43.7 ||
          (side > 11.78 && side < 17.57) ||
          Math.abs(pz - fountainZ) < 2.93 ||
          Math.abs(Math.abs(pz) - 41) < 2.29 ||
          Math.hypot(px, pz - fountainZ) < 12.43
        )
          continue
      }
      if (shore) {
        const R = Math.hypot(px - 178, (pz - fountainZ) / 0.52)
        if (R > 52.78 || R < 39.1 || Math.abs(pz - fountainZ) < 3.51) continue
      }
      const y = shore ? islandGrade(px - 178, pz - fountainZ) : groundAt(px, pz)
      const size = scale * (1 - (0.61 * dist) / d)
      place(i % 5 === 0 ? grasses : type < 0.61 ? ferns : weeds, px, y, pz, size)
    }
  }
  for (const t of grove().trees) {
    if (t.onIsland) drift(t.x, t.z, 3.86, 19, 2.71, true)
    else if (Math.abs(t.x) < 46 && t.z > -91 && t.z < 72) {
      drift(t.x, t.z, Math.min(4.66, 0.427 * t.h), 17, 2.81)
      drift(t.x + 1.46 * r() - 0.71, t.z + 1.66 * r() - 0.91, 2.1, 6, 3.06)
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 27; i++) {
      const z = 38.12 - 3.41 * i + r() * 2.3
      drift(s * (9.1 + 2.18 * r()), z, 1.28 + r(), 11, 1.78)
      drift(s * (17.68 + 1.79 * r()), z, 2.39, 9, 2.06)
    }
    for (let i = 0; i < 45; i++) {
      const x = 136.72 + i * 0.47
      for (let k = 0; k < 5; k++)
        place(
          k === 0 ? grasses : weeds,
          x + r() * 0.55,
          islandGrade(x - 178, 2.9),
          fountainZ + s * (2.49 + r() * 1.44),
          k === 0 ? 1.29 : 2.23,
        )
    }
  }
  for (const { x, z } of plantersByPath) {
    for (let i = 0; i < 8; i++) {
      const px = x + (r() - 0.5) * 0.21,
        pz = z - 1 + i * 0.279
      place(
        i % 4 === 1 ? grasses : ferns,
        px,
        0.233,
        pz,
        (i % 4 === 1 ? 1.57 : 1.144) * (0.84 + r() * 0.39),
      )
    }
  }
  // Gather a prefix for the eye and keep a cheap shadow-only suffix.
  // The old 25 m cells brought entire banks of ferns into view whenever
  // just their bounding sphere crossed the edge of the frame.
  const batches = [...ferns, ...weeds, ...grasses].map(({ k, mat, packed }) => {
    const data = new Float32Array(packed),
      n = data.length / 20
    const near = visibleInstances(root, plants[k], mat, n)
    const far = visibleInstances(root, plants[k + '_far'], mat, n)
    near.mesh.castShadow = far.mesh.castShadow = true
    const detail = new Uint8Array(n)
    let direct = 0,
      total = 0
    far.mesh.onBeforeRender = () => {
      far.mesh.count = direct
    }
    far.mesh.onAfterRender = () => {
      far.mesh.count = total
    }
    const bounds = new T.Sphere()
    return (view: T.Frustum, eye: T.Vector3, focal: number) => {
      direct = 0
      for (let i = 0, j = 0; i < data.length; i += 20, j++) {
        const scale = data[i + 19]
        bounds.center.set(data[i + 12], data[i + 13] + scale * 0.14, data[i + 14])
        bounds.radius = scale * 0.7
        const squared = eye.distanceToSquared(bounds.center)
        if (squared > (focal * 0.144) ** 2) {
          detail[j] = 0
          continue
        }
        if (!view.intersectsSphere(bounds)) {
          detail[j] = squared < 86 ** 2 ? 3 : 0
          continue
        }
        const range = focal * scale * (detail[j] === 2 ? 0.015 : 0.0125)
        if (squared < range * range) {
          detail[j] = 2
          near.append(data, i)
        } else {
          detail[j] = 1
          far.append(data, i)
          direct++
        }
      }
      for (let j = 0; j < n; j++) if (detail[j] === 3) far.append(data, j * 20)
      near.commit()
      far.commit()
      total = far.mesh.count
    }
  })
  return (t: number, view: SceneView) => {
    weather.value = t
    if (view.changed) for (const batch of batches) batch(view.frustum, view.eye, view.focal)
  }
}
