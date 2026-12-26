import * as T from 'three'
import { Parts, tau, type V } from '../parts'
import { skins } from '../structure'
import { paint as c, stencil } from './finish'
import { tube } from './form'
import { crewDoor } from './layout'

// Local-space yarn, with the weave fading out before the cloth becomes subpixel.
function weave(color: number, roughness: number) {
  const m = new T.MeshStandardMaterial({ color, roughness, metalness: 0.06 })
  m.onBeforeCompile = (shader) => {
    const varying = 'varying vec3 strand;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nstrand=position;',
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec2 uvS=vec2(strand.x+.36*strand.z,strand.y-.79*strand.z);
    vec2 unitS=uvS*vec2(126.,114.);
    float weaveS=sin(6.2831853*unitS.x)*cos(6.2831853*unitS.y);
    float noiseS=fract(sin(dot(floor(uvS*750.),vec2(11.16,82.85)))*1385.7);
    float strengthS=1.-smoothstep(.16,.81,length(fwidth(unitS)));
    float biasS=sin(uvS.y*97.+3.*sin(17.*uvS.x));
    diffuseColor.rgb*=.985+.045*biasS+strengthS*(.22*weaveS+.24*(noiseS-.5));
   `,
      )
  }
  m.side = T.DoubleSide
  skins.add(m)
  return m
}
const textile = weave(0x3c4a57, 0.84),
  tape = weave(0xc36b27, 0.76)
const rubber = new T.MeshStandardMaterial({ color: 0x111921, roughness: 0.68 })
const frame = new T.MeshStandardMaterial({
  color: 0x69747b,
  roughness: 0.36,
  metalness: 0.72,
})
skins.add(rubber)
skins.add(frame)
const panel = new T.MeshStandardMaterial({
  color: 0x414e54,
  roughness: 0.59,
  metalness: 0.44,
})
const brass = new T.MeshStandardMaterial({
  color: 0xbf9161,
  roughness: 0.39,
  metalness: 0.69,
})
const edging = new T.MeshStandardMaterial({ color: 0x6e3820, roughness: 0.79 })
const thread = new T.MeshStandardMaterial({ color: 0xffc480, roughness: 0.88 })
const safety = new T.MeshStandardMaterial({
  color: 0xa33424,
  roughness: 0.51,
  metalness: 0.33,
})
for (const mat of [panel, brass, edging, thread, safety]) skins.add(mat)

// Radiused, tapered cross sections. Y is height above the vehicle origin.
type Section = [y: number, width: number, depth: number, z: number]
function pad(p: Parts, mat: T.Material, x: number, profile: Section[]) {
  const verts: number[] = [],
    indices: number[] = []
  const n = 20
  const soft = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), 0.57)
  for (let i = 0; i < profile.length; i++) {
    const [h, w, d, z] = profile[i]
    for (let j = 0; j < n; j++) {
      const a = (tau * j) / n
      verts.push(x + soft(Math.sin(a)) * w, h, z + soft(Math.cos(a)) * d)
      const k = i * n + j,
        l = i * n + ((j + 1) % n)
      if (i) indices.push(k - n, l - n, k, k, l - n, l)
    }
  }
  for (let j = 1; j < n - 1; j++) {
    const k = n * (profile.length - 1)
    indices.push(0, j + 1, j, k, k + j, k + j + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  p.add(geo, mat, [0, 0, 0])
}
function strap(p: Parts, pts: V[], width: number) {
  const curve = new T.CatmullRomCurve3(pts.map((v) => new T.Vector3(...v)))
  // Use the continuous ribbon normal, never an x-axis sign flip at the crest
  // of a lap belt. Stitch points are bound to this same surface.
  const n = Math.ceil(curve.getLength() / 0.012)
  const paths = Array.from({ length: n + 1 }, (_, i) => {
    const a = curve.getPointAt(i / n),
      t = curve.getTangentAt(i / n)
    const side = new T.Vector3(t.y, -t.x, 0).normalize()
    return (u: number, depth = 0) => {
      const q = a.clone().addScaledVector(side, u * width)
      q.z -= depth + 0.0035 * (1 - 4 * u * u)
      return q.toArray()
    }
  })
  const pos: number[] = [],
    idx: number[] = []
  for (const [i, point] of paths.entries()) {
    for (let j = 0; j < 5; j++) {
      pos.push(...point((j - 2) / 4))
      const k = i * 5 + j
      if (i && j) idx.push(k - 6, k - 5, k - 1, k - 5, k, k - 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  p.add(geo, tape, [0, 0, 0])
  for (const dir of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      p.strut(edging, paths[i](dir * 0.49), paths[i + 1](dir * 0.49), 0.002, 5)
      if (i % 2 === 0)
        p.strut(
          thread,
          paths[i](dir * 0.406, 0.0016),
          paths[i + 1](dir * 0.406, 0.0016),
          0.00123,
          4,
        )
    }
  }
}
function seat(p: Parts, labels: T.Group, x: number) {
  // Ejection rails, energy absorption cradle, thigh rolls and lumbar saddle.
  p.box(c.armor, [x, 0.225, -14], [0.54, 0.239, 0.664], [0, 0, 0], 0.06)
  p.box(rubber, [x, 0.427, -14.062], [0.828, 0.162, 0.886], [0, 0, 0], 0.075)
  pad(p, rubber, x, [
    [0.476, 0.355, 0.41, -14.11],
    [0.532, 0.405, 0.44, -14.11],
    [0.654, 0.406, 0.418, -14.09],
    [0.679, 0.357, 0.37, -14.086],
  ])
  for (let i = 0; i < 3; i++)
    p.box(
      textile,
      [x, 0.674, -14.402 + i * 0.22],
      [0.58, 0.131, 0.217],
      [0, 0, 0],
      0.052,
    )
  pad(p, frame, x, [
    [0.55, 0.392, 0.128, -13.804],
    [0.786, 0.408, 0.166, -13.798],
    [1.111, 0.316, 0.123, -13.698],
    [1.443, 0.46, 0.121, -13.614],
    [1.636, 0.449, 0.107, -13.607],
    [1.796, 0.313, 0.078, -13.586],
    [1.832, 0.197, 0.061, -13.587],
  ])
  pad(p, rubber, x, [
    [0.719, 0.32, 0.088, -13.89],
    [0.925, 0.292, 0.129, -13.825],
    [1.119, 0.29, 0.112, -13.779],
    [1.497, 0.348, 0.093, -13.731],
    [1.702, 0.266, 0.08, -13.686],
    [1.732, 0.19, 0.069, -13.683],
  ])
  for (let i = 0; i < 6; i++) {
    const h = 0.816 + i * 0.138
    p.box(
      textile,
      [x, h, -13.942 + i * 0.031],
      [0.492 + 0.033 * Math.cos(i * 1.1), 0.151, 0.129],
      [0.17, 0, 0],
      0.047,
    )
  }
  for (const d of [-1, 1]) {
    const wing = x + d * 0.317
    const bolster: Section[] = [
      [0.693, 0.077, 0.121, -13.927],
      [0.853, 0.116, 0.166, -13.865],
      [1.119, 0.086, 0.15, -13.795],
      [1.493, 0.116, 0.132, -13.759],
      [1.599, 0.094, 0.119, -13.727],
      [1.656, 0.044, 0.079, -13.704],
    ]
    pad(p, textile, wing, bolster)
    p.box(
      rubber,
      [wing, 0.681, -14.226],
      [0.174, 0.216, 0.709],
      [0.067, 0, 0],
      0.082,
    )
    for (let i = 1; i < bolster.length; i++) {
      const [y0, , r0, z0] = bolster[i - 1],
        [y1, , r1, z1] = bolster[i]
      p.strut(rubber, [wing, y0, z0 - r0], [wing, y1, z1 - r1], 0.0033, 6)
      const divisions = Math.round((y1 - y0) / 0.018)
      const point = (u: number): V => [
        wing + d * 0.008,
        y0 + (y1 - y0) * u,
        z0 - r0 + (z1 - r1 - z0 + r0) * u - 0.001,
      ]
      for (let k = 0; k < divisions; k++)
        p.strut(
          frame,
          point(k / divisions),
          point((k + 0.55) / divisions),
          0.0015,
          4,
        )
    }
    p.strut(
      frame,
      [x + d * 0.208, 0.276, -14.32],
      [x + d * 0.264, 1.615, -13.54],
      0.044,
    )
    // Pivot and separate padded armrest with a thumb detent.
    const a = x + d * 0.471
    p.strut(
      c.steel,
      [a - 0.055, 0.782, -13.849],
      [a + 0.055, 0.782, -13.849],
      0.099,
      16,
    )
    p.strut(rubber, [a, 0.782, -13.849], [a, 0.92, -14.337], 0.052)
    p.box(frame, [a, 0.938, -14.139], [0.15, 0.078, 0.661], [0, 0, 0], 0.034)
    p.box(rubber, [a, 1.008, -14.158], [0.148, 0.088, 0.573], [0, 0, 0], 0.043)
    p.box(c.red, [a, 0.961, -14.468], [0.052, 0.023, 0.037])
    p.box(c.tile, [a, 0.91, -14.466], [0.084, 0.044, 0.031])
    // Shoulder and lap restraint with two metal adjusters.
    const sx = x + d * 0.196
    p.box(rubber, [sx, 1.661, -13.798], [0.162, 0.103, 0.077], [0, 0, 0], 0.03)
    p.box(frame, [sx, 1.659, -13.834], [0.133, 0.06, 0.022])
    strap(
      p,
      [
        [sx, 1.66, -13.843],
        [sx, 1.561, -13.882],
        [x + d * 0.188, 1.414, -13.931],
        [x + d * 0.158, 1.193, -13.974],
        [x + d * 0.115, 1.011, -14.026],
        [x + d * 0.034, 0.83, -14.098],
      ],
      0.081,
    )
    for (const v of [-1, 1]) {
      p.box(frame, [sx + v * 0.058, 1.659, -13.85], [0.011, 0.047, 0.013])
      p.box(rubber, [sx + v * 0.058, 1.659, -13.858], [0.006, 0.013, 0.006])
      p.box(panel, [a + v * 0.045, 1.012, -14.445], [0.012, 0.021, 0.006])
    }
    const bx = x + d * 0.187
    p.box(
      frame,
      [bx, 1.426, -13.94],
      [0.098, 0.118, 0.028],
      [0.16, 0, 0.108 * d],
      0.009,
    )
    p.box(
      rubber,
      [bx, 1.426, -13.961],
      [0.075, 0.078, 0.011],
      [0.16, 0, 0.108 * d],
    )
    p.box(
      brass,
      [bx, 1.426, -13.97],
      [0.084, 0.024, 0.009],
      [0.16, 0, 0.108 * d],
    )
    for (const side of [-1, 1]) {
      p.box(
        tape,
        [bx - 0.003 * d * side, 1.426 + 0.028 * side, -13.968 + 0.004 * side],
        [0.067, 0.025, 0.007],
        [0.16, 0, 0.108 * d],
      )
      tube(
        p,
        frame,
        bx + 0.033 * side,
        1.426 + 0.003 * d * side,
        -13.979,
        -13.972,
        0.005,
        0.005,
        8,
      )
    }
    strap(
      p,
      [
        [x + d * 0.357, 0.739, -14.161],
        [x + d * 0.285, 0.798, -14.148],
        [x + d * 0.187, 0.823, -14.11],
        [x + d * 0.055, 0.832, -14.099],
      ],
      0.07,
    )
    p.strut(
      frame,
      [x + d * 0.107, 1.677, -13.667],
      [x + d * 0.107, 1.942, -13.613],
      0.023,
    )
    p.box(
      frame,
      [x + d * 0.247, 1.901, -13.685],
      [0.097, 0.241, 0.26],
      [0, d * 0.3, 0],
      0.036,
    )
    p.box(
      rubber,
      [x + d * 0.239, 1.909, -13.741],
      [0.077, 0.22, 0.223],
      [0, d * 0.3, 0],
      0.036,
    )
    p.box(c.phosphor, [x + d * 0.244, 1.938, -13.861], [0.036, 0.008, 0.008])
  }
  const hub = -14.106
  for (const [offset, r, mat] of [
    [0, 0.09, frame],
    [0.008, 0.085, rubber],
    [0.015, 0.075, frame],
    [0.022, 0.067, rubber],
    [0.03, 0.05, safety],
    [0.037, 0.041, safety],
  ] as const)
    tube(p, mat, x, 0.831, hub - offset - 0.01, hub - offset, r, r, 32)
  for (let j = 0; j < 6; j++) {
    const a = (tau * j) / 6
    tube(
      p,
      brass,
      x + 0.061 * Math.sin(a),
      0.831 + 0.061 * Math.cos(a),
      hub - 0.035,
      hub - 0.031,
      0.004,
      0.004,
      8,
    )
  }
  p.box(frame, [x, 0.831, hub - 0.055], [0.064, 0.017, 0.017], [0, 0, 0], 0.005)
  stencil(
    labels,
    'RELEASE',
    0.054,
    0.011,
    [x, 0.852, hub - 0.05],
    [0, Math.PI, 0],
    '#ead8b6',
  )
  p.box(rubber, [x, 1.95, -13.607], [0.476, 0.42, 0.254], [0.136, 0, 0], 0.093)
  p.box(
    textile,
    [x, 1.938, -13.698],
    [0.42, 0.342, 0.174],
    [0.136, 0, 0],
    0.077,
  )
  p.box(panel, [x, 1.949, -13.786], [0.225, 0.087, 0.016], [0.136, 0, 0], 0.007)
  stencil(
    labels,
    x < 0 ? '01   /   CDR' : '02   /   PLT',
    0.191,
    0.053,
    [x, 1.95, -13.8],
    [0.136, Math.PI, 0],
    '#d5ded4',
  )
}
export function seats(p: Parts, labels: T.Group): void {
  for (const s of [-1, 1]) seat(p, labels, s * 1.03)
}
export function crewEntry(p: Parts, labels: T.Group) {
  for (const s of [-1, 1]) {
    const leaf = new Parts(),
      door = new T.Group()
    door.name = s < 0 ? 'cockpit left' : 'cockpit right'
    leaf.box(rubber, [s * 0.275, 1.171, -12.724], [0.541, 2.097, 0.069])
    leaf.box(
      panel,
      [s * 0.28, 1.189, -12.762],
      [0.526, 1.963, 0.049],
      [0, 0, 0],
      0.019,
    )
    leaf.box(
      rubber,
      [s * 0.278, 1.098, -12.794],
      [0.468, 0.326, 0.022],
      [0, 0, 0],
      0.01,
    )
    leaf.box(
      frame,
      [s * 0.278, 1.098, -12.805],
      [0.444, 0.293, 0.024],
      [0, 0, 0],
      0.009,
    )
    leaf.box(
      rubber,
      [s * 0.245, 0.593, -12.794],
      [0.339, 0.432, 0.022],
      [0, 0, 0],
      0.01,
    )
    for (let k = 0; k < 9; k++)
      leaf.box(
        panel,
        [s * 0.245, 0.408 + k * 0.044, -12.809],
        [0.304, 0.026, 0.012],
      )
    for (const v of [-1, 1]) {
      for (const w of [-1, 1])
        tube(
          leaf,
          rubber,
          s * 0.278 + v * 0.193,
          1.098 + w * 0.121,
          -12.821,
          -12.817,
          0.008,
          0.008,
          8,
        )
      leaf.box(
        rubber,
        [s * 0.291 + v * 0.151, 1.636, -12.827],
        [0.009, 0.35, 0.008],
      )
    }
    stencil(
      door,
      s > 0 ? 'CREW ONLY' : 'AUTHORIZED',
      0.33,
      0.061,
      [s * 0.278, 1.124, -12.823],
      [0, Math.PI, 0],
      '#d8ddde',
    )
    leaf.box(brass, [s * 0.278, 1.042, -12.825], [0.317, 0.015, 0.008])
    leaf.box(
      rubber,
      [s * 0.291, 1.636, -12.791],
      [0.362, 0.431, 0.03],
      [0, 0, 0],
      0.014,
    )
    leaf.box(c.glass, [s * 0.289, 1.632, -12.81], [0.285, 0.339, 0.017])
    leaf.box(
      rubber,
      [s * 0.478, 0.79, -12.794],
      [0.08, 0.272, 0.031],
      [0, 0, 0],
      0.014,
    )
    leaf.box(
      brass,
      [s * 0.478, 0.79, -12.831],
      [0.035, 0.196, 0.053],
      [0, 0, 0],
      0.014,
    )
    leaf.box(safety, [s * 0.478, 0.738, -12.859], [0.031, 0.043, 0.008])
    // Stair-facing skins stay on their own leaf, inside the gap between
    // pressure seal and jamb. The centre opening is clear at full travel.
    const mid = s * 0.276
    leaf.box(
      c.cream,
      [mid, 1.171, -12.681],
      [0.517, 2.048, 0.021],
      [0, 0, 0],
      0.008,
    )
    leaf.box(panel, [mid, 0.49, -12.668], [0.49, 0.624, 0.009])
    leaf.box(safety, [mid, 0.873, -12.665], [0.519, 0.077, 0.012])
    leaf.box(
      rubber,
      [mid, 1.626, -12.665],
      [0.392, 0.482, 0.015],
      [0, 0, 0],
      0.007,
    )
    leaf.box(
      frame,
      [mid, 1.626, -12.652],
      [0.361, 0.446, 0.012],
      [0, 0, 0],
      0.005,
    )
    leaf.box(c.glass, [mid, 1.626, -12.644], [0.313, 0.392, 0.006])
    for (const j of [-1, 1]) {
      for (const y of [0.963, 1.332, 1.961])
        tube(leaf, frame, mid + j * 0.213, y, -12.671, -12.665, 0.008, 0.008, 8)
      // Two embossed chevrons indicate the direction of travel.
      leaf.box(
        panel,
        [mid, 1.14 + j * 0.038, -12.665],
        [0.121, 0.021, 0.01],
        [0, 0, -s * j * 0.62],
      )
    }
    leaf.box(
      rubber,
      [s * 0.113, 1.132, -12.662],
      [0.096, 0.276, 0.018],
      [0, 0, 0],
      0.008,
    )
    leaf.box(
      brass,
      [s * 0.113, 1.132, -12.65],
      [0.025, 0.215, 0.019],
      [0, 0, 0],
      0.006,
    )
    for (let k = 0; k < 6; k++)
      leaf.box(rubber, [mid, 0.308 + k * 0.057, -12.661], [0.318, 0.018, 0.008])
    door.add(leaf.build('crew door'))
    door.position.z = crewDoor.mountZ
    labels.add(door)
    p.box(
      frame,
      [s * 0.611, 1.205, -12.803],
      [0.09, 2.181, 0.14],
      [0, 0, 0],
      0.03,
    )
    p.box(c.phosphor, [s * 0.607, 1.477, -12.877], [0.016, 1.243, 0.009])
    p.box(
      panel,
      [s * 1.92, 1.066, -13.347],
      [0.146, 1.87, 1.352],
      [0, 0, 0],
      0.07,
    )
    p.box(rubber, [s * 1.814, 1.043, -13.32], [0.08, 1.66, 1.112])
    for (let i = 0; i < 9; i++)
      p.box(
        frame,
        [s * 1.754, 1.562 - i * 0.042, -13.25],
        [0.044, 0.024, 0.711],
      )
    p.box(
      c.graphite,
      [s * 1.356, 2.319, -13.418],
      [0.558, 0.113, 1.24],
      [0.083, 0, 0],
      0.047,
    )
    p.box(
      c.white,
      [s * 1.316, 2.251, -13.413],
      [0.112, 0.022, 0.907],
      [0.083, 0, 0],
    )
  }
  p.box(c.graphite, [0, 2.298, -12.788], [1.24, 0.209, 0.157], [0, 0, 0], 0.04)
  stencil(
    labels,
    '407    /    CREW ACCESS',
    0.882,
    0.113,
    [0, 2.296, -12.873],
    [0, Math.PI, 0],
    '#dcebe8',
  )
  p.box(
    c.armor,
    [0, 2.519, -13.492],
    [3.483, 0.121, 1.545],
    [0.082, 0, 0],
    0.055,
  )
  const fill = new T.PointLight(0xffe5c8, 1.78, 3.25, 2)
  fill.position.set(-0.16, 2.185, -14.354)
  labels.add(fill)
}
