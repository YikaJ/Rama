import * as T from 'three'
import { Kit, mat, grainMap } from '../opening/fabric'
import { canvas, group, mesh, texture } from '../rama/kit'
import { sign } from '../models/sign'
import type { Stage } from './sets'

const sides = [-1, 1]
// One machine, photographed twice. The two unequal servings are only
// present in the archived visit. Its geometry stays fixed across the cut.
export function viewingDay(parent: T.Group) {
  const kiosk = group(parent, -3.21, 0, -4.195)
  const k = new Kit()
  const project = starTable(kiosk)
  k.pill(mat.deep, [0, 0.073, 0], [2.22, 0.146, 0.85], 0.034)
  k.pill(mat.steel, [0, 0.925, -0.014], [2.05, 1.81, 0.72], 0.071)
  k.pill(mat.ivory, [0, 1.82, 0], [2.07, 0.28, 0.74], 0.042)
  k.box(mat.copper, [0, 1.648, 0.362], [2.01, 0.038, 0.039])
  k.pill(mat.charcoal, [0, 0.448, 0.35], [1.96, 0.54, 0.084], 0.025)
  for (const s of sides) {
    k.pill(mat.metallic, [s * 0.943, 1.127, 0.4], [0.084, 1.03, 0.118], 0.019)
    k.box(mat.orange, [s * 0.943, 1.407, 0.47], [0.064, 0.259, 0.025])
    for (let j = 0; j < 7; j++) {
      k.box(mat.black, [s * 0.469, 0.338 + j * 0.035, 0.396], [0.69, 0.018, 0.012])
    }
  }
  k.pill(mat.rubber, [-0.42, 1.212, 0.374], [0.991, 0.694, 0.08])
  k.pill(mat.black, [0.514, 1.203, 0.382], [0.743, 0.794, 0.052], 0.038)
  k.box(mat.deep, [0.51, 1.176, 0.431], [0.64, 0.673, 0.057])
  k.box(mat.steel, [0.51, 0.81, 0.6], [0.77, 0.074, 0.425])
  k.pill(mat.metallic, [0.51, 1.553, 0.584], [0.734, 0.087, 0.415], 0.021)
  for (const x of [0.367, 0.64]) {
    k.add(new T.CylinderGeometry(0.069, 0.049, 0.098, 16), mat.metallic, [x, 1.477, 0.563])
    k.add(new T.CylinderGeometry(0.043, 0.03, 0.049, 16), mat.rubber, [x, 1.408, 0.563])
    k.ring(mat.copper, [x, 1.478, 0.563], 0.06, 0.007)
  }
  for (let j = 0; j < 39; j++) k.box(mat.black, [0.189 + 0.0165 * j, 0.85, 0.626], [0.009, 0.009, 0.287])
  for (let i = 0; i < 3; i++) {
    k.pill(
      i === 0 ? mat.cyan : mat.copper,
      [-0.738 + 0.104 * i, 0.78, 0.421],
      [0.071, 0.033, 0.032],
      0.008,
    )
  }
  k.box(mat.black, [-0.221, 0.767, 0.405], [0.43, 0.057, 0.053])
  const parts = k.build('Viewing reservation desk')
  sign(parts, '观景预约      /      03', 0.812, 0.109, [-0.421, 1.81, 0.379], [0, 0, 0], '#142536')
  sign(parts, '冰淇淋领取', 0.486, 0.103, [0.5, 1.8, 0.379], [0, 0, 0], '#6e2c15')
  kiosk.add(parts)
  function display(past: boolean) {
    const c = canvas(810, 540)
    c.fillStyle = '#07141c'
    c.fillRect(0, 0, 810, 540)
    const accent = past ? '#ffc278' : '#71c0d5'
    c.fillStyle = accent
    c.font = '500 31px monospace'
    c.fillText('ITHACA    /    03         – 4.23', 51, 77)
    c.fillRect(51, 103, 708, 2)
    c.font = 'bold 79px "PingFang SC", sans-serif'
    c.fillStyle = '#f1ecd7'
    c.fillText(past ? '观景日   已满员' : '本日无预约', 48, 221)
    c.fillStyle = accent
    c.font = '46px sans-serif'
    c.fillText(past ? '成人  01     儿童  01' : '伊萨卡观景日   ·   存档', 50, 326)
    for (let j = 0; j < 32; j++) {
      c.globalAlpha = past ? 1 : 0.17
      c.fillRect(50 + j * 22.6, 388, 15, 39)
    }
    c.globalAlpha = 0.86
    c.font = '30px monospace'
    c.fillText(past ? '14:30     14:45      15:00      15:15' : '—   —   :   —   —', 48, 477)
    const material = new T.MeshBasicMaterial({ map: texture(c) })
    material.userData.ownedMap = true
    return mesh(kiosk, new T.PlaneGeometry(0.911, 0.611), material, -0.42, 1.212, 0.419)
  }
  const live = display(false),
    archive = display(true)
  const hatch = new Kit()
  hatch.pill(mat.steel, [0.51, 1.193, 0.802], [0.686, 0.684, 0.035])
  for (let j = 0; j < 12; j++)
    hatch.box(mat.metallic, [0.51, 0.907 + j * 0.052, 0.822], [0.681, 0.031, 0.007])
  hatch.box(mat.deep, [0.51, 1.19, 0.83], [0.431, 0.12, 0.018])
  const shutter = hatch.build('allocation shutter')
  sign(shutter, '已 停 用', 0.222, 0.062, [0.514, 1.193, 0.843], [0, 0, 0], '#a7b9be')
  kiosk.add(shutter)
  const service = new Kit()
  service.pill(mat.steel, [0.51, 0.871, 0.616], [0.663, 0.048, 0.311])
  service.box(mat.heat, [0.51, 0.873, 0.774], [0.57, 0.011, 0.01])
  const cream = new T.MeshStandardMaterial({ color: 0xffe0bf, roughness: 0.83 })
  const strawberry = new T.MeshStandardMaterial({ color: 0xfdb5a7, roughness: 0.87 })
  cream.userData.ownedMaterial = strawberry.userData.ownedMaterial = true
  for (const s of sides) {
    const x = 0.503 + s * 0.134,
      h = s > 0 ? 0.105 : 0.142,
      r = s > 0 ? 0.071 : 0.089,
      y = 0.894 + h
    service.add(new T.CylinderGeometry(r, r * 0.76, h, 32), mat.ivory, [x, y - h / 2, 0.621])
    service.ring(mat.copper, [x, y, 0.621], r, 0.004)
    service.ring(mat.orange, [x, y - 0.03, 0.621], r * 0.951, 0.008)
    service.ring(mat.deep, [x, 0.898, 0.621], r * 0.85, 0.014)
    const points = []
    for (let i = 0; i < 52; i++) {
      const t = i / 51,
        a = t * 20
      points.push(
        new T.Vector3(
          x + r * 0.65 * Math.cos(a) * (1 - t),
          y + r * (0.13 + t * 1.5),
          0.621 + r * 0.65 * Math.sin(a) * (1 - t),
        ),
      )
    }
    service.add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 64, r * 0.36, 8),
      s < 0 ? cream : strawberry,
      [0, 0, 0],
    )
    const tip = points[points.length - 1]
    service.ball(s < 0 ? cream : strawberry, tip.toArray(), [r * 0.36, r * 0.36, r * 0.36])
    service.add(
      new T.CylinderGeometry(0.012, 0.011, 0.154, 8),
      mat.rail,
      [x + 0.061, y + 0.102, 0.604],
      [0.06, 0.1, -0.34],
    )
    for (let j = 0; j < 6; j++)
      service.ring(
        mat.copper,
        [x + 0.04 + j * 0.0092, y + 0.05 + j * 0.025, 0.606],
        0.012,
        0.002,
        [0.06, 0.1, -0.34],
      )
    for (let j = 0; j < 15; j++) {
      const a = j * 2.4,
        rad = r * (1.005 - (0.52 * j) / 15)
      service.ball(
        j % 3 ? mat.maroon : mat.rail,
        [x + Math.cos(a) * rad, y + 0.027 + (r * j) / 13, 0.621 + Math.sin(a) * rad],
        [0.003, 0.003, 0.005],
        5,
        4,
      )
    }
  }
  const tray = service.build('family ration')
  kiosk.add(tray)
  const lamp = new T.PointLight(0xffc88e, 0, 1.55)
  lamp.position.set(0.484, 1.389, 0.725)
  kiosk.add(lamp)
  // Seat reservations are paired. The old aisle lights lead to the window
  // with the archived announcement, then go dark on return to the present.
  const strip = new Kit()
  for (const sign of sides) {
    for (let j = 0; j < 5; j++) {
      const z = 0.55 + j * 0.82
      k.box(mat.deep, [sign * 4.18, 0.36, z], [0.066, 0.095, 0.336])
      strip.box(mat.heat, [sign * 4.135, 0.363, z], [0.037, 0.028, 0.21])
    }
    for (let j = 0; j < 34; j++) {
      const z = -3.47 + 0.331 * j
      k.box(mat.black, [sign * 1.67, 0.007, z], [0.069, 0.011, 0.298])
      strip.box(mat.heat, [sign * 1.67, 0.013, z], [0.04, 0.011, 0.258])
    }
  }
  parent.add(k.build('seating'))
  const rowLights = strip.build('reserved aisle')
  parent.add(rowLights)
  return (s: Stage) => {
    project(s)
    const past = ['ration', 'echo'].includes(s.shot)
    archive.visible = tray.visible = rowLights.visible = past
    live.visible = shutter.visible = !past
    const f = s.shot === 'ration' ? T.MathUtils.smootherstep(s.u, 0.05, 0.73) : 1
    lamp.intensity = past ? 0.18 : 0
    tray.position.z = 0.31 * f
  }
}

