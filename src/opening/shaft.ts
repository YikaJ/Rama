import * as T from 'three'
import { Kit, vec, grainMap, glow } from './fabric'
import { plumeGeometry } from '../models/plasma'
import { m as hull, tau } from '../models/parts'
import { random } from '../models/structure'
import { outlet } from '../models/cityDrive'

// A screen-facing 57 × 46 m cooling cassette on the original shaft.
// Instances come from the structural asset, including its staggered heights.
export function cladding(hub: T.Object3D, azimuth: number) {
  const poses: T.Matrix4[] = [],
    hot: T.Matrix4[] = [],
    plain: T.Matrix4[] = []
  const rand = random(303),
    size = vec(),
    q = new T.Quaternion(),
    position = vec(),
    matrix = new T.Matrix4()
  for (const o of hub.children) {
    if (!(o instanceof T.InstancedMesh)) continue
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix)
      matrix.decompose(position, q, size)
      if (Math.abs(size.x - 57) > 0.01 || Math.abs(size.y - 46) > 0.01 || Math.abs(size.z - 149) > 0.01)
        continue
      const angle = Math.atan2(position.x, position.z)
      if (Math.abs(Math.atan2(Math.sin(angle - azimuth), Math.cos(angle - azimuth))) > 1.65) continue
      if (position.y < -3050 || position.y > -1370) continue
      const p = position.clone().addScaledVector(vec(0, 0, 1).applyQuaternion(q), 74.55)
      const pose = new T.Matrix4().makeRotationFromQuaternion(q).setPosition(p)
      poses.push(pose)
      ;(rand() < 0.37 ? hot : plain).push(pose)
    }
  }
  const station = new T.Group()
  station.name = 'propulsion cooling / outboard 03'
  const weld = (kit: Kit, list: T.Matrix4[]) => {
    for (const part of kit.build('cassette').children as T.Mesh[]) {
      const mesh = new T.InstancedMesh(part.geometry, part.material, list.length)
      list.forEach((p, i) => {
        mesh.setMatrixAt(i, p)
        if (part.material === hull.ivory) {
          const e = p.elements
          const oxide = 0.57 + 0.23 * Math.sin(e[13] * 0.015) + 0.17 * rand()
          mesh.setColorAt(i, new T.Color(oxide, oxide * 0.96, oxide * 0.9))
        }
      })
      station.add(mesh)
    }
  }
  const light = glow(0xffd09a, 2.33),
    cool = glow(0xc2e9fd, 1.63)
  const k = new Kit(),
    a = new Kit(),
    b = new Kit()
  k.box(hull.dark, [0, 0, 0.016], [55, 45.92, 0.024])
  k.box(hull.alloy, [0, -0.21, 0.061], [45.75, 44, 0.063])
  // Recessed seal, two neighbouring ceramic tiles and an access spine.
  for (const side of [-1, 1]) {
    k.box(hull.ivory, [side * 13.55, 3.45, 0.144], [17.72, 34.55, 0.128])
    k.box(hull.grey, [side * 13.55, -17.7, 0.136], [17.62, 7.07, 0.128])
    k.box(hull.alloy, [side * 26.87, 0, 0.71], [1.8, 46.24, 1.39])
    k.box(hull.dark, [side * 25.34, -4, 0.418], [1.23, 29, 1.24])
    k.box(hull.black, [side * 4.47, -1, 0.151], [0.21, 42, 0.117])
    for (let i = 0; i < 4; i++)
      k.box(hull.dark, [side * 13.55, -7.014 + 7.01 * i, 0.214], [17.83, 0.148, 0.025])
    for (let i = 0; i < 3; i++) k.box(hull.alloy, [side * 24.4, i * 17 - 17, 1.3], [6.7, 1.37, 0.72])
    k.box(hull.dark, [side * 13.327, -9.95, 0.215], [5.69, 2.61, 0.093])
    k.box(hull.grey, [side * 13.327, -9.95, 0.27], [5.08, 0.37, 0.139])
    k.box(hull.alloy, [side * 6.368, 3.44, 0.233], [0.174, 34.09, 0.071])
    k.box(hull.black, [side * 2.258, 0, 0.17], [0.62, 44.03, 0.157])
    k.box(hull.copper, [side * 1.736, 1, 0.265], [0.29, 42.56, 0.408])
    k.box(hull.ivory, [side * 3.055, 0, 0.42], [0.43, 46, 0.57])
    for (let j = 0; j < 6; j++) k.box(hull.dark, [side * 2.557, j * 7 - 17, 0.64], [3.11, 0.55, 0.4])
    a.box(hull.orange, [side * 12.59, 16.72, 0.33], [14.78, 1.807, 0.223])
    a.box(hull.black, [side * 12.59, 11.12, 0.317], [9.21, 5.24, 0.188])
    for (let j = 0; j < 5; j++)
      a.box(hull.grey, [side * 12.59, 9.21 + j * 0.945, 0.611], [8.84, 0.351, 0.517])
    b.box(hull.white, [side * 10.207, -4.684, 0.346], [6.44, 21.57, 0.153])
    b.box(hull.dark, [side * 19.87, 17.57, 0.343], [3.64, 4.88, 0.202])
    b.box(hull.grey, [side * 20.41, 3.04, 0.406], [2.36, 22.25, 0.714])
    for (let j = 0; j < 5; j++)
      b.box(j === 3 ? cool : hull.alloy, [side * 19.91, 16.13 + j * 0.69, 0.61], [3.49, 0.306, 0.58])
  }
  k.box(hull.dark, [0, 0, 0.237], [1.38, 46, 0.38])
  k.box(hull.alloy, [0, 0, 0.45], [0.65, 46, 0.31])
  k.box(hull.black, [0, -21.87, 0.36], [48, 0.823, 0.5])
  for (let j = -3; j <= 3; j++) {
    k.box(hull.grey, [0, j * 6, 0.64], [2.162, 0.447, 0.299])
    k.box(j < 0 ? cool : light, [0.915, j * 6, 0.62], [0.192, 0.388, 0.206])
  }
  a.box(hull.orange, [-26.91, 6.5, 1.559], [1.91, 17, 0.18])
  a.box(light, [-26.91, -0.67, 1.72], [0.919, 3.36, 0.26])
  weld(k, poses)
  weld(a, hot)
  weld(b, plain)
  // Multi-storey bypass pipes are continuous across module boundaries.
  const columns = new Map<number, { bottom: number; top: number }>()
  for (const p of poses) {
    const e = p.elements,
      angle = Math.atan2(e[12], e[14])
    const id = Math.round((angle * 22) / tau)
    const col = columns.get(id) ?? { top: -Infinity, bottom: Infinity }
    col.bottom = Math.min(col.bottom, e[13] - 23)
    col.top = Math.max(col.top, e[13] + 23)
    columns.set(id, col)
  }
  const pipes = new Kit()
  for (const [id, { top, bottom }] of columns) {
    pipes.frame((id * tau) / 22, () => {
      const h = top - bottom,
        mid = (top + bottom) * 0.5
      for (const side of [-1, 1]) {
        for (const [i, r] of [4.6, 2.76, 1.605].entries()) {
          const x = side * [34, 42.6, 47.79][i],
            z = 481 - i * 5
          pipes.strut(
            i === 0 ? hull.grey : i === 1 ? hull.copper : hull.alloy,
            [x, bottom, z],
            [x, top, z],
            r,
            10,
          )
        }
        pipes.box(hull.dark, [side * 38.69, mid, 454], [26, h, 22])
        for (let j = 0; j < h - 14; j += 53) {
          const y = bottom + 12 + j
          pipes.box(hull.alloy, [side * 36.43, y, 478], [25, 4.23, 19])
          pipes.box(hull.dark, [side * 36.43, y, 489], [21, 2.04, 4])
          if (rand() < 0.37) pipes.box(light, [side * 32.17, y, 491.2], [3.2, 0.696, 0.84])
          pipes.strut(hull.alloy, [side * 49, y, 462], [side * 64, y + 37, 414], 1.97, 6)
        }
      }
    })
  }
  station.add(pipes.build('cooling return lines'))
  station.traverse((node) => {
    node.castShadow = false
    node.receiveShadow = false
  })
  return station
}

