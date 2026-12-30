import { shaderTextures } from '../rendering/passes'
import { plantsForScene } from './plantAsset'
import { understory } from './understory'
import { soil } from './lawn'
import type { Daylight } from './daylight'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { asset } from '../scene/paths'
import { loadBake, type Bake } from '../lighting/transport'
import { parkPlan } from './parkPlan'
import { type Quality } from '../quality'
import { mesh, Batch, group } from './kit'
import { random, tau, fountainZ, sideWalk } from './plan'
import {
  gradeAt,
  districtBed,
  groundAt,
  eastings,
  northings,
  joints,
  walkBack,
  walkFront,
  walkCount,
  walkHalf,
  pitch,
  pathHeight,
  plinthDistanceSq,
  islandGrade,
} from './grade'

function loadMaps() {
  const loader = new T.TextureLoader()
  const requests: Promise<void>[] = []
  function read(file: string, swatch: string, srgb = false) {
    // A neutral 1px fallback keeps a delayed texture from becoming a black
    // surface. All meshes share each texture including its mip chain.
    const tmp = document.createElement('canvas')
    tmp.width = tmp.height = 1
    const c = tmp.getContext('2d')!
    c.fillStyle = swatch
    c.fillRect(0, 0, 1, 1)
    const t = new T.Texture(tmp)
    if (srgb) t.colorSpace = T.SRGBColorSpace
    t.wrapS = t.wrapT = T.RepeatWrapping
    // Edge-on alpha cards are a subpixel coverage mask. Reserve long
    // anisotropic footprints for paving, lettering and lawn albedo.
    t.anisotropy = /leaves|fern|shrub|jacaranda|grass_medium/.test(file)
      ? 2
      : /normal|nor_gl|lawn-ao/.test(file)
        ? 4
        : 8
    requests.push(
      loader
        .loadAsync(asset('/rama/' + file + '.webp'))
        .then((source) => {
          t.source = source.source
          t.needsUpdate = true
        })
        .catch((error) => {
          t.needsUpdate = true
          console.warn('Park material unavailable', file, error)
        }),
    )
    return t
  }
  const turf = read('lawn', '#70824d', true),
    normal = read('lawn-normal', '#8080ff'),
    occlusion = read('lawn-ao', '#ffffff')
  const slab = read('pavers', '#998f7f', true),
    relief = read('pavers-normal', '#8080ff'),
    arm = read('pavers-arm', '#ffff00')
  const marble = read('park/marble_rock_01-Diffuse', '#c8bcab', true)
  const stria = read('park/marble_rock_01-nor_gl', '#8080ff')
  const pits = read('park/rough_concrete-nor_gl', '#8080ff')
  const moss = read('park/leafy_grass-Diffuse', '#526935', true)
  const mossN = read('park/leafy_grass-nor_gl', '#8080ff')
  const bark = read('park/japanese_zelkova_bark-Diffuse', '#634636', true)
  const barkN = read('park/japanese_zelkova_bark-nor_gl', '#8080ff')
  const foliage = read('park/jacaranda', '#7f8453', true)
  const coverage = read('park/jacaranda-alpha', '#ffffff')
  const leafPair = (diff: string, mask: string) => ({
    map: read('park/' + diff, '#72914b', true),
    alphaMap: read('park/' + mask, '#ffffff'),
  })
  const broad = leafPair('tree_small_02-leaves_diff', 'tree_small_02-leaves_alpha')
  const leaf = leafPair('island_tree_02-leaves_diff', 'island_tree_02-leaves_alpha')
  const fern = leafPair('fern_02-Diffuse', 'fern_02-Alpha')
  const tuft = leafPair('grass_medium_02-Diffuse', 'grass_medium_02-Alpha')
  const shrub = leafPair('shrub_03-Diffuse', 'shrub_03-Alpha')
  const jacaranda = { map: foliage, alphaMap: coverage }
  const ashBark = read('park/trunk_diff', '#725441', true),
    ashNormal = read('park/trunk_nor_gl', '#8080ff')
  const plants: Record<string, T.BufferGeometry> = {}
  requests.push(
    plantsForScene().then((source) => {
      Object.assign(plants, source)
    }),
  )
  let light: Bake | undefined
  requests.push(
    loadBake(parkPlan(), '/rama/park.rgi').then((bake) => {
      light = bake
    }),
  )
  return {
    turf,
    normal,
    occlusion,
    slab,
    relief,
    arm,
    marble,
    stria,
    pits,
    moss,
    mossN,
    bark,
    barkN,
    broad,
    leaf,
    fern,
    tuft,
    shrub,
    jacaranda,
    plants,
    ashBark,
    ashNormal,
    ready: Promise.all(requests).catch((error) => {
      cache = undefined
      throw error
    }),
    get light() {
      return light
    },
  }
}
let cache: ReturnType<typeof loadMaps> | undefined
export function parkMaps() {
  return (cache ??= loadMaps())
}

