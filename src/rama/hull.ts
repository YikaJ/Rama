import { cloudBelts } from './clouds'
import * as T from 'three'
import {
  point,
  tau,
  radius as R,
  length as L,
  circumference as C,
  random,
  axialLines,
  rings,
  interchanges,
  berths,
} from './plan'
import { Batch, canvas, flat, group, mesh, texture } from './kit'
import { ground, type Atlas } from './atlas'
import { axialHeight, ringHeight, parkStops, type Line } from './rail/network'
import { districtTransit } from './rail/traffic'
import { linkGeometry } from './rail/links'
import { branches } from './rail/grid'
import { orbitalTracks } from './rail/ring'
import { sunlight, type Daylight } from './daylight'

// Tangent × axial-directed-toward-bow yields the inward normal.
// A small offset below the park leaves room for a separate metre-scale pass.
function shell(parent: T.Group, material: T.Material) {
  const geo = new T.PlaneGeometry(1, 1, 512, 1)
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const s = (uv.getX(i) - 0.5) * C,
      a = (uv.getY(i) - 0.5) * L
    geo.attributes.position.setXYZ(i, ...point(s, a, -5))
    uv.setY(i, 1 - uv.getY(i))
  }
  geo.computeVertexNormals()
  mesh(parent, geo, material)
}

function bulkhead() {
  const c = canvas(2048, 2048)
  const rand = random(810)
  c.translate(1024, 1024)
  c.fillStyle = '#536370'
  c.fillRect(-1024, -1024, 2048, 2048)
  for (let r = 58; r < 1024; r += 26) {
    const n = r < 320 ? 96 : r < 650 ? 192 : 384
    const step = tau / n
    for (let i = 0; i < n; i++) {
      c.rotate(step)
      const shade = Math.round(
        193 -
          r * 0.069 +
          rand() * 37 +
          9 * Math.cos(i * 12 * step) +
          Math.sin(r * 0.028) * 11 -
          15 * Math.sin(i * step + 0.28),
      )
      c.beginPath()
      c.arc(0, 0, r + 25.45, 0, step - 0.00064)
      c.arc(0, 0, r, step - 0.00064, 0, true)
      c.closePath()
      c.fillStyle = 'rgb(' + shade + ',' + (shade + 11) + ',' + (shade + 21) + ')'
      c.fill()
      if (rand() < 0.18) {
        c.fillStyle = '#6b777d'
        c.fillRect(r + 1, 1, 17, 1.5)
      }
      if (rand() < 0.11) {
        c.fillStyle = rand() < 0.4 ? '#e3bb81' : '#c4dfdd'
        c.fillRect(r + 8, 4, 4, 1)
      }
    }
  }
  for (let i = 0; i < 96; i++) {
    c.rotate(tau / 96)
    c.fillStyle = '#60717e'
    c.fillRect(52, -2, 976, i % 6 === 0 ? 11 : 2)
    c.fillStyle = '#d5dfdf'
    c.fillRect(56, -1, 960, i % 6 === 0 ? 4 : 1)
    if (i % 4 === 0) {
      for (let j = 90; j < 1010; j += 24) {
        c.fillStyle = '#abb9bd'
        c.fillRect(j, -5, 18, 6)
        c.fillStyle = '#212f3a'
        c.fillRect(j, -4, 18, 2)
      }
    }
  }
  // Concentric expansion joints and groups of recessed service lights.
  for (const r of [138, 283, 488, 513, 742, 883, 945, 1001]) {
    c.beginPath()
    c.arc(0, 0, r, 0, tau)
    c.strokeStyle = '#304453'
    c.lineWidth = 9
    c.stroke()
    c.lineWidth = 2
    c.strokeStyle = '#e7eef2'
    c.stroke()
  }
  const glow = c.createRadialGradient(0, 0, 24, 0, 0, 964)
  glow.addColorStop(0, 'rgba(255,251,232,.89)')
  glow.addColorStop(0.39, 'rgba(239,241,243,.25)')
  glow.addColorStop(1, 'rgba(232,247,255,0)')
  c.fillStyle = glow
  c.fillRect(-1024, -1024, 2048, 2048)
  return texture(c)
}