export function shutdownPlume() {
  const group = new T.Group()
  group.position.y = outlet
  group.rotation.x = Math.PI / 2
  const time = { value: 0 },
    thrust = { value: 1 }
  const shape = plumeGeometry(96, 48)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    uniforms: { time, thrust, grain: { value: grainMap() } },
    vertexShader: `
     uniform float time,thrust;
     varying vec3 p;varying float radial;
     #include <common>
     #include <logdepthbuf_pars_vertex>
     void main(){
       float y=position.z;
       p=vec3(normalize(position.xy),y);
       vec3 q=position;
       q.xy*=1.+(.17*sin(y*26.-.81*time)+.055*cos(y*47.-1.67*time))*smoothstep(0.,.28,y)+.47*y;
       q.xy*=.7+.3*thrust;
       vec4 mv=modelViewMatrix*vec4(q,1.);
       radial=abs(dot(normalize(normalMatrix*vec3(p.xy,0.)),normalize(-mv.xyz)));
       gl_Position=projectionMatrix*mv;
       #include <logdepthbuf_vertex>
     }`,
    fragmentShader: `
     uniform sampler2D grain;
     varying vec3 p;varying float radial;
     uniform float time,thrust;
     #include <logdepthbuf_pars_fragment>
     void main(){
       #include <logdepthbuf_fragment>
       float a=atan(p.y,p.x)/6.283185+.5;
       vec2 uv=vec2(a,p.z-.257*time);
       vec3 n=texture2D(grain,uv*vec2(1.,.041)).rgb;
       vec3 fine=texture2D(grain,uv*vec2(2.,.314)).rgb;
       float rays=.14+.44*n.r+.4*n.g+.11*fine.b;
       float y=max(0.,p.z-.024);
       float shock=.7+.21*sin(y*38.-time*1.37)+.09*cos(y*114.-time*3.);
       float intensity=pow(radial,2.3)*exp(-y*6.25)*shock*rays;
       float heat=exp(-y*34.)*radial;
       vec3 color=mix(vec3(.114,.467,1.46),vec3(1.34,1.82,2.28),heat);
       gl_FragColor=vec4(color*intensity*thrust*1.31,1.);
     }`,
  })
  for (const [i, w] of [468, 361, 214].entries()) {
    const jet = new T.Mesh(shape, material)
    jet.position.z = -86
    jet.scale.set(w, w, 2550 - i * 305)
    group.add(jet)
  }
  return {
    group,
    update(real: number, ignition: number) {
      time.value = real
      thrust.value = ignition
      group.visible = ignition > 0.002
      group.scale.z = 0.55 + 0.45 * ignition
    },
  }
}