function grassMaterial() {
  const { turf, normal, occlusion, moss, mossN } = parkMaps()
  const mat = new T.MeshStandardMaterial({
    map: turf,
    normalMap: normal,
    normalScale: new T.Vector2(0.44, 0.44),
    aoMap: occlusion,
    aoMapIntensity: 0.55,
    roughness: 0.94,
    vertexColors: true,
  })
  shaderTextures(mat, moss, mossN)
  mat.onBeforeCompile = (s) => {
    s.uniforms.litter = { value: moss }
    s.uniforms.litterN = { value: mossN }
    s.vertexShader =
      'varying vec3 turfP;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nturfP=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    s.fragmentShader =
      'varying vec3 turfP;uniform sampler2D litter,litterN;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
       #include <map_fragment>
       vec2 leafUV=mat2(.854,.52,-.52,.854)*turfP.xz*.45;
       vec3 loam=texture2D(litter,leafUV).rgb;
       float variation=sin(turfP.x*1.13+turfP.z*.43)*cos(turfP.z*.79-turfP.x*.86);
       float heavy=1.-smoothstep(.1,1.52,abs(turfP.x+.15*variation));
       float cover=(.17+.13*variation+.21*smoothstep(6.,16.,abs(turfP.x)))*(1.-.71*heavy);
       diffuseColor.rgb=mix(diffuseColor.rgb,loam*vec3(.92,.81,.93),cover);
       vec3 tile=texture2D(map,leafUV*1.37 + vec2(.17,.64)).rgb;
       diffuseColor.rgb=mix(diffuseColor.rgb,tile*vec3(.94,1.18,.67),.28);
       diffuseColor.rgb*=mix(vec3(.65,.63,.50),vec3(.79,.66,.51),heavy);
       float lawnRange=distance(turfP,cameraPosition);
       float shortGrass=smoothstep(3.,9.,lawnRange);
       diffuseColor.rgb*=mix(vec3(.79,.82,.87),vec3(.39,.56,.55),shortGrass);
       // Distant ground retains the value of the clumps as the last ribbons thin out.
       diffuseColor.rgb*=.86+.28*smoothstep(.034,.17,loam.g);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
       #include <normal_fragment_maps>
       vec3 leafN=texture2D(litterN,leafUV).rgb*2.-1.;
       normal=normalize(normal+mat3(viewMatrix)*vec3(leafN.x,.0,leafN.y)*cover*.58);
    `,
        )
  }
  return mat
}

function footingShade(squaredDistance: number) {
  return 1 - 0.78 * Math.exp(-19 * squaredDistance)
}

export function turfGeometry() {
  const geometry = new T.PlaneGeometry(1, 1, eastings.length - 1, northings.length - 1)
  const { position, uv } = geometry.attributes
  const tint = new Float32Array(position.count * 3)
  northings.forEach((z, j) =>
    eastings.forEach((x, i) => {
      const k = i + j * eastings.length,
        y = gradeAt(x, z)
      position.setXYZ(k, x, y, z)
      uv.setXY(k, x / 1.4, -z / 1.4)
      const edge = 1 - T.MathUtils.smoothstep(Math.abs(Math.abs(x) - sideWalk), 1.37, 1.86)
      const sun =
        0.96 +
        0.081 * Math.sin(x * 1.18 + 0.24 * z) +
        0.072 * Math.cos(z * 0.65 - x * 0.94) +
        0.056 * Math.cos(z * 0.4 + x * 2.4)
      const dry = 0.5 + 0.23 * Math.sin(x * 0.89 - z * 0.15) + 0.27 * Math.cos(z * 0.49 + x * 0.35)
      const worn =
        (1 - T.MathUtils.smoothstep(Math.abs(x), 0.31, 1.98)) * T.MathUtils.smoothstep(z, -18, 6)
      const moisture = soil(x, z)
      const ao = footingShade(plinthDistanceSq(x, z)) * sun * (1 - 0.49 * edge) * (0.68 + 0.56 * moisture)
      tint[k * 3] = ao * (1.09 + dry * 0.19 + worn * 0.16 - 0.39 * moisture)
      tint[k * 3 + 1] = ao * (1.25 + 0.17 * moisture - worn * 0.088)
      tint[k * 3 + 2] = ao * (0.89 - 0.22 * dry + 0.24 * edge)
    }),
  )
  geometry.setAttribute('color', new T.BufferAttribute(tint, 3))
  geometry.computeVertexNormals()
  return geometry
}

export function islandGeometry() {
  const g = new T.RingGeometry(0, 59, 224, 45)
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = -position.getY(i) * 0.52
    position.setXYZ(i, x, islandGrade(x, z), z)
    uv.setXY(i, x / 1.4, -z / 1.4)
  }
  g.computeVertexNormals()
  return g
}

export function turf(root: T.Group) {
  const grass = grassMaterial()
  const beds = mesh(root, turfGeometry(), grass)
  beds.name = 'Central park • planted grades'
  beds.receiveShadow = beds.castShadow = true
  const outlying = grassMaterial()
  outlying.vertexColors = false
  // Keep the large planar surrounds out of the detailed bed's bounds so
  // a camera looking the other way on the island can cull the entire mesh.
  const areas = [
    [-513, 0, 934, 1896],
    [0, -530, 92, 836],
    [0, 525, 92, 846],
    [645, 0, 670, 1896],
    [178, -578, 264, 740],
    [178, 550, 264, 796],
  ]
  for (const [x, z, w, d] of areas) {
    const g = new T.PlaneGeometry(w, d, Math.ceil(w / 12), 1).rotateX(-Math.PI / 2)
    const { uv, position: p } = g.attributes
    for (let i = 0; i < p.count; i++) {
      p.setY(i, districtBed(x + p.getX(i)))
      uv.setXY(i, (x + p.getX(i)) / 1.4, -(z + p.getZ(i)) / 1.4)
    }
    g.computeVertexNormals()
    mesh(root, g, outlying, x, 0, z).receiveShadow = true
  }
  // Bank behind the coping, including the strip below the water surface.
  const banks = new Batch()
  for (const s of [-1, 1]) {
    banks.add(178 + 132 * s, -0.82, -28, 0.38, 1.6, 360, 0x736e62)
    banks.add(178, -0.82, -28 + 180 * s, 264, 1.6, 0.38, 0x736e62)
  }
  banks.build(root, true)
  // A planar contact decal disappears into slopes. Bake the soft falloff of
  // each trunk onto just its neighbouring vertices when planting the grove.
  function shadeTree(x: number, z: number, radius: number) {
    const colors = beds.geometry.attributes.color
    for (let j = 0; j < northings.length; j++) {
      const dz = (northings[j] - z) / radius
      if (Math.abs(dz) > 1) continue
      for (let i = 0; i < eastings.length; i++) {
        const dx = (eastings[i] - x) / radius,
          r2 = dx * dx + dz * dz
        if (r2 >= 1) continue
        const k = j * eastings.length + i
        const f = 1 - 0.76 * (1 - r2) ** 3
        colors.setXYZ(k, colors.getX(k) * f, colors.getY(k) * f, colors.getZ(k) * f)
      }
    }
  }
  return { grass: outlying, shadeTree }
}

function pavingMaterial() {
  const { slab, relief, arm } = parkMaps()
  const mat = new T.MeshStandardMaterial({
    map: slab,
    normalMap: relief,
    normalScale: new T.Vector2(0.47, 0.47),
    roughnessMap: arm,
    roughness: 0.762,
    aoMap: arm,
    aoMapIntensity: 0.45,
    vertexColors: true,
    metalness: 0.025,
    envMapIntensity: 0.63,
  })
  // Keep mineral variation, with a lighter honed finish than raw concrete.
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      'diffuseColor.rgb*=mix(vec3(.58,.56,.51),texture2D(map,vMapUv).rgb,.54);',
    )
  }
  return mat
}

// Slightly cupped with a tapered base and a notch at the lip. Shares one
// silhouette between the flowers at the verge and petals on the pavement.
export function petalShape() {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        -1, 0.12, 0, -0.45, 0.13, 0.54, 0.28, 0.27, 0.92, 0.84, 0.41, 0.67, 0.96, 0.14, 0.1, 1, 0.29,
        -0.36, 0.65, 0.41, -0.86, 0.02, 0.14, -0.83, -0.64, 0.08, -0.34, 0.12, 0, 0,
      ],
      3,
    ),
  )
  const colors = []
  for (const f of [0.41, 0.64, 0.92, 1, 0.94, 1, 0.96, 0.82, 0.58, 0.8]) colors.push(f, f, f)
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(Array.from({ length: 9 }, (_, i) => [i, (i + 1) % 9, 9]).flat())
  g.computeVertexNormals()
  return new Batch(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
}

// The cap, a 9 mm bevel, and the darker cut edge are separate faces.
// Longitudinal joints are staggered, with the central crown draining outward.
export function promenade(root: T.Group) {
  const p: number[] = [],
    uv: number[] = [],
    colors: number[] = []
  const r = random(401)
  const stone = new T.Color()
  const scatter = petalShape(),
    fall = random(1122)
  function slab(x0: number, x1: number, z0: number, z1: number, top?: number, offset = 0) {
    const shiftX = r(),
      shiftZ = r(),
      turn = r() * tau
    const c = Math.cos(turn),
      s = Math.sin(turn)
    const settle = (r() - 0.5) * 0.0028
    stone.setHSL(0.08 + r() * 0.047, 0.061 + r() * 0.074, 0.829 + r() * 0.139)
    const put = (x: number, z: number, dy: number, ao: number) => {
      p.push(x + offset, (top ?? pathHeight(x)) + settle + dy, z)
      uv.push(shiftX + (c * x + s * z) / 2, shiftZ + (s * x - c * z) / 2)
      colors.push(stone.r * ao, stone.g * ao, stone.b * ao)
    }
    const corners = (d: number) => [
      [x0 + d, z0 + d],
      [x0 + d, z1 - d],
      [x1 - d, z1 - d],
      [x1 - d, z0 + d],
    ]
    const cap = corners(0.009),
      base = corners(0)
    const detailed = top === undefined || top > 0.07
    const core = detailed ? corners(0.045) : cap
    if (top === undefined && z1 > 10 && z0 < 36 && (x0 < -0.6 || x1 > 0.6)) {
      const side = x0 < -0.6 ? -1 : 1
      const start = side < 0 ? x0 + 0.05 : x1 - 0.05
      // Petals lodge at the drain in small windrows. Rest them on the
      // actual cap between its two interpolated edge heights.
      const count = 2 + fall() ** 2 * 9
      for (let k = 0; k < count; k++) {
        const x = start - side * (x1 - x0 - 0.11) * fall() ** 3,
          z = z0 + 0.052 + (z1 - z0 - 0.104) * fall()
        const y = T.MathUtils.lerp(
          pathHeight(core[0][0]),
          pathHeight(core[2][0]),
          (x - core[0][0]) / (x1 - x0 - 0.09),
        )
        const length = 0.007 + fall() * 0.011
        scatter.add(
          x + offset,
          y + settle + 0.0009,
          z,
          length,
          0.006,
          0.69 * length,
          [0xd2a178, 0xf9d6c3, 0xe8bdb5][k % 3],
          fall() * tau,
        )
      }
    }
    for (const i of [0, 1, 2, 0, 2, 3]) put(core[i][0], core[i][1], 0, 1)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      if (detailed)
        for (const k of [j, i, -i - 1, j, -i - 1, -j - 1]) {
          const corner = k >= 0 ? core[k] : cap[-k - 1]
          put(corner[0], corner[1], 0, k >= 0 ? 1 : 0.84)
        }
      for (const layer of detailed ? [0, 1] : [0]) {
        const a = layer ? base : cap,
          h = layer ? -0.009 : 0,
          f = layer ? -0.071 : -0.009
        for (const k of [j, i, -i - 1, j, -i - 1, -j - 1]) {
          const corner = k >= 0 ? a[k] : base[-k - 1]
          put(corner[0], corner[1], k >= 0 ? h : f, k >= 0 ? (layer ? 0.49 : 0.87) : layer ? 0.11 : 0.42)
        }
      }
    }
  }
  for (let i = 0; i < walkCount; i++) {
    const row = joints(i)
    const z = walkFront - i * pitch
    for (let j = 1; j < row.length; j++)
      for (const offset of [-sideWalk, sideWalk])
        slab(row[j - 1] + 0.004, row[j] - 0.004, z - pitch + 0.004, z - 0.004, undefined, offset)
  }
  // Keep the three transversal paths continuous, splitting the side
  // aisles where they meet. No overlapping faces below the crossings.
  const mortar = new Batch()
  function course(x: number, z: number, w: number, d: number, nx: number, nz: number, y: number) {
    const width = w / nx,
      depth = d / nz
    if (y < 0.07) mortar.add(x, y - 0.036, z, w, 0.036, d, 0x4e5149)
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const a = x - 0.5 * w + i * width,
          b = z - 0.5 * d + j * depth
        slab(a + 0.005, a + width - 0.005, b + 0.005, b + depth - 0.005, y)
      }
  }
  for (const side of [-1, 1]) {
    course(-3.5, 41 * side, 99, 3.1, 64, 2, 0.04)
    course(27.82 * side, fountainZ, 36.16, 4.21, 24, 3, 0.046)
    for (const [start, stop] of [
      [-183, -42.55],
      [-39.45, -30.105],
      [42.55, 160],
    ]) {
      course(
        14.75 * side,
        (start + stop) / 2,
        2.64,
        stop - start,
        2,
        Math.ceil((stop - start) / 1.6),
        0.036,
      )
    }
  }
  course(0, -113.275, 5.54, 141.45, 3, 92, 0.038)
  course(142.48, -28, 50.4, 4.126, 32, 3, 0.088)
  // Fan-cut stone closes the walk around the basin, including the short
  // approach from the north. A dark rebated edge separates the two courses.
  for (let i = 0; i < 80; i++) {
    const a0 = (i * tau) / 80 + 0.0008,
      a1 = ((i + 1) * tau) / 80 - 0.0008
    const tone = 0.68 + r() * 0.22
    const point = (angle: number, radius: number, y: number, light: number) => {
      const x = radius * Math.cos(angle),
        z = radius * Math.sin(angle)
      p.push(x, y, fountainZ + z)
      uv.push(x / 2, z / 2)
      colors.push(tone * light, tone * light * 0.945, tone * light * 0.8)
    }
    const profile = [
      [9.97, 0.069, 0.51],
      [10.26, 0.069, 0.91],
      [10.28, 0.061, 0.52],
      [10.31, 0.068, 1],
      [11.54, 0.068, 1],
      [11.57, 0.05, 0.66],
      [11.57, 0, 0.34],
    ]
    for (let j = 1; j < profile.length; j++) {
      for (const [angle, k] of [
        [a0, j - 1],
        [a1, j - 1],
        [a0, j],
        [a0, j],
        [a1, j - 1],
        [a1, j],
      ]) {
        const [radius, y, shade] = profile[k]
        point(angle, radius, y, shade)
      }
    }
  }
  // The island's elliptical loop uses the same material in metres. Four
  // cuts along each slab follow the curve without a stepped outer edge.
  for (let i = 0; i < 164; i++) {
    const tone = 0.83 + r() * 0.28
    const start = ((i + 0.006) * tau) / 164,
      step = (0.988 * tau) / 164 / 4
    const point = (a: number, radius: number, shade: number) => {
      const x = 178 + radius * Math.cos(a),
        z = fountainZ + radius * 0.52 * Math.sin(a)
      const h = radius < 54.1 || radius > 57 ? 0.015 : 0.037
      p.push(x, h, z)
      uv.push(x / 2, -z / 2)
      colors.push(tone * shade, tone * shade * 0.946, tone * shade * 0.78)
    }
    for (let j = 0; j < 4; j++) {
      const left = start + j * step,
        right = left + step
      for (const [r0, r1, f] of [
        [54.04, 54.1, 0.5],
        [54.1, 57, 1],
        [57, 57.06, 0.5],
      ]) {
        point(left, r0, f)
        point(right, r0, f)
        point(left, r1, f)
        point(left, r1, f)
        point(right, r0, f)
        point(right, r1, f)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const path = mesh(root, geo, pavingMaterial())
  scatter.build(root, true)
  path.receiveShadow = true
  path.castShadow = true
  for (const x of [-sideWalk, sideWalk])
    mortar.add(x, 0.005, (walkFront + walkBack) / 2, walkHalf * 2, 0.026, walkFront - walkBack, 0x353936)
  // Recessed steel gutter with real voids between cross pieces.
  const grateMat = new T.MeshStandardMaterial({
    metalness: 0.55,
    roughness: 0.42,
    normalMap: parkMaps().relief,
    normalScale: new T.Vector2(0.19, 0.19),
  })
  const edge = new Batch(undefined, grateMat)
  const cap = new Batch(
    new RoundedBoxGeometry(0.119, 0.019, pitch - 0.005, 1, 0.0035),
    new T.MeshStandardMaterial({
      map: parkMaps().slab,
      normalMap: parkMaps().relief,
      normalScale: new T.Vector2(0.24, 0.24),
      roughness: 0.49,
      metalness: 0.42,
    }),
  )
  const studs = new Batch(new T.CylinderGeometry(1, 1, 1, 9))
  for (const axis of [-sideWalk, sideWalk])
    for (const side of [-1, 1]) {
      const length = walkFront - walkBack
      const z = (walkFront + walkBack) * 0.5
      mortar.add(axis + side * 1.273, 0.003, z, 0.184, 0.024, length, 0x141e1b)
      edge.add(axis + side * 1.197, 0.013, z, 0.046, 0.057, length, 0x807458)
      edge.add(axis + side * 1.398, 0.061, z, 0.121, 0.15, length, 0x656556)
      edge.add(axis + side * 1.356, 0.11, z, 0.045, 0.046, length, 0xaa865e)
      edge.add(axis + side * 1.339, 0.067, z, 0.006, 0.007, length, 0xbe956d)
      for (let i = 0; i < walkCount; i++) {
        const start = walkBack + i * pitch
        for (let j = 0; j < 9; j++) {
          edge.add(
            axis + side * 1.278,
            0.031,
            start + (pitch * (j + 0.5)) / 9,
            0.12,
            0.017,
            0.035,
            0x677070,
          )
        }
        cap.add(axis + side * 1.392, 0.131, start + pitch * 0.5, 1, 1, 1, i % 3 ? 0xd7c0a4 : 0xcebc9e)
        for (const end of [0.05, pitch - 0.05]) {
          studs.add(axis + side * 1.397, 0.141, start + end, 0.011, 0.002, 0.011, 0x39382f)
          studs.add(axis + side * 1.397, 0.142, start + end, 0.0065, 0.002, 0.0065, 0xb29367)
        }
      }
    }
  cap.build(root, true)
  edge.build(root, true)
  const fasteners = studs.buildTiles(root, 16, true)
  for (const piece of fasteners) {
    piece.computeBoundingSphere()
    const count = piece.count
    piece.onBeforeRender = (renderer, _scene, camera) => {
      const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height
      const d = piece.boundingSphere!.distanceToPoint(camera.position)
      piece.count = 0.011 * h * camera.projectionMatrix.elements[5] > d * 0.53 ? count : 0
    }
  }
  mortar.build(root, true)
}

export function meadow(root: T.Group, quality: Quality) {
  const beds = group(root)
  const grass = understory(root, quality)
  wildflowers(beds)
  return (
    t: number,
    eye: T.Vector3,
    day: Daylight,
    prints?: T.Vector4[],
    view?: T.Frustum,
    changed = true,
  ) => {
    beds.visible = Math.abs(eye.x) < 27 && eye.z > -18 && eye.z < 55 && eye.y < 15
    grass(t, eye, day, prints, view, changed)
  }
}

function wildflowers(root: T.Group) {
  const r = random(682)
  const lit = new T.MeshLambertMaterial({ emissive: 0x252a08 })
  const shoots = new Batch(new T.CylinderGeometry(0.0011, 0.0018, 1, 4, 1, true), lit)
  const petals = petalShape()
  const leaf = new Batch(new T.OctahedronGeometry(1, 0), lit)
  const bud = new Batch(new T.IcosahedronGeometry(1, 0))
  for (const side of [-1, 1])
    for (let n = 0; n < 26; n++) {
      const x0 = n < 5 ? 1.53 + 0.67 * r() : 1.94 + 7.45 * r()
      const z0 = n < 5 ? 31.83 + n * 0.65 : 28.15 - 32 * r()
      const count = 4 + r() * 7
      for (let i = 0; i < count; i++) {
        const x = (x0 + 0.45 * (r() - 0.5)) * side,
          z = z0 + 0.71 * (r() - 0.5)
        if (plinthDistanceSq(x, z) < 0.031) continue
        const y = groundAt(x, z),
          h = 0.056 + 0.071 * r() + (n % 4 === 1 ? 0.065 : 0)
        const tilt = (r() - 0.5) * 0.54,
          offset = Math.sin(tilt) * h
        const top = y + h * Math.cos(tilt)
        shoots.add(x - offset * 0.5, (y + top) * 0.5, z, 1, h, 1, 0x9bac47, 0, tilt)
        const yaw = r() * tau
        for (let j = 0; j < 5; j++) {
          const a = yaw + j * 2.4,
            f = 0.19 + j * 0.086,
            w = 0.018 + r() * 0.013
          const X = w * Math.cos(a),
            Z = -w * Math.sin(a)
          const dy = w * 0.9
          leaf.add(
            x - offset * f + X,
            y + (top - y) * f + dy,
            z + Z,
            Math.hypot(w, dy),
            0.0017,
            0.006 + r() * 0.004,
            r() < 0.5 ? 0x94b249 : 0x79943b,
            a,
            Math.atan2(dy, w) * Math.cos(a),
            Math.atan2(dy, w) * Math.sin(a),
          )
        }
        if (n % 4 === 1) {
          for (let j = 0; j < 11; j++) {
            const d = 0.0044 * (1 - j * 0.07),
              t = 0.057 - j * 0.0057
            bud.add(
              x - offset + t * Math.tan(tilt) + d * Math.cos(j * 2.4),
              top - t,
              z + d * Math.sin(j * 2.4),
              0.008 - j * 0.0004,
              0.006,
              0.006,
              [0x9379ad, 0xb6abde, 0xb79ccc][j % 3],
            )
          }
        } else {
          const size = 0.009 + r() * 0.006,
            slope = (r() - 0.5) * 0.89
          for (let j = 0; j < 9; j++) {
            const a = yaw + (tau * j) / 9
            const X = size * Math.cos(a)
            petals.add(
              x - offset + X * Math.cos(slope),
              top + X * Math.sin(slope),
              z - size * Math.sin(a),
              size * (0.88 + r() * 0.38),
              0.006,
              0.0055,
              j % 2 ? 0xfff5ef : 0xedeadd,
              a,
              slope,
            )
          }
          bud.add(x - offset, top + 0.002, z, size * 0.56, 0.004, size * 0.56, 0xf9b230, 0, slope)
        }
      }
    }
  for (const batch of [shoots, petals, leaf, bud]) batch.build(root, true)
}