// The projection wakes as the player approaches. In the record, two
// probe traces fall below the limb, leaving only the surviving beacon.
function starTable(parent: T.Group) {
  const base = new Kit()
  base.add(new T.CylinderGeometry(0.35, 0.405, 0.069, 48), mat.steel, [0, 1.998, 0])
  base.ring(mat.metallic, [0, 2.043, 0], 0.31, 0.021)
  base.add(new T.CylinderGeometry(0.265, 0.277, 0.026, 48), mat.glass, [0, 2.043, 0])
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    base.box(mat.cyan, [Math.cos(a) * 0.25, 2.065, Math.sin(a) * 0.25], [0.042, 0.008, 0.006], [0, -a, 0])
  }
  parent.add(base.build('archive optic'))
  const image = group(parent, 0, 2.88)
  const sphere = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { film: { value: grainMap() } },
    vertexShader: `varying vec2 v;varying vec3 n,eye;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);v=uv;n=normalMatrix*normal;eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec2 v;varying vec3 n,eye;uniform sampler2D film;
    float field(vec2 p){return texture2D(film,p/512.).r;}
    void main(){
      float lat=sin(v.y*3.14159);
      vec2 tc=v*vec2(28.,14.);
      float land=field(tc)*.49+field(tc*2.12)*.29+field(tc*4.4)*.14+field(tc*11.)*.08;
      float f=pow(1.-max(0.,dot(normalize(n),normalize(eye))),2.3);
      float a=step(.948,fract(v.y*18.))+step(.966,fract(v.x*36.));
      vec3 colour=mix(vec3(.019,.07,.135),vec3(.056,.44,.62),smoothstep(.44,.56,land));
      colour+=vec3(.18,.65,.89)*(f+.21*a*lat);
      gl_FragColor=vec4(colour,.69+.19*cos(3.14*gl_FragCoord.y));
    }`,
  })
  sphere.userData.ownedMaterial = true
  const globe = mesh(image, new T.SphereGeometry(0.52, 56, 36), sphere)
  const belt = new Kit()
  belt.ring(mat.cyan, [0, 0, 0], 0.641, 0.0023, [1.3, 0, 0.29], 84)
  belt.ring(mat.metallic, [0, 0, 0], 0.699, 0.003, [1.68, 0, -0.55], 84)
  image.add(belt.build('inclinations'))
  const beacons = [mat.hot, mat.heat, mat.cyan].map((m) =>
    mesh(image, new T.SphereGeometry(0.022, 9, 8), m),
  )
  const lamp = new T.PointLight(0x37bdff, 0, 3.3)
  lamp.position.set(0, 2.29, 0.26)
  parent.add(lamp)
  return (s: Stage) => {
    const amount = s.shot === 'probe' ? 1 : s.id === 'gallery' ? (s.near ?? 0) : 0
    image.visible = amount > 0.01
    lamp.intensity = 0.93 * amount
    if (!image.visible) return
    image.scale.setScalar(amount)
    image.position.y = 2.08 + 0.8 * amount
    globe.rotation.y = s.t * 0.2
    beacons.forEach((b, i) => {
      const drop =
        i === 2 || s.shot !== 'probe' ? 0 : T.MathUtils.smoothstep(s.u, 0.09 + i * 0.29, 0.32 + i * 0.29)
      const a = s.t * 0.6 + 2.2 * i,
        r = (i % 2 ? 0.699 : 0.641) - 0.18 * drop
      b.position
        .set(Math.cos(a) * r, Math.sin(a) * r, 0)
        .applyEuler(new T.Euler(i % 2 ? 1.68 : 1.3, 0, i % 2 ? -0.55 : 0.29))
      b.visible = drop < 1
      b.scale.setScalar(1 + 4 * Math.pow(Math.sin(drop * Math.PI), 6))
    })
  }
}
