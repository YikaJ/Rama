import * as T from 'three'
import { canvas, mesh, texture } from '../kit'
import { random, tau } from '../plan'
import { bays, clockX, clockZ, clockRadius, seating, tables, gateZ } from './plan'
import type { HallKit, HallMaps } from './build'
import type { Vec } from '../../lighting/layout'
const upright: Vec = [Math.PI / 2, 0, 0]

function label(
  parent: T.Object3D,
  p: Vec,
  width: number,
  height: number,
  text: string,
  sub = '',
  yaw = 0,
  color = '#ffe5ab',
) {
  const c = canvas(1024, Math.max(80, Math.round((1024 * height) / width)))
  const h = c.canvas.height
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.font = '500 ' + Math.floor(h * (sub ? 0.46 : 0.69)) + 'px "Songti SC",Georgia,serif'
  c.fillText(text, 512, h * (sub ? 0.33 : 0.48), 980)
  if (sub) {
    c.font = '500 ' + Math.floor(h * 0.18) + 'px monospace'
    c.fillText(sub, 512, h * 0.81, 940)
  }
  const sign = mesh(
    parent,
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ map: texture(c), transparent: true, depthWrite: false, color: 0xd7d3bd }),
    ...p,
  )
  sign.rotation.y = yaw
  sign.layers.set(1)
  return sign
}
export function architecture(room: T.Group, k: HallKit, maps: HallMaps) {
  const { box, rod, disk, hoop, bead } = k
  const rng = random(7159)
  const rim = 0xcda669
  // Window bronze saddle bars, vents and ceramic sill. A floated inner pane
  // leaves the outdoor trees visible through the smoked perimeter glazing.
  const pane = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { film: { value: maps.plaster.packed } },
    vertexShader: `varying vec2 st;varying vec3 p;
    void main(){st=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;varying vec3 p;uniform sampler2D film;
   void main(){
     vec2 d=min(st,1.-st);
     float edge=1.-smoothstep(.0,.18,min(d.x,d.y));
     float runoff=texture2D(film,vec2(st.x*2.,st.y*.36)).g;
     float dust=texture2D(film,st*vec2(1.,2.)).r;
     float sun=pow(max(0.,1.-length((st-vec2(.62,.86))*vec2(1.,.62))),6.);
     float f=.95+.24*runoff+.36*dust;
     vec3 c=mix(vec3(.26,.415,.46),vec3(2.62,2.56,2.23),smoothstep(.0,.59,st.y));
     gl_FragColor=vec4((c+sun*vec3(3.,2.25,1.42))*f,.28+.28*st.y+.20*edge);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`,
  })
  for (const z of bays) {
    const glass = mesh(room, new T.PlaneGeometry(3.82, 6.68), pane, -9.55, 4.165, z)
    glass.rotation.y = Math.PI / 2
    glass.layers.set(1)
    for (let j = 0; j < 8; j++) {
      box('steel', [-9.374, 1.188 + 0.831 * j, z], [0.06, 0.031, 3.646], 0x2a3e41)
      if (j === 5) continue
      for (const s of [-1, 1]) bead('brass', [-9.304, 1.19 + 0.831 * j, z + s * 1.48], 0.022)
    }
    for (let i = 0; i < 4; i++) {
      const y = 6.894 + i * 0.118
      box('bronze', [-9.31, y, z], [0.19, 0.034, 3.49], 0x685b48, 0, [0.37, 0, 0])
    }
    box('shadow', [-9.301, 0.44, z], [0.055, 0.43, 3.23])
    for (let i = 0; i < 9; i++) box('bronze', [-9.263, 0.26 + i * 0.044, z], [0.046, 0.017, 3.13])
    for (const s of [-1, 1]) box('brass', [-9.096, 0.882, z + 1.69 * s], [0.061, 0.096, 0.082])
    for (let j = 1; j < 9; j++)
      box('timber', [-1.65, 8.592, z - 2 + j * 0.444], [14.96, 0.101, 0.379], j % 3 ? 0xae8156 : 0xb68c61)
    for (const s of [-1, 1]) {
      const x = s < 0 ? -8.961 : 5.6
      box('brass', [x, 4.08, z + 2], [0.058, 7.4, 0.138], 0xb88546)
      rod('bronze', [x, 6.344, z + 2], [x - s * 1.87, 7.99, z + 2], 0.153, 0x73522e, 0.103)
      rod('brass', [x, 6.644, z + 2], [x - s * 1.87, 7.98, z + 2], 0.031, rim)
    }
  }
  // Dark upper reading gallery.
  for (let i = 0; i < 60; i++) {
    const z = -9.35 + 0.268 * i
    rod('bronze', [5.56, 4.59, z], [5.56, 5.51, z], 0.018)
    box('timber', [9.41, 6.597, z], [0.32, 4.01, 0.159], 0x795539)
    if (i % 4 === 0) box('brass', [5.56, 4.73, z], [0.075, 0.41, 0.07])
  }
  for (const y of [4.67, 5.39, 5.54])
    rod('brass', [5.56, y, -9.44], [5.56, y, 7.18], y === 5.54 ? 0.049 : 0.027)
  for (const z of bays) {
    for (let j = 0; j < 7; j++) {
      box('timber', [8.754, 4.78 + 0.496 * j, z], [0.81, 0.069, 3.7])
      for (let a = 0; a < 13; a++) {
        const h = 0.21 + rng() * 0.22
        box(
          'lacquer',
          [8.639, 4.82 + 0.496 * j + h * 0.5, z - 1.64 + 0.264 * a],
          [0.41, h, 0.248],
          rng() > 0.78 ? 0x6e4937 : 0x29423d,
        )
      }
    }
    box('lamp', [7.05, 4.072, z], [0.11, 0.024, 3.5])
    for (const s of [-1, 1]) {
      const pz = z + 0.863 * s
      box('timber', [8.74, 1.61, pz], [0.39, 0.074, 1.7])
      box('brass', [8.51, 1.623, pz], [0.086, 0.035, 1.699])
      for (let j = 0; j < 7; j++) {
        const zz = pz - 0.71 + 0.235 * j
        const h = 0.47 + 0.27 * rng()
        box(
          'paint',
          [8.766, 0.692 + h / 2, zz],
          [0.315, h, 0.214],
          rng() > 0.73 ? 0x755338 : 0x38504e,
          0.014,
        )
        box('brass', [8.599, 0.75 + h * 0.62, zz], [0.017, 0.065, 0.151], 0xb89456)
      }
      for (let j = 0; j < 3; j++) {
        const zz = pz - 0.57 + 0.56 * j
        disk('steel', [8.747, 1.728, zz], 0.21, 0.13)
        disk('paint', [8.747, 2.15, zz], 0.183, 0.757, 0x8d9b87)
        for (const y of [1.868, 2.354, 2.51]) disk('brass', [8.747, y, zz], 0.196, 0.061)
        box('lamp', [8.556, 2.133, zz], [0.025, 0.051, 0.096])
      }
    }
  }
  // Archive lintels and the two bookmatched bronze leaves in the inner wall.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 24; j++)
      box('bronze', [clockX + s * (0.129 + j * 0.085), 1.88, -8.942], [0.021, 3.64, 0.031])
    for (const y of [0.36, 3.57])
      box('brass', [clockX + s * 1.068, y, -8.907], [2.074, 0.037, 0.026], rim)
    box('brass', [clockX + s * 0.202, 1.38, -8.811], [0.042, 0.853, 0.068], rim, 0.016)
    for (const y of [1.036, 1.715])
      rod('brass', [clockX + s * 0.202, y, -8.9], [clockX + s * 0.202, y, -8.8], 0.034)
    for (let j = 0; j < 19; j++)
      box('timber', [s * 6.13, 1.025 + j * 0.05, 7.08], [5.41, 0.034, 0.116], 0xaa794d)
    for (const y of [0.18, 1.4, 3.73]) box('bronze', [s * 3.063, y, 10.07], [0.12, 0.105, 5.57])
    for (let j = 0; j < 6; j++) box('brass', [s * 3.11, 2.576, 7.95 + j * 0.759], [0.046, 2.07, 0.034])
    for (let j = 0; j < 3; j++) {
      const z = 9 + j * 1.176
      box('bronze', [s * 3.128, 2.539, z], [0.104, 0.825, 0.244], 0x866337, 0.025)
      box('brass', [s * 3.068, 2.539, z], [0.023, 0.77, 0.191], 0xccaa65, 0.01)
      for (const y of [2.291, 2.823]) {
        rod('bronze', [s * 3.075, y, z], [s * 2.842, y, z], 0.029)
        disk('brass', [s * 2.842, y, z], 0.094, 0.083)
        hoop('bronze', [s * 2.842, y - 0.028, z], 0.095, 0.006, 0x906f54, upright)
      }
      disk('lamp', [s * 2.842, 2.56, z], 0.066, 0.475, 0xffd192)
      for (const a of [0, 1, 2, 3]) {
        const pos = s * 2.842 + 0.069 * Math.cos(a * 1.571)
        const d = z + 0.069 * Math.sin(a * 1.571)
        rod('bronze', [pos, 2.3, d], [pos, 2.813, d], 0.006)
      }
    }
  }
  for (let i = 0; i < 20; i++) box('timber', [0, 3.826, 7.6 + i * 0.243], [6.17, 0.078, 0.152])
  box('lamp', [0, 3.779, 9.94], [3.59, 0.055, 0.094])
  label(
    room,
    [clockX, 4.63, -9.053],
    5.3,
    0.74,
    '第  三  次  唤  醒',
    'R A M A     /     T H E    T H I R D    A W A K E N I N G',
  )
  // Brass meridian set into the stone, broken at the basin.
  for (const x of [-2.35, 2.35]) {
    for (const dx of [0, 0.076]) box('brass', [x + dx, 0.003, 8.65], [0.021, 0.005, 8.47], rim)
  }
  for (const z of [-7.73, 5.61])
    for (const d of [0, 0.087]) box('brass', [-1.21, 0.002, z + d], [13.74, 0.004, 0.017])
  for (const x of [-8.05, 5.65]) box('brass', [x, 0.002, -0.99], [0.017, 0.004, 13.45])
}