function end(parent: T.Group, sign: number, cap: T.Texture, beam: { value: T.Color }) {
  const root = group(parent, 0, R, (-sign * L) / 2)
  if (sign < 0) root.rotation.y = Math.PI
  const door = new T.MeshBasicMaterial({ map: cap })
  mesh(root, new T.CircleGeometry(R + 16, 256), door)
  const raised = new Batch(),
    glows = new Batch(undefined, flat(0xffffff))
  function rim(r: number, w: number, z: number, col: number) {
    mesh(root, new T.RingGeometry(r - w, r, 256), flat(col), 0, 0, z)
  }
  for (const r of [650, 1100, 1430, 3400, 6100, 8780, 11100, 11800]) {
    rim(r, 89, 18, 0x3e4d59)
    rim(r - 10, 26, 24, 0x9eabb3)
    rim(r - 63, 11, 26, 0xe9d4a8)
  }
  for (let i = 0; i < 96; i++) {
    const a = (i * tau) / 96,
      major = i % 6 === 0
    function place(
      b: Batch,
      r: number,
      z: number,
      w: number,
      h: number,
      depth: number,
      col: number,
      offset = 0,
    ) {
      b.add(
        Math.cos(a) * r - Math.sin(a) * offset,
        Math.sin(a) * r + Math.cos(a) * offset,
        z,
        w,
        h,
        depth,
        col,
        0,
        a,
      )
    }
    place(raised, 6650, 36, 10600, major ? 72 : 11, major ? 91 : 15, 0x627680)
    if (major) {
      place(raised, 6600, 85, 10500, 44, 78, 0xd3dada)
      for (let j = 0; j < 18; j++) {
        place(raised, 1700 + j * 576, 89, 340, 125, 99, 0x8a9291)
        place(glows, 1700 + j * 576, 145, 245, 33, 7, j % 4 === 0 ? 0xffc67a : 0xd5f7ff)
      }
    }
    place(raised, 11240, 105, 1260, 212, 198, 0x253642)
    place(raised, 11120, 189, 502, 167, 129, 0x93a09f)
    place(glows, 11358, 235, 77, 137, 21, 0xffcf8a)
    place(raised, 1210, 106, 542, 56, 186, 0x9ca8ad)
  }
  // The end-wall plazas are visible at street scale from their platforms.
  // Wrap a bank of loading doors around the cap, numbered in map order.
  const titles = canvas(768, 128 * berths.length)
  const geometry = new T.BufferGeometry(),
    positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (const [i, s] of berths.entries()) {
    const a = (sign * s) / R
    const sin = Math.sin(a),
      cos = Math.cos(a)
    const at = (x: number, h: number, z: number): [number, number, number] => [
      sin * (R - h) + x * cos,
      -cos * (R - h) + x * sin,
      z,
    ]
    const plate = (
      x: number,
      h: number,
      z: number,
      w: number,
      y: number,
      d: number,
      tint: number,
      lit = false,
    ) => (lit ? glows : raised).add(...at(x, h, z), w, y, d, tint, 0, a)
    plate(0, 440, 219, 1050, 880, 425, 0x293a49)
    plate(0, 490, 452, 842, 483, 135, 0x172433)
    plate(0, 750, 510, 832, 39, 50, 0xffc974, true)
    // Recessed shutters, signal slits, buttresses and illuminated loading lanes.
    for (let j = -3; j <= 3; j++) {
      const x = j * 142
      plate(x, 87, 433, 128, 172, 6, 0x0f2330)
      for (let row = 0; row < 11; row++)
        plate(x, 7 + row * 13, 437, 114, 11.7, 3, row % 3 ? 0x45606b : 0x36505c)
      for (const r of [-1, 1]) {
        plate(x + 63 * r, 105, 439, 7.5, 202, 14, 0x8e9da3)
        plate(x + 59 * r, 78, 448, 1.3, 126, 2, 0x9ce8ec, true)
        plate(x + 34 * r, 10, 548, 2, 3.4, 212, 0xf6bd74, true)
        for (let k = 0; k < 5; k++) plate(x + 46 * r, 28, 473 + k * 39, 3, 48, 6, 0x4e606c)
      }
      plate(x, 152, 444, 122, 9, 24, 0x273949)
      plate(x, 147, 451, 96, 1.55, 7, 0xffd38c, true)
      plate(x, 7, 548, 113, 5.2, 213, 0x334757)
      plate(x, 236, 446, 136, 11, 28, 0x8a8e89)
      if (j) for (let k = 0; k < 5; k++) plate(x - 44 + k * 22, 191, 436, 19, 17, 6, 0x566c78)
    }
    for (let k = -8; k <= 8; k++) {
      const x = k * 47
      plate(x, 496, 522, 33, 463, 21, 0x334c5a)
      plate(x - 16, 480, 536, 2, 328, 4, 0x88b8be, true)
      for (let j = 0; j < 7; j++) plate(x, 286 + 65 * j, 534, 38, 5, 9, 0x60717b)
    }
    const row = i * 128
    titles.fillStyle = '#101f2e'
    titles.fillRect(0, row, 768, 128)
    titles.fillStyle = '#ffcf84'
    titles.fillRect(0, row, 212, 128)
    titles.font = 'bold 88px system-ui'
    titles.fillStyle = '#183344'
    titles.fillText((sign < 0 ? 'B' : 'T') + String(i + 1).padStart(2, '0'), 19, row + 95)
    titles.font = '600 57px system-ui'
    titles.fillStyle = '#cdece8'
    titles.fillText(sign < 0 ? '舰首   /   BOW' : '舰尾   /   AFT', 277, row + 84)
    const q = 4 * i
    for (const h of [175, 215])
      for (const x of [-120, 120]) {
        positions.push(...at(x, h, 459))
        uv.push(Number(x > 0), 1 - (i + Number(h === 175)) / berths.length)
      }
    indices.push(q, q + 1, q + 2, q + 2, q + 1, q + 3)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  mesh(root, geometry, new T.MeshBasicMaterial({ map: texture(titles) }))
  raised.build(root)
  glows.build(root)
  rim(928, 408, 226, 0x263641)
  rim(882, 64, 232, 0xf2f6ef)
  rim(666, 204, 288, 0x738797)
  rim(501, 30, 292, 0xd4edff)
  const corona = new T.ShaderMaterial({
    uniforms: { beam },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 v;void main(){
     v=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 v;uniform vec3 beam;void main(){
      float d=length(v);
      gl_FragColor=vec4(beam,1.1*exp(-6.*d)+2.49*exp(-50.*d*d));
    }`,
  })
  mesh(root, new T.PlaneGeometry(8900, 8900), corona, 0, 0, 748)
  return door.color
}
function spine(parent: T.Group, beam: { value: T.Color }) {
  const steel = new Batch(),
    glass = new Batch(undefined, flat(0xffffff))
  const shaft = group(parent, 0, R)
  function pipe(r: number, len: number, z: number, color: number) {
    const m = mesh(shaft, new T.CylinderGeometry(r, r, len, 32), flat(color), 0, 0, z)
    m.rotation.x = Math.PI / 2
  }
  pipe(129, L, 0, 0x253443)
  for (let z = -L / 2; z < L / 2; z += 1200) {
    for (let k = 0; k < 12; k++) {
      const a = (k * tau) / 12
      const add = (b: Batch, r: number, offset: number, w: number, h: number, l: number, color: number) =>
        b.add(r * Math.sin(a), -r * Math.cos(a), z + offset, w, h, l, color, 0, a)
      add(steel, 137, 600, 67, 32, 1198, k % 3 ? 0x78858a : 0x373f4a)
      add(glass, 154, 600, k % 3 ? 41 : 7, 6, 1090, k % 3 ? 0xfff8dd : 0xcff4ff)
      add(steel, 165, 52, 87, 48, 87, 0x546270)
      if (z % 6000 === 0) {
        add(steel, 221, 50, 106, 136, 210, 0x384753)
        add(glass, 294, 50, 86, 20, 22, 0xffc173)
      }
    }
  }
  for (const sign of [-1, 1]) {
    pipe(350, 2070, sign * 28965, 0x394655)
    for (let k = 0; k < 8; k++) pipe(393, 83, sign * (28000 + 240 * k), k % 3 ? 0x8796a3 : 0xdcefff)
  }
  steel.build(shaft)
  const lamps = glass.build(shaft)
  ;(lamps.material as T.MeshBasicMaterial).color.multiplyScalar(3.7)
  // Additive falloff, attached to the projected radius of the lamp.
  const halo = new T.ShaderMaterial({
    uniforms: { beam },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 v;void main(){
      v=uv; vec4 center=modelViewMatrix*vec4(0.,0.,position.y,1.);
      vec3 line=normalize(mat3(modelViewMatrix)*vec3(0.,0.,1.));
      vec3 side=normalize(cross(center.xyz,line));
      gl_Position=projectionMatrix*(center+vec4(side*position.x,0.));
    }`,
    fragmentShader: `varying vec2 v;uniform vec3 beam;void main(){
      float f=abs(v.x-.5)*2.;
      gl_FragColor=vec4(beam,.64*exp(-5.8*f)+1.16*exp(-21.*f));
    }`,
  })
  const glow = mesh(shaft, new T.PlaneGeometry(2820, L - 2450, 1, 48), halo)
  glow.frustumCulled = false
  halo.side = T.DoubleSide
  halo.forceSinglePass = true
  return (lamps.material as T.MeshBasicMaterial).color
}

function neighbourhood(parent: T.Group, atlas: Atlas, activeLine?: Line) {
  const facades = new T.MeshLambertMaterial()
  facades.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 mass; varying vec3 size; varying float towerMaterial;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      mass=position;
      towerMaterial=fract(dot(instanceMatrix[3].xz,vec2(.0781,.131)));
      size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    `,
      )
    shader.fragmentShader =
      'varying vec3 mass; varying vec3 size; varying float towerMaterial;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 side=(mass+.5)*size;
      float x=side.x+side.z;
      vec2 u=vec2(x/(2.78+1.84*towerMaterial),side.y*.246);
      vec2 t=abs(fract(u)-.5);
      vec2 px=fwidth(u);
      vec2 mask=1.-smoothstep(vec2(.34,.276)-px*.25,vec2(.428,.332)+px*.25,t);
      vec2 panel=floor(u);
      float seed=fract(sin(dot(panel+floor(towerMaterial*412.),vec2(43.122,14.78)))*14527.13);
      vec3 stone=mix(vec3(.63,.695,.71),vec3(1.12,1.04,.883),towerMaterial);
      vec3 pane=mix(vec3(.036,.121,.153),vec3(.315,.453,.497),seed*seed);
      float seam=fract(u.y*.167);
      float band=.76+.24*smoothstep(.026,.22,seam);
      vec3 c=mix(stone,pane,mask.x*mask.y);
      c+=vec3(.86,.52,.25)*step(.9,seed)*mask.x*mask.y;
      float solar=1.-smoothstep(.018,.052,abs(fract(u.x/4.)-.5));
      c*=1.-.34*solar*step(.52,towerMaterial);
      vec3 roof=mix(vec3(.37,.525,.418),vec3(.849,.91,.968),step(.46,towerMaterial));
      diffuseColor.rgb*=mass.y>=.4999?roof:c*(.59+.58*(mass.y+.5))*band;
    `,
      )
  }
  const local = random(6316)
  const drum = new Batch(new T.CylinderGeometry(0.5, 0.5, 1, 14), facades)
  const fins = new Batch()
  const city = new Batch(undefined, facades),
    lamps = new Batch(undefined, flat(0xffffff)),
    transit = new Batch()
  const put = (
    b: Batch,
    s: number,
    a: number,
    h: number,
    w: number,
    y: number,
    l: number,
    c: T.ColorRepresentation,
    rot = 0,
  ) => b.add(...point(s, a, h), w, y, l, c, rot, s / R)
  // Extrude only the roofs painted by the plan. Partition near detail
  // into districts so distant streets stay entirely in the atlas.
  const near = new Map<number, Batch>()
  for (const { s, a, h, w, d, color } of atlas.blocks) {
    if (h < 60) {
      const tile = Math.floor((s + C / 2) / 6000) + 16 * Math.floor((a + L / 2) / 6000)
      if (!near.has(tile)) near.set(tile, new Batch(undefined, facades))
      put(near.get(tile)!, s, a, h * 0.5 - 3, w, h + 6, d, color)
      continue
    }
    const width = w * 0.81,
      depth = d * 0.84
    if (Math.abs(s) < 5800 && Math.abs(a) < 5500) {
      const type = local()
      if (type < 0.46) {
        put(city, s, a, 0.181 * h, width, 0.362 * h, depth, color)
        const m = type > 0.18 ? 1 : -1
        for (const j of [-1, 1]) {
          const top = (j === 1 ? 1 : 0.74) * h
          const w0 = width * (j > 0 ? 0.46 : 0.37)
          const cx = s + j * width * 0.24 * m
          put(city, cx, a, top * 0.58, w0, top * 0.84, depth * 0.84, color)
          put(fins, cx, a, top - 0.97, w0 + 1.44, 2.76, depth * 0.87, 0xd4dacf)
          put(city, cx, a, top + 3.1, 0.61 * w0, 6.2, depth * 0.56, 0x496471)
          put(fins, cx, a + 0.414 * depth, top * 0.47, w0 * 0.11, top * 0.94, 3.42, 0xb9b192)
        }
      } else if (type < 0.67) {
        put(drum, s, a, h * 0.5, width, h, depth, color)
        for (let j = 0; j < 4; j++)
          put(drum, s, a, h * (0.25 + j * 0.25), width + 5, 3.28, depth + 5, 0xebe6cb)
        put(city, s + 0.305 * width, a, h * 0.44, width * 0.33, h * 0.88, depth * 0.7, 0x91a39b)
      } else {
        const delta = local() > 0.5 ? -1 : 1
        for (let i = 0; i < 3; i++) {
          const w1 = width * (1 - i * 0.145),
            d1 = depth * (1 - i * 0.12)
          put(city, s + i * delta * width * 0.072, a, (h * (i + 0.5)) / 3, w1, h / 3, d1, color)
          put(
            fins,
            s + i * delta * width * 0.072,
            a,
            (h * (i + 1)) / 3,
            w1 + 1.6,
            1.96,
            d1 + 1.8,
            0xb5c6c2,
          )
        }
      }
      if (h > 142) put(lamps, s, a, h + 1, width * 0.42, 1.24, depth * 0.29, 0xffdfa5)
    } else {
      put(city, s, a, h * 0.5 - 3, width, h + 6, depth, color)
      if (h > 120) {
        put(city, s, a, h + 4, width * 0.69, 8, depth * 0.75, 0x8b979a)
        put(lamps, s, a, h - 13, width + 1.4, 3, depth + 1.4, h > 220 ? 0xffc97a : 0xe7fdff)
      }
    }
  }
  fins.build(parent)
  drum.build(parent)
  for (const batch of near.values()) {
    const detail = batch.build(parent)
    detail.computeBoundingSphere()
    const center = detail.boundingSphere!.center
    detail.visible = center.lengthSq() < 8300 ** 2
    detail.userData.zone = center
  }
  // A passenger can now traverse several lines without rebuilding the city.
  const distant = new T.MeshLambertMaterial()
  // Only replace the coarse supports and buildings where a more detailed
  // station is present. Never cut a hole in a line at the active station.
  distant.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    vec3 separation = instanceMatrix[3].xyz - cameraPosition;
    if(dot(separation,separation) < 1080.*1080.)gl_Position=vec4(2.,2.,2.,1.);
    `,
    )
  }
  const detail = new Batch(undefined, distant)
  for (const s of axialLines) {
    put(transit, s, 0, axialHeight - 2.3, 11.2, 2, L, 0x536b78)
    for (const side of [-1, 1])
      put(lamps, s + side * 4.72, 0, axialHeight - 0.69, 1.22, 0.81, L, 0xffcc7b)
    for (let z = -29943; z < 30000; z += 118)
      if (!rings.some((a) => Math.abs(a - z) < 22))
        put(activeLine ? detail : transit, s, z, 26.3, 4.6, 61, 5.4, 0xa6acac)
  }
  for (const a of rings) {
    const segments = 640
    for (let i = 0; i < segments; i++) {
      const s = ((i + 0.5) * C) / segments
      put(activeLine ? detail : transit, s, a, 14, 5.4, 35, 4.6, 0xb6b6af)
    }
  }
  for (const { s, a } of [...interchanges, ...parkStops, ...branches]) {
    const localStop = !!activeLine
    const body = localStop ? detail : transit
    const light = localStop ? detail : lamps
    const hub = axialLines.includes(s)
    put(body, s, a, 14, 49, 34, 36, 0x304351)
    put(body, s, a, ringHeight - 0.7, 94, 1.48, 28, 0xa3abab)
    put(body, s, a, ringHeight + 5.1, 92, 0.76, 27, 0xe6e5da)
    for (const side of [-1, 1]) put(light, s, a + side * 13, ringHeight + 4.67, 91, 0.55, 1.8, 0xffe8aa)
    if (hub) {
      put(body, s, a, 47, 29, 20, 29, 0x415766)
      put(body, s, a, axialHeight - 1, 30, 2.1, 94, 0xbdc4c0)
      put(body, s, a, axialHeight + 5.1, 28, 1.5, 92, 0xe6ece7)
      for (const side of [-1, 1])
        put(light, s + side * 13, a, axialHeight + 4.57, 1.8, 0.74, 91, 0xffd88f)
    }
  }
  if (activeLine) detail.build(parent)
  city.build(parent)
  transit.build(parent)
  lamps.build(parent)
}

export function cylinder(atlas: Atlas, activeLine?: Line) {
  const world = new T.Scene(),
    root = group(world)
  world.background = new T.Color(0x8ba5b4)
  world.fog = new T.FogExp2(0xb2c5ce, 0.0000142)
  const key = new T.DirectionalLight(0xffeccb, 2.1)
  key.position.set(3, 5, 2)
  const ambient = new T.AmbientLight(0xc5d9fa, 1.48)
  world.add(ambient, key)
  const land = ground(atlas.ctx)
  shell(root, land)
  const disk = bulkhead()
  const beam = { value: new T.Color() }
  const ends = [end(root, 1, disk, beam), end(root, -1, disk, beam)]
  const axis = spine(root, beam)
  const fog = world.fog.color
  const clouds = cloudBelts(root)
  const rails = orbitalTracks(root, !!activeLine)
  function irradiate(light: Daylight) {
    clouds.color.value.copy(light.haze).lerp(light.beam, 0.27).multiplyScalar(light.fill)
    clouds.key.value.copy(light.direction)
    land.uniforms.groundLight.value.copy(light.direct).lerp(light.sky, 0.47).multiplyScalar(light.fill)
    land.uniforms.mist.value.copy(light.haze).multiplyScalar(0.55 * light.fill)
    land.uniforms.night.value = light.lamps
    rails.material.color
      .copy(light.sky)
      .lerp(light.direct, 0.38)
      .multiplyScalar(0.54 + 0.84 * light.fill)
    ambient.color.copy(light.sky)
    ambient.intensity = 1.54 * light.fill
    key.color.copy(light.direct)
    key.intensity = 2.18 * light.power
    key.position.copy(light.direction)
    fog.copy(light.haze).multiplyScalar(0.42 + 0.35 * light.fill)
    for (const tint of ends) tint.copy(light.cap).multiplyScalar(0.38 + 0.63 * light.fill)
    beam.value.copy(light.beam).multiplyScalar(0.18 + 1.24 * light.power)
    axis.copy(beam.value).multiplyScalar(3.6)
  }
  irradiate(sunlight(12))
  const junctions = new T.Mesh(linkGeometry(!!activeLine), rails.material)
  junctions.name = 'Rama • district approaches and crossover ramps'
  root.add(junctions)
  neighbourhood(root, atlas, activeLine)
  const transit = districtTransit(root, activeLine)
  transit(0)
  return Object.assign(world, { transit, irradiate, rails })
}
export type Cylinder = ReturnType<typeof cylinder>
