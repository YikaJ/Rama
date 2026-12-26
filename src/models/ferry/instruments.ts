import { doorStroke } from './sequence'
import * as T from 'three'
import { Parts, type V, tau } from '../parts'
import { skins } from '../structure'
import { paint as c } from './finish'
import { cord } from './form'

// Shared luminous composites. One raster per display type, reused by both pilots.
const cyan = '#7de8ff',
  white = '#d7f8ff',
  grey = '#6695af',
  green = '#66f5ba',
  amber = '#ffbb57',
  ink = '#061422'
type Display = 'attitude' | 'nav' | 'drive' | 'status'
// A moving scan line must not cause a full 2D texture upload each frame.
const dockRelativeSpeed = 72
const radarDirection = { value: new T.Vector2(0, 1) }
type Control = {
  port?: number
  starboard?: number
  lift: number
  brake: number
  warp: number
  pitch?: number
  roll?: number
}
const waypoint: Record<string, number> = {
  takeoff: 1,
  boost: 2,
  cruise: 2,
  charge: 3,
  warp: 3,
  exit: 2,
  approach: 1,
}
const screens = new Map<
  Display,
  {
    ctx: CanvasRenderingContext2D
    map: T.CanvasTexture
    mat: T.MeshBasicMaterial
  }
>()
function screen(type: Display) {
  let item = screens.get(type)
  if (!item) {
    const canvas = document.createElement('canvas')
    // Render at 640x400 while keeping the design coordinate system.
    canvas.width = 640
    canvas.height = 400
    const ctx = canvas.getContext('2d', { alpha: false })!
    ctx.scale(canvas.width / 768, canvas.height / 480)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.generateMipmaps = false
    map.minFilter = T.LinearFilter
    const mat = new T.MeshBasicMaterial({
      map,
      color: new T.Color(1.25, 1.34, 1.4),
    })
    if (type === 'nav') {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.radarDirection = radarDirection
        shader.fragmentShader =
          'uniform vec2 radarDirection;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `
          #include <map_fragment>
          vec2 ray = vMapUv * vec2(768.,480.) - vec2(251.,238.);
          float radius=length(ray);
          float cosA=dot(ray,radarDirection)/max(1.,radius);
          float sinA=dot(ray,vec2(-radarDirection.y,radarDirection.x));
          float tail = smoothstep(.855,1.,cosA)*smoothstep(-1.,1.,sinA);
          float edge = (1.-smoothstep(.8,2.,abs(sinA))) * step(0.,cosA);
          diffuseColor.rgb+=vec3(.034,.51,.77)*(.38*tail+.65*edge)*
            smoothstep(12.,24.,radius)*(1.-smoothstep(164.,166.,radius));
        `,
          )
      }
    }
    item = { ctx, map, mat }
    screens.set(type, item)
    skins.add(mat)
  }
  return item.mat
}
// A single atlas covers all engraved keys in a bank. Transparent gaps retain the
// material and bevel of each physical key instead of a light strip across them.
let keyAtlas: T.MeshBasicMaterial | undefined
function legends() {
  if (keyAtlas) return keyAtlas
  const canvas = document.createElement('canvas')
  canvas.width = 1408
  canvas.height = 72
  const ctx = canvas.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.fillStyle = '#afe2f4'
  ctx.font = 'bold 33px Menlo,monospace'
  const words = [
    'PFD',
    'VEC',
    'RNG',
    'ALT',
    'NAV',
    'RTE',
    'COM',
    'SYS',
    'TST',
    'BUS',
    'SET',
  ]
  words.forEach((word, i) => {
    ctx.fillText(word, 64 + 128 * i, 43)
    ctx.fillStyle = i === 7 ? '#fbad44' : '#5597ad'
    ctx.fillRect(42 + 128 * i, 58, 44, 5)
    ctx.fillStyle = '#afe2f4'
  })
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  keyAtlas = new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  })
  skins.add(keyAtlas)
  return keyAtlas
}
function render(
  ctx: CanvasRenderingContext2D,
  type: Display,
  mode: string,
  power: number,
  speed: number,
  port: number,
  starboard: number,
  lift: number,
  brake: number,
  field: number,
  pitch: number,
  tilt: number,
) {
  function line(color: string, width: number, ...points: number[]) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (let i = 0; i < points.length; i += 2)
      ctx.lineTo(points[i], points[i + 1])
    ctx.stroke()
  }
  function arc(
    x: number,
    y: number,
    r: number,
    color: string,
    width = 2,
    start = 0,
    end = tau,
  ) {
    ctx.beginPath()
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.arc(x, y, r, start, end)
    ctx.stroke()
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function text(
    value: string,
    x: number,
    y: number,
    size = 19,
    color = white,
    align: CanvasTextAlign = 'center',
  ) {
    ctx.font = 'bold ' + size + 'px Menlo,monospace'
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y)
  }
  function readout(
    x: number,
    y: number,
    label: string,
    reading: string,
    color = cyan,
  ) {
    rect(x, y, 138, 75, '#102a3d')
    rect(x, y, 3, 73, color)
    text(label, x + 15, y + 24, 17, grey, 'left')
    text(reading, x + 15, y + 61, 27, color, 'left')
  }
  const thrust = Math.round(power * 100)
  rect(0, 0, 768, 480, ink)
  for (let i = 0; i < 24; i++) line('#112235', 1, i * 32, 35, i * 32, 442)
  for (let i = 1; i < 14; i++) line('#112235', 1, 0, 32 * i, 768, 32 * i)
  const heading = {
    nav: '02   /   ORBITAL NAV',
    attitude: '01   /   FLIGHT VECTOR',
    drive: '03   /   PROPULSION',
    status: '04   /   VEHICLE SYS',
  }[type]
  rect(0, 0, 768, 43, '#102939')
  text(heading, 19, 30, 22, cyan, 'left')
  text('GM-407', 414, 29, 20, white)
  text(
    mode.toUpperCase(),
    745,
    30,
    22,
    mode === 'boarding' || mode === 'closing' ? amber : green,
    'right',
  )
  line(cyan, 2, 0, 43, 768, 43)
  if (type === 'attitude') {
    const x = 384,
      y = 242
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(tilt)
    ctx.beginPath()
    ctx.arc(0, 0, 155, 0, tau)
    ctx.clip()
    const gradient = ctx.createLinearGradient(0, -150, 0, 150)
    gradient.addColorStop(0, '#102d59')
    gradient.addColorStop(0.5, '#2382ae')
    gradient.addColorStop(0.501, '#a96233')
    gradient.addColorStop(1, '#432928')
    ctx.fillStyle = gradient
    ctx.fillRect(-158, -158, 316, 316)
    line(white, 3, -155, 0, 155, 0)
    for (let j = -5; j <= 5; j++) {
      if (!j) continue
      const h = j * 22,
        w = j % 2 ? 23 : 52
      line(white, 2, -w, h, w, h)
      if (j % 2 === 0)
        for (const s of [-1, 1])
          text('' + Math.abs(j * 5), s * (w + 20), h + 6, 15)
    }
    ctx.restore()
    arc(x, y, 156, cyan)
    arc(x, y, 172, grey, 2, -2.85, -0.292)
    for (let j = -12; j <= 12; j++) {
      const a = j * 0.105,
        d = j % 3 ? 164 : 156
      line(
        white,
        3,
        x + Math.sin(a) * d,
        y - Math.cos(a) * d,
        x + Math.sin(a) * 171,
        y - Math.cos(a) * 171,
      )
    }
    for (const s of [-1, 1]) {
      line(ink, 12, x + 112 * s, y, x + s * 54, y, x + s * 44, y + 16)
      line(amber, 6, x + 112 * s, y, x + s * 54, y, x + s * 44, y + 16)
      for (let j = 0; j < 31; j++)
        line(
          grey,
          2,
          x + 196 * s,
          92 + 10 * j,
          x + (j % 5 ? 207 : 217) * s,
          92 + 10 * j,
        )
    }
    arc(x, y, 8, amber, 5)
    readout(22, 79, 'REL • M/S', String(speed))
    readout(22, 207, 'MAIN PWR', thrust + '%')
    if (field > 0 || mode === 'charge' || mode === 'warp' || mode === 'exit')
      readout(22, 333, 'WARP FLD', field + '%', amber)
    else if (brake > 0 || mode === 'approach')
      readout(22, 333, 'BRAKE', brake + '%', amber)
    else readout(22, 333, 'LIFT', lift + '%')
    readout(606, 79, 'HDG', '074°')
    readout(606, 207, 'PITCH', T.MathUtils.radToDeg(pitch).toFixed(1) + '°')
    readout(606, 333, 'ROLL', T.MathUtils.radToDeg(tilt).toFixed(1) + '°')
  } else if (type === 'nav') {
    const x = 251,
      y = 242
    ctx.save()
    ctx.translate(x, y)
    for (let i = 0; i < 88; i++)
      rect(Math.sin(i * 1.18) * 202, Math.sin(i * 29.47) * 161, 2, 2, grey)
    for (let i = 1; i <= 4; i++) arc(0, 0, 43 * i, i === 4 ? cyan : '#286381')
    for (let j = 0; j < 72; j++) {
      ctx.rotate(tau / 72)
      line(j % 3 ? grey : white, 2, 0, 166, 0, j % 3 ? 171 : 180)
      if (j % 9 === 0) line('#356080', 1, 0, 18, 0, 158)
    }
    ctx.restore()
    line(amber, 3, 118, 345, 216, 266, x, y, 300, 142, 382, 126)
    for (const [a, b] of [
      [118, 345],
      [216, 266],
      [300, 142],
      [382, 126],
    ])
      arc(a, b, 7, white, 3)
    line(
      green,
      5,
      x - 11,
      y + 13,
      x,
      y - 14,
      x + 11,
      y + 13,
      x,
      y + 8,
      x - 11,
      y + 13,
    )
    text('N', x, 63, 17)
    text('E', 446, y, 17)
    text('W', 54, y, 17)
    text('GM-407', 285, 270, 17, green)
    text('WAYPOINTS', 498, 87, 18, grey, 'left')
    for (const [i, name] of [
      'BAY  07',
      'AXIS  14',
      'RING  03',
      'GATE  09',
    ].entries()) {
      const selected = waypoint[mode] ?? 0
      rect(498, 108 + i * 68, 241, 55, selected === i ? '#156371' : '#0f2636')
      text('0' + (i + 1), 509, 143 + i * 68, 18, cyan, 'left')
      text(name, 564, 145 + i * 68, 24, white, 'left')
    }
  } else if (type === 'drive') {
    for (let j = 0; j < 2; j++) {
      const x = 199 + j * 370,
        y = 225
      const angle = 0.74 * Math.PI
      const sweep = 1.52 * Math.PI
      arc(x, y, 125, '#22495d', 14, angle, angle + sweep)
      if (power > 0) arc(x, y, 125, cyan, 13, angle, angle + sweep * power)
      arc(x, y, 139, amber, 5, angle + sweep * 0.91, angle + sweep)
      for (let k = 0; k <= 40; k++) {
        const a = angle + (k * sweep) / 40
        const r = k % 4 ? 107 : 96
        line(
          white,
          2,
          x + Math.cos(a) * r,
          y + Math.sin(a) * r,
          x + Math.cos(a) * 116,
          y + Math.sin(a) * 116,
        )
      }
      text(j ? 'R  /  02' : 'L  /  01', x, y - 34, 18)
      text(thrust + '%', x, y + 21, 52, white)
      text('PWR', x, y + 54, 18, cyan)
      text(
        Math.round(289 + power * (614 + j * 3)) + ' K',
        x,
        y + 102,
        25,
        amber,
      )
      for (let k = 0; k < 24; k++)
        rect(
          x - 131 + k * 11,
          364,
          8,
          30,
          k < (j ? brake : lift) * 0.24 ? (j ? amber : green) : '#21404d',
        )
      text(
        j ? 'BRAKE   ' + brake + '%' : 'LIFT   ' + lift + '%',
        x,
        424,
        19,
        grey,
      )
    }
  } else {
    const airlock = (percent: number) =>
      percent < 0
        ? 'UNLATCHED'
        : percent === 0
          ? 'SEALED'
          : percent === 100
            ? 'OPEN'
            : percent + '% OPEN'
    const rows: [string, string, number, boolean?][] = [
      ['EXIT 01L', airlock(port), Math.max(0, port) / 100, port !== 0],
      [
        'EXIT 01R',
        airlock(starboard),
        Math.max(0, starboard) / 100,
        starboard !== 0,
      ],
      ['PORT DRIVE', thrust + ' %', power],
      ['STBD DRIVE', thrust + ' %', power],
      ['LIFT', lift + ' %', lift / 100],
      ['BRAKE', brake + ' %', brake / 100],
      ['WARP FIELD', field + ' %', field / 100],
      ['NAV LINK', 'SYNC', 1],
      ['CABIN', '101 kPa', 1],
    ]
    rows.forEach(([name, value, level, warn], i) => {
      const y = 72 + i * 42
      text(name, 22, y, 19, white, 'left')
      text(value, 744, y, 22, warn ? amber : green, 'right')
      for (let j = 0; j < 25; j++)
        rect(
          216 + j * 13,
          y - 16,
          10,
          16,
          j < 25 * level ? (warn ? amber : cyan) : '#1a3148',
        )
    })
  }
  rect(0, 442, 768, 38, '#132d3e')
  text('AUX   •   AUTO', 18, 468, 17, green, 'left')
  text(
    mode === 'parked' ||
      mode === 'boarding' ||
      mode === 'closing' ||
      mode === 'ignition'
      ? 'BAY   07'
      : 'CHANNEL  07',
    390,
    468,
    18,
    white,
  )
  text('LINK   01  /  02', 746, 468, 17, cyan, 'right')
  for (let y = 0; y < 480; y += 3) rect(0, y, 768, 1, '#00102027')
}

let lastMode = '',
  lastPower = -1,
  lastSpeed = -1,
  lastPort = -2,
  lastStarboard = -2,
  lastField = -1,
  lastLift = -1,
  lastBrake = -1,
  lastPitch = 0,
  lastRoll = 0,
  lastTime = -1,
  lastPaint = -1
const percent = (n: number) => Math.round(T.MathUtils.clamp(n, 0, 1) * 100)
const progress = (n: number) =>
  n <= 0 ? 0 : n >= 1 ? 100 : T.MathUtils.clamp(percent(n), 1, 99)
const endpoint = (a: number, b: number) =>
  a !== b && (a === 0 || a === 100 || b === 0 || b === 100)
export function updateInstruments(
  mode: string,
  power: number,
  speed: number,
  time: number,
  doorOpen = mode === 'boarding' ? 1 : 0,
  control?: Control,
) {
  const angle = time * 0.44
  radarDirection.value.set(Math.sin(angle), -Math.cos(angle))
  const thrust = percent(power),
    velocity =
      Math.round(T.MathUtils.clamp(speed, 0, 1) * dockRelativeSpeed * 10) / 10
  // Never announce a fully open or sealed door while the carriage is still moving.
  const opening = (value: number) => {
    const { unlock, slide } = doorStroke(value)
    return unlock > 0 && slide === 0 ? -1 : progress(slide)
  }
  const port = opening(control?.port ?? 0),
    starboard =
      control?.starboard === undefined
        ? progress(doorOpen)
        : opening(control.starboard),
    field = progress(control?.warp ?? (mode === 'warp' ? 1 : 0))
  const lift = percent(control?.lift ?? 0),
    brake = percent(control?.brake ?? 0)
  const pitch = Math.round((control?.pitch ?? 0) * 1000),
    roll = Math.round((control?.roll ?? 0) * 1000)
  const modeChanged = mode !== lastMode
  const driveDirty =
    thrust !== lastPower || lift !== lastLift || brake !== lastBrake
  const statusDirty =
    driveDirty ||
    port !== lastPort ||
    starboard !== lastStarboard ||
    field !== lastField
  const flightDirty =
    driveDirty ||
    velocity !== lastSpeed ||
    field !== lastField ||
    pitch !== lastPitch ||
    roll !== lastRoll
  const elapsed = time - lastTime
  lastTime = time
  if (!modeChanged && !statusDirty && !flightDirty) return
  // Respect endpoints, cue changes, seeks and explicit refreshes at paused time.
  const edge =
    endpoint(port, lastPort) ||
    endpoint(starboard, lastStarboard) ||
    endpoint(field, lastField) ||
    endpoint(thrust, lastPower) ||
    endpoint(lift, lastLift) ||
    endpoint(brake, lastBrake) ||
    (velocity !== lastSpeed &&
      (velocity === 0 || velocity === dockRelativeSpeed))
  if (
    !modeChanged &&
    !edge &&
    elapsed > 0 &&
    elapsed <= 0.051 &&
    time - lastPaint >= 0 &&
    time - lastPaint < 1 / 6
  )
    return
  for (const [type, { ctx, map }] of screens) {
    if (!modeChanged) {
      if (type === 'nav') continue
      if (type === 'attitude' && !flightDirty) continue
      if (type === 'drive' && !driveDirty) continue
      if (type === 'status' && !statusDirty) continue
    }
    render(
      ctx,
      type,
      mode,
      thrust / 100,
      velocity,
      port,
      starboard,
      lift,
      brake,
      field,
      pitch / 1000,
      roll / 1000,
    )
    map.needsUpdate = true
  }
  lastMode = mode
  lastPower = thrust
  lastSpeed = velocity
  lastPort = port
  lastStarboard = starboard
  lastField = field
  lastLift = lift
  lastBrake = brake
  lastPitch = pitch
  lastRoll = roll
  lastPaint = time
}
const metal = new T.MeshStandardMaterial({
  color: 0x344451,
  metalness: 0.55,
  roughness: 0.52,
})
const keyCap = new T.MeshStandardMaterial({
  color: 0x182029,
  metalness: 0.32,
  roughness: 0.41,
})
const led = (color: number) => new T.MeshBasicMaterial({ color })
const active = led(0x6ccade),
  caution = led(0xff9f3d),
  idle = led(0x566875)
for (const mat of [metal, keyCap, active, caution, idle]) skins.add(mat)

export function instruments(p: Parts, labels: T.Group) {
  const angle = -0.58,
    rotation: V = [angle, 0, 0]
  // Coordinates measured on the angled panel surface. +Z points toward the pilots.
  const at = (x: number, y: number, z: number): V => [
    x,
    0.914 + y * Math.cos(angle) - z * Math.sin(angle),
    -15.457 + y * Math.sin(angle) + z * Math.cos(angle),
  ]
  function knob(x: number, y: number, r: number) {
    p.strut(c.graphite, at(x, y, 0), at(x, y, 0.014), r * 1.18, 16)
    p.strut(c.steel, at(x, y, 0.014), at(x, y, 0.037), r, 16)
    p.strut(keyCap, at(x, y, 0.037), at(x, y, 0.042), r * 0.9, 16)
    p.box(
      active,
      at(x, y + r * 0.52, 0.043),
      [0.0034, r * 0.8, 0.002],
      rotation,
    )
  }
  p.box(c.tile, [0, 0.47, -15.68], [3.92, 0.64, 0.78], [0, 0, 0], 0.082)
  p.box(c.graphite, at(0, 0, -0.105), [3.93, 0.625, 0.188], rotation, 0.04)
  p.box(keyCap, at(0, 0.303, 0.008), [3.945, 0.049, 0.078], rotation, 0.014)
  p.box(metal, at(0, 0.32, 0.02), [3.89, 0.013, 0.057], rotation, 0.005)
  // Vent slots in the glare shield, also visible from the exterior.
  for (let j = -25; j <= 25; j++) {
    p.box(
      c.cavity,
      at(j * 0.072, 0.261, -0.206),
      [0.046, 0.086, 0.021],
      rotation,
    )
  }
  function display(x: number, type: Display) {
    const w = 0.592,
      h = 0.37
    p.box(metal, at(x, 0, -0.003), [0.743, 0.566, 0.042], rotation, 0.017)
    p.box(keyCap, at(x, 0.017, 0.021), [0.694, 0.486, 0.026], rotation, 0.012)
    p.box(
      c.cavity,
      at(x, 0.022, 0.038),
      [w + 0.02, h + 0.024, 0.013],
      rotation,
      0.005,
    )
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), screen(type))
    mesh.name = 'display-' + type
    mesh.position.set(...at(x, 0.022, 0.045))
    mesh.rotation.x = angle
    labels.add(mesh)
    const legend = new T.Mesh(new T.PlaneGeometry(0.047 * 11, 0.026), legends())
    legend.rotation.x = angle
    legend.position.set(...at(x, -0.195, 0.054))
    labels.add(legend)
    for (let s of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        const y = -0.133 + j * 0.061
        p.box(
          metal,
          at(x + s * 0.326, y, 0.045),
          [0.026, 0.034, 0.014],
          rotation,
          0.003,
        )
        p.box(
          j === 1 ? caution : active,
          at(x + s * 0.326, y, 0.053),
          [0.014, 0.004, 0.003],
          rotation,
        )
      }
      for (const y of [-0.239, 0.24])
        p.strut(
          c.steel,
          at(x + s * 0.356, y, 0.013),
          at(x + s * 0.356, y, 0.022),
          0.006,
          7,
        )
      knob(x + s * 0.293, -0.226, 0.026)
    }
    for (let i = -5; i <= 5; i++) {
      p.box(
        metal,
        at(x + i * 0.047, -0.195, 0.042),
        [0.039, 0.026, 0.022],
        rotation,
        0.004,
      )
      p.box(
        i === 0 ? active : idle,
        at(x + i * 0.047, 0.243, 0.035),
        [0.033, 0.006, 0.003],
        rotation,
      )
    }
  }
  display(0, 'nav')
  for (const s of [-1, 1]) {
    display(s * 0.772, 'attitude')
    display(s * 1.545, s === 1 ? 'status' : 'drive')
    // Split horns and column leave the instruments visible above each grip.
    const x = s * 1.03
    p.strut(c.titanium, [x, 0.29, -15.47], [x, 0.725, -14.908], 0.05, 18)
    p.strut(c.tile, [x, 0.545, -15.151], [x, 0.757, -14.873], 0.064, 18)
    p.box(keyCap, [x, 0.739, -14.855], [0.222, 0.138, 0.13], [0, 0, 0], 0.033)
    p.box(c.armor, [x, 0.739, -14.786], [0.154, 0.09, 0.017], [0, 0, 0], 0.007)
    p.box(c.red, [x, 0.742, -14.772], [0.047, 0.038, 0.014])
    for (const j of [-1, 1]) {
      const grip = x + j * 0.219
      cord(
        p,
        metal,
        [
          [x, 0.73, -14.85],
          [x + j * 0.127, 0.699, -14.841],
          [grip, 0.697, -14.824],
          [grip, 0.759, -14.801],
        ],
        0.023,
      )
      p.box(
        keyCap,
        [grip, 0.792, -14.807],
        [0.068, 0.196, 0.083],
        [0.115, 0, 0],
        0.026,
      )
      for (let k = 0; k < 4; k++)
        p.box(
          c.tile,
          [grip, 0.739 + k * 0.023, -14.769],
          [0.047, 0.014, 0.023],
          [0.115, 0, 0],
        )
      p.box(
        metal,
        [grip, 0.895, -14.799],
        [0.082, 0.059, 0.086],
        [0, 0, 0],
        0.019,
      )
      p.strut(
        j * s === 1 ? c.red : active,
        [grip, 0.901, -14.769],
        [grip, 0.901, -14.747],
        0.014,
        12,
      )
      p.strut(
        c.steel,
        [x + j * 0.158, 0.12, -15.17],
        [x + j * 0.158, 0.26, -15.08],
        0.02,
      )
      p.box(
        metal,
        [x + j * 0.158, 0.29, -15.06],
        [0.161, 0.216, 0.04],
        [-0.32, 0, 0],
        0.015,
      )
    }
  }
  pedestal(p, labels)
  lastMode = ''
  updateInstruments('parked', 0, 0, 0)
}

// Work in millimetres on the pedestal; the local origin is the plate centre.
const pedestalZ = -14.515
const throttleTravel = 0.448
const idleStop = -14.427
const throttleName = 'gm407/throttle-carriage'
export function updateThrottle(ship: T.Group, power: number) {
  const slide = ship.getObjectByName(throttleName)
  if (slide)
    slide.position.z =
      idleStop - throttleTravel * T.MathUtils.clamp(power, 0, 1)
}

const bezel = new T.MeshStandardMaterial({
  color: 0x12191e,
  metalness: 0.63,
  roughness: 0.38,
})
const rubber = new T.MeshStandardMaterial({
  color: 0x171d21,
  metalness: 0.04,
  roughness: 0.78,
})
const nickel = new T.MeshStandardMaterial({
  color: 0x9ca5a9,
  metalness: 0.84,
  roughness: 0.29,
})
const orange = new T.MeshStandardMaterial({
  color: 0xe46523,
  metalness: 0.34,
  roughness: 0.49,
})
const casing = new T.MeshStandardMaterial({
  color: 0x252e35,
  metalness: 0.44,
  roughness: 0.46,
})
const emerald = led(0x4aecac)
for (const material of [bezel, rubber, nickel, orange, casing, emerald])
  skins.add(material)

// A transparent decal layer at each physical height avoids floating labels
// and keeps each group of engraved legends to one draw call.
function inscriptions(
  root: T.Group,
  y: number,
  w = 680,
  h = 1280,
  z = pedestalZ,
) {
  const canvas = document.createElement('canvas')
  const ratio = 1.5
  canvas.width = Math.ceil(w * ratio)
  canvas.height = Math.ceil(h * ratio)
  const ctx = canvas.getContext('2d')!
  ctx.scale(canvas.width / w, canvas.height / h)
  ctx.translate(w / 2, h / 2)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  const mat = new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  })
  mat.userData.ownedMap=true
  skins.add(mat)
  const layer = new T.Mesh(new T.PlaneGeometry(w * 0.001, h * 0.001), mat)
  layer.rotation.x = -Math.PI / 2
  layer.position.set(0, y, z)
  layer.castShadow = layer.receiveShadow = false
  root.add(layer)
  return {
    label(
      x: number,
      z: number,
      t: string,
      size = 11,
      color = '#adc3cd',
      maxWidth = 165,
    ) {
      ctx.fillStyle = color
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold ' + size + 'px Menlo,monospace'
      ctx.fillText(t, x, z, maxWidth)
    },
    rule(x: number, z: number, w: number, h: number, color = '#627988') {
      ctx.fillStyle = color
      ctx.fillRect(x - w / 2, z - h / 2, w, h)
    },
  }
}

function pedestal(p: Parts, labels: T.Group) {
  p.box(c.graphite, [0, 0.405, -14.52], [0.711, 0.67, 1.434], [0, 0, 0], 0.051)
  p.box(metal, [0, 0.734, pedestalZ], [0.694, 0.058, 1.334], [0, 0, 0], 0.022)
  const etch = inscriptions(labels, 0.7794)
  const caps = inscriptions(labels, 0.7975)
  const rail = inscriptions(labels, 0.7893, 300, 640, -14.65)
  const mount = (x: number, y: number, z: number): V => [
    x * 0.001,
    y * 0.001,
    pedestalZ + z * 0.001,
  ]
  function block(
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    r = 0,
  ) {
    p.box(
      mat,
      mount(x, y, z),
      [w * 0.001, h * 0.001, l * 0.001],
      [0, 0, 0],
      r * 0.001,
    )
  }
  function fastener(x: number, z: number, top = 779) {
    p.strut(nickel, mount(x, top - 0.4, z), mount(x, top + 1.3, z), 0.0048, 8)
    block(bezel, x, top + 1.5, z, 6, 0.6, 1.3)
  }
  const banks = [
    [
      'ELECTRICAL',
      'BAT A',
      'BAT B',
      'APU',
      'GEN 1',
      'GEN 2',
      'X FEED',
      'AVION',
      'BUS TIE',
    ],
    [
      'PROPULSION',
      'PRIME',
      'IGN',
      'PUMP L',
      'PUMP R',
      'RCS',
      'GIMBAL',
      'PURGE',
      'LIMIT',
    ],
  ]
  const systems = [
    ['CABIN', 'OXY', 'AIR', 'VENT', 'TEMP', 'DOOR', 'LOCK'],
    ['LIGHTING', 'NAV', 'STROBE', 'BEACON', 'WING', 'TAXI', 'LAND'],
  ]
  const padKeys = [
    [
      'COM / NAV',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      'CLR',
      '0',
      'ENT',
    ],
    [
      'GUIDANCE',
      'HDG',
      'ALT',
      'SPD',
      'RTE',
      'LOC',
      'APP',
      'TRM',
      'DCK',
      'V/S',
      'SET',
      'HLD',
      'ARM',
    ],
  ]
  // Machined recesses around the keys, the key skirts and finally the caps.
  function key(
    x: number,
    z: number,
    title: string,
    width: number,
    lit: number,
  ) {
    block(bezel, x, 780, z, width + 6, 6, 46)
    block(metal, x, 787, z, width, 18, 39, 4)
    block(keyCap, x, 796, z, width - 5, 2, 33)
    caps.label(x, z + 4, title, width < 50 ? 12 : 13, '#cbdee8', width - 9)
    block(
      [idle, emerald, caution, active][lit],
      x,
      798,
      z - 10,
      width * 0.46,
      2,
      3.3,
    )
  }
  for (const s of [-1, 1]) {
    const j = s < 0 ? 0 : 1,
      x = s * 244
    block(casing, x, 771, -40, 180, 16, 1146, 7)
    for (const a of [-1, 1])
      for (const b of [-589, 42, 519]) fastener(x + 76 * a, b)
    for (const [i, group] of [banks[j], systems[j]].entries()) {
      const z = i === 0 ? -577 : -272
      etch.label(x, z, group[0], 15, cyan, 129)
      etch.rule(x, z + 17, 148, 1.2)
      for (let k = 1; k < group.length; k++) {
        const kz = z + 52 + Math.floor((k - 1) / 2) * 56
        const on = (i + j + k) % 4
        key(
          x + ((k - 1) % 2 ? 37 : -37),
          kz,
          group[k],
          62,
          on === 0 ? 0 : on === 1 ? 1 : on === 2 ? 0 : 3,
        )
      }
      etch.rule(x, z + (i === 0 ? 258 : 197), 151, 1.2)
    }
    // Paired rotary trim encoders, concentric collars and pointer marks.
    for (const a of [-1, 1]) {
      const k = x + a * 39
      etch.label(
        k,
        -57,
        (j === 0 ? ['GAIN', 'VOL'] : ['TRIM', 'BIAS'])[a === -1 ? 0 : 1],
        11,
      )
      for (let n = 0; n < 15; n++) {
        const t = -2.21 + n * 0.315
        etch.rule(
          k + Math.sin(t) * 29,
          -14 - Math.cos(t) * 29,
          2,
          n % 3 ? 2 : 5,
        )
      }
      p.strut(bezel, mount(k, 779, -14), mount(k, 785, -14), 0.024, 24)
      p.strut(nickel, mount(k, 785, -14), mount(k, 804, -14), 0.019, 24)
      p.strut(rubber, mount(k, 804, -14), mount(k, 807, -14), 0.0168, 20)
      for (let t = 0; t < 16; t++) {
        const angle = (t * tau) / 16
        block(
          bezel,
          k + 18.5 * Math.cos(angle),
          794,
          -14 + 18.5 * Math.sin(angle),
          2,
          15,
          2,
        )
      }
      block(active, k, 808, -24, 2.5, 2, 11)
    }
    const data = padKeys[j]
    etch.label(x, 73, data[0], 15, cyan, 126)
    etch.rule(x, 91, 149, 1.2)
    for (let i = 0; i < 12; i++) {
      key(
        x + 52 * ((i % 3) - 1),
        123 + Math.floor(i / 3) * 54,
        data[i + 1],
        44,
        i === 11 ? 1 : i === 9 ? 2 : 0,
      )
    }
    etch.rule(x, 321, 152, 1.3)
    etch.label(x, 346, j ? 'DRIVE CUT' : 'FIRE SUPP', 14, amber)
    // A guarded emergency pushbutton, with a tubular U-shaped bail.
    p.strut(bezel, mount(x, 778, 420), mount(x, 791, 420), 0.046, 24)
    p.strut(nickel, mount(x, 791, 420), mount(x, 797, 420), 0.039, 24)
    p.strut(c.red, mount(x, 797, 420), mount(x, 812, 420), 0.0325, 24)
    for (const a of [-1, 1]) {
      block(orange, x + a * 54, 798, 420, 9, 39, 97, 4)
      cord(
        p,
        nickel,
        [
          mount(x + a * 43, 779, 375),
          mount(x + a * 43, 824, 384),
          mount(x + a * 43, 824, 456),
          mount(x + a * 43, 779, 465),
        ],
        0.0033,
      )
    }
    etch.label(x, 490, 'LIFT GUARD', 10)
  }
  // Fore controls and the travel index are on separate, countersunk plates.
  block(casing, 0, 771, -544, 290, 16, 134, 7)
  etch.label(0, -590, 'ENGINE CONTROL', 14, cyan)
  etch.rule(0, -573, 230, 1.5)
  for (const s of [-1, 1]) {
    key(s * 67, -530, s < 0 ? 'AUTO THR' : 'SYNC', 104, s < 0 ? 1 : 3)
    fastener(s * 127, -591)
  }
  block(casing, 0, 771, -135, 290, 16, 530, 7)
  block(metal, 0, 783, -135, 282, 12, 523, 5)
  for (const s of [-1, 1]) {
    const x = s * 66
    block(nickel, x, 791, -135, 78, 6, 516, 3)
    block(bezel, x, 794, -135, 70, 7, 510, 3)
    block(c.cavity, x, 798, -135, 56, 5, 500, 2)
    for (let j = 0; j < 65; j++) {
      block(j % 4 === 0 ? metal : rubber, x, 801, -375 + j * 7.5, 52, 3, 6.8)
    }
    for (let k = 0; k <= 40; k++) {
      rail.rule(
        s * (111 + (k % 4 ? 2.6 : 5)),
        224 - k * 11.2,
        k % 4 ? 5 : 10,
        k % 4 ? 1 : 2,
        k >= 36 ? amber : white,
      )
      if (k % 8 === 0)
        rail.label(
          s * 131,
          224 - k * 11.2,
          String(k * 2.5),
          10,
          k >= 36 ? amber : grey,
        )
    }
    for (const z of [-380, 109]) fastener(s * 125, z, 789)
  }
  for (let i = 0; i <= 8; i++) {
    const label = ['IDLE', '', '25', '', '50', '', '75', '', 'FULL'][i]
    if (label)
      rail.label(0, 224 - i * 56, label, 12, i === 8 ? amber : white, 40)
    rail.rule(0, 214 - i * 56, 16, 1)
  }
  block(casing, 0, 771, 338, 284, 16, 388, 8)
  etch.label(0, 175, 'MANEUVER  /  RCS', 14, cyan)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      key(
        s * 62,
        226 + j * 57,
        (s < 0 ? ['PITCH', 'YAW', 'ROLL'] : ['X AXIS', 'Y AXIS', 'Z AXIS'])[j],
        100,
        j === 2 ? 0 : 1,
      )
    fastener(s * 124, 168)
    fastener(s * 124, 509)
  }
  etch.rule(0, 383, 230, 2)
  etch.label(0, 422, 'GM-407    /    TQ-02', 17, white, 232)
  etch.label(0, 451, 'THRUST MANAGEMENT', 12, grey)
  for (let j = -11; j <= 11; j++) block(bezel, j * 9, 780, 494, 5, 2, 23)
  block(rubber, 0, 777, 579, 643, 53, 93, 23)
  const mobile = new Parts()
  for (const s of [-1, 1]) {
    const x = s * 0.066
    const axis = (
      a: number,
      b: number,
      r: number,
      y: number,
      z: number,
      mat: T.Material,
    ) => mobile.strut(mat, [x + a, y, z], [x + b, y, z], r, 24)
    mobile.box(bezel, [x, 0.811, 0], [0.061, 0.015, 0.064], [0, 0, 0], 0.006)
    axis(-0.034, 0.034, 0.026, 0.833, 0, nickel)
    axis(-0.036, 0.036, 0.019, 0.833, 0, bezel)
    axis(-0.038, 0.038, 0.01, 0.833, 0, c.chrome)
    mobile.strut(c.steel, [x, 0.84, 0], [x, 0.948, -0.041], 0.018, 16)
    mobile.strut(bezel, [x, 0.84, 0], [x, 0.886, -0.0175], 0.023, 16)
    mobile.strut(nickel, [x, 0.881, -0.0155], [x, 0.891, -0.0194], 0.024, 16)
    mobile.strut(orange, [x, 0.916, -0.029], [x, 0.927, -0.0335], 0.019, 16)
    axis(-0.058, 0.058, 0.041, 0.968, -0.044, metal)
    axis(-0.052, 0.052, 0.043, 0.968, -0.044, rubber)
    for (let j = -5; j <= 5; j++)
      axis(j * 0.009 - 0.001, j * 0.009 + 0.001, 0.044, 0.968, -0.044, keyCap)
    axis(-0.061, 0.061, 0.032, 0.968, -0.044, nickel)
    axis(-0.063, 0.063, 0.022, 0.968, -0.044, bezel)
    mobile.box(
      casing,
      [x, 0.998, -0.044],
      [0.083, 0.028, 0.057],
      [0, 0, 0],
      0.007,
    )
    mobile.box(
      s < 0 ? active : caution,
      [x, 0.994, -0.008],
      [0.071, 0.006, 0.008],
    )
    mobile.box(caution, [x + s * 0.045, 0.818, 0], [0.041, 0.003, 0.004])
  }
  const carriage = mobile.build(throttleName)
  const badge = inscriptions(carriage, 1.0127, 236, 55, -0.044)
  badge.label(-66, 0, 'L  01', 20, white, 68)
  badge.label(66, 0, 'R  02', 20, amber, 68)
  carriage.position.z = idleStop
  labels.add(carriage)
}