// The meridian clock is the interior counterpart of the park fountain.
// A shallow, dark calibration bath is flush with the top of the paving.
export function clockwork(room: T.Group, k: HallKit) {
  const { box, rod, disk, hoop, bead, add } = k
  const x = clockX,
    z = clockZ,
    h = 2.59
  const blue = 0x18403f,
    gold = 0xe4bd71
  for (const [r, y] of [
    [3.52, 0.006],
    [3.47, 0.005],
    [3.15, 0.005],
    [2.76, 0.006],
  ])
    hoop('brass', [x, y, z], r, 0.011, gold, upright)
  for (let j = 0; j < 180; j++) {
    const a = (j * tau) / 180
    box(
      'brass',
      [x + 3.234 * Math.sin(a), 0.005, z + 3.234 * Math.cos(a)],
      [j % 5 ? 0.017 : 0.034, 0.009, j % 5 ? 0.088 : 0.244],
      gold,
      0,
      [0, a, 0],
    )
  }
  // Hollow ring coping leaves the central water surface unobstructed.
  const coping = new T.LatheGeometry(
    [
      new T.Vector2(2.11, 0.018),
      new T.Vector2(2.11, 0.251),
      new T.Vector2(2.129, 0.271),
      new T.Vector2(2.45, 0.271),
      new T.Vector2(2.49, 0.232),
      new T.Vector2(clockRadius, 0.064),
      new T.Vector2(clockRadius, 0),
    ],
    144,
  )
  add('marble', coping, [x, 0, z], 0xb6ac93)
  for (const r of [2.164, 2.4, 2.465]) hoop('brass', [x, 0.272, z], r, 0.013, gold, upright)
  hoop('bronze', [x, 0.104, z], 2.51, 0.033, gold, upright)
  disk('water', [x, 0.049, z], 2.123, 0.034, 0x194754)
  for (const [r, y, d] of [
    [0.84, 0.11, 0.16],
    [0.73, 0.24, 0.15],
    [0.61, 0.338, 0.12],
    [0.493, 0.599, 0.452],
    [0.632, 0.827, 0.069],
    [0.535, 0.946, 0.164],
    [0.405, 1.305, 0.55],
  ]) {
    disk(r > 0.65 ? 'slate' : 'bronze', [x, y, z], r, d)
    hoop('brass', [x, y + d * 0.45, z], r, 0.015, gold, upright)
  }
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24,
      dx = Math.sin(a),
      dz = Math.cos(a)
    rod('brass', [x + 0.52 * dx, 0.414, z + 0.52 * dz], [x + 0.454 * dx, 1.44, z + 0.454 * dz], 0.023)
  }
  // A layered enamel globe, etched parallels, gilded latitude cage and
  // mechanically plausible trunnions. The body remains clear of the gantry.
  for (let i = -5; i <= 5; i++) {
    const a = (i * Math.PI) / 12
    hoop(
      'brass',
      [x, h + 0.87 * Math.sin(a), z],
      0.876 * Math.cos(a),
      i === 0 ? 0.015 : 0.006,
      gold,
      upright,
    )
  }
  for (let j = 0; j < 10; j++)
    hoop('brass', [x, h, z], 0.88, j % 3 ? 0.006 : 0.013, gold, [0, (j * Math.PI) / 10, 0.0])
  for (const [r, t] of [
    [1.054, -0.35],
    [1.246, 0.4],
    [1.387, 1.14],
    [1.568, 1.45],
  ]) {
    hoop('brass', [x, h, z], r, 0.026, gold, [t, t * 0.48, 0.17])
    hoop('bronze', [x, h, z], r + 0.046, 0.011, gold, [t, t * 0.48, 0.17])
  }
  const yaw = 0.385
  for (const r of [1.875, 1.779, 1.71])
    hoop(r === 1.779 ? 'bronze' : 'brass', [x, h, z], r, r === 1.779 ? 0.072 : 0.021, gold, [0, yaw, 0])
  for (let j = 0; j < 96; j++) {
    const a = (j * tau) / 96
    const u = Math.cos(a) * 1.778
    const px = x + Math.cos(yaw) * u,
      pz = z - Math.sin(yaw) * u
    bead('brass', [px, h + Math.sin(a) * 1.778, pz], j % 8 === 0 ? 0.094 : 0.041, gold)
  }
  for (const s of [-1, 1]) {
    const px = x + s * 1.777 * Math.cos(yaw),
      pz = z - s * 1.777 * Math.sin(yaw)
    rod('bronze', [px, 0.31, pz], [px, h, pz], 0.116, 0x665337, 0.074)
    for (const y of [0.31, 0.54, h - 0.42, h]) disk('brass', [px, y, pz], 0.136, 0.081)
    bead('brass', [px, h, pz], 0.152, gold)
    rod('brass', [px, h, pz], [x, h, z], 0.033)
    rod(
      'brass',
      [px, 0.295, pz],
      [x + s * 2.13 * Math.cos(yaw), 0.295, z - s * 2.13 * Math.sin(yaw)],
      0.064,
    )
  }
  // Fine suspension wires and a double halo catch the lateral light.
  for (const r of [2.35, 3.17]) {
    for (const y of [6.48, 6.588]) hoop('bronze', [x, y, z], r, 0.038, gold, upright)
    hoop('lamp', [x, 6.527, z], r, 0.019, 0xffd59c, upright)
    for (let j = 0; j < 8; j++) {
      const a = (j * tau) / 8
      const dx = r * Math.sin(a),
        dz = r * Math.cos(a)
      rod('bronze', [x + dx, 6.447, z + dz], [x + dx, 8.66, z + dz], 0.012)
      disk('brass', [x + dx, 6.455, z + dz], 0.087, 0.138, gold)
    }
  }
  // The lower bath measures the movement of the suspended pendulum.
  const pendulum = new T.Group()
  pendulum.position.set(x, h, z)
  room.add(pendulum)
  const sphere = mesh(pendulum, new T.SphereGeometry(0.109, 24, 16), k.materials.brass, 1.575, 0, 0)
  const rail = mesh(pendulum, new T.TorusGeometry(0.117, 0.009, 8, 24), k.materials.bronze, 1.575, 0, 0)
  for (const g of [sphere.geometry, rail.geometry]) {
    const c = new T.Color(gold),
      data = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < data.length; i += 3) c.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    g.setAttribute(
      'bakeUV',
      new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-1), 2),
    )
  }
  const fixed = new T.Quaternion().setFromEuler(new T.Euler(1.45, 1.45 * 0.48, 0.17, 'YXZ')),
    railSpin = new T.Quaternion()
  const axis = new T.Vector3(0, 0, 1)
  return (t: number) =>
    pendulum.quaternion.copy(fixed).multiply(railSpin.setFromAxisAngle(axis, 0.74 + t * 0.051))
}
