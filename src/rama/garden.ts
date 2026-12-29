import { clockTower } from './clocktower'
import { neighbourhood } from './quarter'
import { districtShade } from '../lighting/district'
import { precinct } from './precinct'
import { canopy } from './canopy'
import { memorial } from './memorial'
import { horizon } from './horizon'
import { assembly } from './assembly'
import { fountain } from './fountain'
import { grove } from './grove'
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { canvas, texture, Batch, group, mesh, stone, flat, ring } from './kit'
import { random, tau, fountainZ, cells } from './plan'
import { groundAt } from './grade'
import { turf, promenade, meadow, islandGeometry, parkMaps } from './ground'
import { siteLight } from '../lighting/exterior'
import type { Uniforms } from '../lighting/surfaces'
import { pavilion } from './villa'
import { grainMap } from '../opening/fabric'
import type { Quality } from '../quality'
import { profiles } from '../quality'
import { finish, remembrance, softContacts, parkServices, basinRim } from './landscape'

const waterX = 178
const sides = [-1, 1]
// A canopy is made of crossed sprays of individual leaves. Their alpha
// silhouette casts shadows into the lawn and the lake instead of a sphere.
function leaves() {
  const c = canvas(256, 256),
    r = random(280)
  for (let i = 0; i < 90; i++) {
    const a = r() * tau,
      d = Math.sqrt(r()) * 0.79,
      x = 128 + 116 * d * Math.cos(a),
      y = 128 + 126 * d * Math.sin(a)
    for (let j = 0; j < 76; j++) {
      const u = x + (r() + r() - 1) * 34,
        v = y + (r() + r() - 1) * 32,
        brightness = (1 - v / 265) * 114 + r() * 89 + 56
      c.beginPath()
      c.ellipse(u, v, 2 + r() * 3, 1.03 + r() * 2.1, r() * 3.14, 0, tau)
      c.fillStyle = 'rgb(' + brightness + ',' + brightness + ',' + brightness + ')'
      c.fill()
    }
  }
  const map = texture(c)
  map.anisotropy = 1
  const mat = new T.MeshLambertMaterial({ map, side: T.DoubleSide, alphaTest: 0.51 })
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight+=diffuseColor.rgb*.5;\n#include <opaque_fragment>',
    )
  }
  return mat
}

function orchards(root: T.Group, shadeTree: ReturnType<typeof turf>['shadeTree'], sprays: Batch) {
  const { trees, r } = grove()
  const { bark, barkN } = parkMaps()
  const trunk = new T.MeshStandardMaterial({ map: bark, normalMap: barkN, roughness: 0.89 })
  trunk.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <uv_vertex>',
      `
     #include <uv_vertex>
     vec2 dim=vec2(5.94*length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
     vMapUv=vNormalMapUv=uv*dim*.77;
    `,
    )
  }
  const crowns = canopy(root, trunk)
  const wood = new Batch(new T.CylinderGeometry(0.55, 1, 1, 10, 1, true), trunk)
  const contacts = softContacts()
  const patch = random(172)
  const roots = new Batch(new T.CylinderGeometry(0.16, 1, 1, 7, 1, true))

  for (const tree of trees) {
    const { x, z, h, f, color, bed, onIsland, branches } = tree
    if (Math.abs(x) < 46 && z >= -111 && z <= 102) {
      shadeTree(x, z, h * 0.33)
      // A root flare sinks into the bed. Small groups of understorey
      // foliage occupy the lee side rather than circling every trunk.
      roots.add(x, bed + 0.015 * h, z, 0.047 * f, 0.15 * h, 0.05 * f, 0x4e3925)
      for (let i = 0; i < 12; i++) {
        const a = patch() * 4.92 + x,
          d = 0.18 + patch() * 1.33
        const u = x + Math.sin(a) * d,
          v = z + Math.cos(a) * d,
          w = 0.44 + patch() * 0.93
        if (Math.abs(u) < 17.5 || Math.abs(Math.abs(v) - 41) < 2.1) continue
        const y = groundAt(u, v)
        for (let j = 0; j < 3; j++)
          sprays.add(
            u,
            y + 0.14 * w,
            v,
            w,
            0.71 * w,
            1,
            [0x69803a, 0x7e9149, 0x436734][i % 3],
            a + j * 1.05,
            patch() - 0.5,
            patch() * 0.84,
          )
      }
    } else if (!onIsland) contacts.add(x, 0.017, z, h * 0.74, 1, h * 0.74, 0xffffff)
    wood.add(x, bed + h * 0.222, z, f * 0.027, h * 0.53, f * 0.028, 0xf4e3cf)
    const near = Math.abs(x) < 25 && z < 47 && z > -61
    if (near) crowns.branch(tree)
    for (const { cx, cy, cz, a, rad, l, w, leaves } of branches) {
      wood.add(
        (x + cx) * 0.5,
        bed + (cy + h * 0.34) * 0.5,
        (z + cz) * 0.5,
        0.013 * f,
        l,
        0.013 * f,
        0xeadcc7,
        0,
        -Math.atan2(Math.cos(a) * rad, cy - h * 0.34),
        Math.asin((Math.sin(a) * rad) / l),
      )

      for (const [height, yaw, tilt, roll] of near ? leaves.slice(0, 3) : leaves)
        sprays.add(
          cx,
          cy + bed,
          cz,
          w * (near ? 0.82 : 1.27),
          height * (near ? 0.66 : 1),
          1,
          color,
          yaw,
          tilt,
          roll,
        )
    }
  }
  for (const s of sides)
    for (let j = 0; j < 103; j++) {
      const px = 138.25 + j * 0.183
      const z = fountainZ + s * 3.43 + r() * 0.6 - 0.3
      for (let i = 0; i < 6; i++)
        sprays.add(
          px,
          0.425,
          z,
          1.53,
          1 + r() * 0.5,
          1,
          [0x3e6c38, 0x46713a, 0x608040][i % 3],
          r() * tau,
          r() * 0.34,
          (r() - 0.5) * 0.95,
        )
    }
  wood.build(root, true)
  roots.build(root, true)
  contacts.build(root)
  return crowns.finish()
}

function water(root: T.Group, groundCover: T.Group) {
  const pond = new Reflector(new T.PlaneGeometry(264, 360), {
    textureWidth: 640,
    textureHeight: 384,
    multisample: 0,
    color: 0x27747d,
    shader: {
      uniforms: {
        tDiffuse: { value: null },
        color: { value: null },
        textureMatrix: { value: null },
        noiseTex: { value: null },
        time: { value: 0 },
      },
      vertexShader: `uniform mat4 textureMatrix;varying vec4 q;varying vec3 p;
      void main(){
       p=(modelMatrix*vec4(position,1.)).xyz;
       q=textureMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `varying vec4 q; varying vec3 p;
      uniform sampler2D tDiffuse,noiseTex;
      uniform float time;
      uniform vec3 color;
      void main(){
       vec3 v=normalize(cameraPosition-p);
       vec2 uv=p.xz*vec2(.0021,.0042);
       vec2 n=texture2D(noiseTex,uv+time*.0009).rg+texture2D(noiseTex,uv*2.2-time*.001).gb-1.;
       vec3 N=normalize(vec3(n.x*.18,1.,n.y*.14));
       float f=.13+.56*pow(1.-max(v.y,0.),2.);
       vec3 c=texture2D(tDiffuse,q.xy/q.w+n*vec2(.004,.013)).rgb;
       float sun=pow(max(0.,dot(reflect(-v,N),normalize(vec3(.77,.67,-.39)))),195.);
       float r=length((p.xz-vec2(178.,-28.))/vec2(61.,31.72));
       float wake=exp(-abs(r-1.)*18.);
       float shelf=smoothstep(.98,1.17,r);
       gl_FragColor=vec4(mix(mix(vec3(.044,.29,.235),color*.61,shelf)*(.95+n.y*.22),c,f*.79)+sun*1.21+vec3(.21,.39,.32)*wake*(.55+n.x),1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }`,
    },
  })
  const shader = pond.material as T.ShaderMaterial
  shader.uniforms.noiseTex.value = grainMap()
  pond.rotation.x = -Math.PI / 2
  pond.position.set(waterX, -0.68, fountainZ)
  root.add(pond)
  const reflect = pond.onBeforeRender
  const lakeDirection = new T.Vector3()
  const view = new T.Matrix4(),
    project = new T.Matrix4()
  pond.onBeforeRender = (renderer, scene, camera, ...args) => {
    if (
      camera.position.y < 0 ||
      scene.overrideMaterial ||
      (camera.position.x > 167 &&
        camera.position.x < 196 &&
        camera.position.y < 4 &&
        Math.abs(camera.position.z - fountainZ) < 14)
    )
      return
    if (
      camera.position.x < 32 &&
      camera.position.y < 3.2 &&
      camera.getWorldDirection(lakeDirection).x < -0.34
    )
      return
    if (
      project.equals(camera.projectionMatrix) &&
      view.elements.every(
        (v, i) => Math.abs(v - camera.matrixWorld.elements[i]) < (i < 12 ? 0.001 : 0.012),
      )
    )
      return
    view.copy(camera.matrixWorld)
    project.copy(camera.projectionMatrix)
    // The grass and small flowers sit below the parapet from the reflected
    // eye. Skip their instances when moving the 640 × 384 lake camera.
    groundCover.visible = false
    try {
      reflect.call(pond, renderer, scene, camera, ...args)
    } finally {
      groundCover.visible = true
    }
  }
  return (t: number) => {
    shader.uniforms.time.value = t
  }
}

function architecture(
  root: T.Group,
  grassMat: T.MeshStandardMaterial,
  sky: T.CubeTexture,
  foliage: T.Material,
) {
  const wall = 0xeee9d8,
    brass = 0xcaaa74,
    glass = 0x284254
  const b = new Batch(),
    pillars = new Batch(new T.CylinderGeometry(1, 1, 1, 10))
  const z = fountainZ
  const lifts = assembly(root, sky, foliage)
  // The villa faces the assembly across the reservoir. The near and far
  // bridges terminate at the two ends of the island's promenade.
  for (const s of sides) {
    b.add(waterX + s * 94, -0.19, z, 76, 0.33, 4.2, wall)
    for (const t of sides) {
      b.add(waterX + s * 94, 0.86, z + t * 1.99, 76, 0.075, 0.075, brass)
      for (let j = 0; j < 11; j++)
        b.add(waterX + s * (57 + j * 7.4), 0.4, z + t * 1.99, 0.083, 0.976, 0.083, glass)
    }
  }
  const island = mesh(root, new T.CylinderGeometry(61, 61, 1.96, 124), stone(0xdad9c7), waterX, -1, z)
  island.scale.z = 0.52
  const islandLawn = mesh(root, islandGeometry(), grassMat, waterX, 0, z)
  islandLawn.receiveShadow = islandLawn.castShadow = true
  const loop = ring(root, 57, 2.9, 0.012, stone(0x68604d), z)
  loop.scale.y = 0.52
  loop.position.x = waterX
  loop.receiveShadow = true
  b.add(waterX, 0.036, z, 120, 0.063, 4.28, wall)
  // Quays, parallel footpaths and a low lakeside rail.
  for (const s of sides) {
    b.add(waterX + s * 132, -0.42, z, 1.2, 1.04, 360, 0xb4ae93)
    b.add(waterX + s * 135, 0.03, z, 5.2, 0.089, 360, 0xbcb99c)
    b.add(waterX, -0.42, z + s * 180, 264, 1.04, 1.2, 0xb4ae93)
    b.add(waterX, 0.03, z + s * 183, 276, 0.089, 5.25, 0xbcb99c)
    for (let i = -29; i <= 29; i++)
      if (i) {
        pillars.add(waterX + s * 132.55, 0.64, z + 6 * i, 0.091, 1.24, 0.091, brass)
        b.add(waterX + s * 132.55, 1.22, z + 6 * i, 0.096, 0.095, 6, brass)
      }
  }
  const chronometer = clockTower(root, sky)
  b.build(root, true)
  pillars.build(root, true)
  return (t: number) => {
    lifts(t)
    chronometer(t)
  }
}

function office(root: T.Group) {
  const frame = new Batch()
  const x = -51,
    z = fountainZ
  frame.add(x - 6, 7.65, z, 14, 15.72, 29, 0x244451)
  for (let i = 0; i < 4; i++) frame.add(x - 5, 3.7 * i, z, 16, 0.5, 30, 0xe1dcd1)
  for (let j = -4; j <= 4; j++) frame.add(x + 0.72, 7.76, z + j * 3.48, 0.85, 15.52, 0.74, 0xe1dcd1)
  frame.add(x - 11, 18, z, 1, 8, 29, 0xc5bba7)
  for (const side of sides) frame.add(x - 5, 18.25, z + side * 14.5, 12, 7, 0.5, 0xdcd4bd)
  frame.add(x - 4, 15.75, z, 12, 0.46, 29, 0xe1dcd1)
  frame.add(x - 4, 22, z, 12, 0.8, 29, 0xe1dcd1)
  for (let i = -3; i < 3; i++) {
    frame.add(x + 1.82, 19, z + 4.8 * i + 2.4, 0.23, 6, 0.16, 0x4b4e48)
  }
  frame.add(x + 1.82, 16.3, z, 0.23, 0.45, 29, 0x434744)
  frame.add(x, 16.37, z, 1.19, 0.76, 2.65, 0x553a2e)
  frame.add(x, 16.785, z, 1.32, 0.079, 2.74, 0xaf8a58)
  frame.add(x, 16.86, z, 0.69, 0.07, 0.61, 0x29384c)
  frame.add(x, 16.909, z, 0.56, 0.016, 0.45, 0xefe6cb)
  const c = canvas(800, 1060)
  c.fillStyle = '#fffcf0'
  c.fillRect(0, 0, 800, 1060)
  c.fillStyle = '#1d3948'
  c.fillRect(70, 95, 660, 3)
  c.font = '28px monospace'
  c.fillText('RAMA    /    04                    2893', 70, 76)
  c.font = '500 60px "Songti SC",serif'
  c.fillText('第四航程总负责人', 70, 279)
  c.font = '600 98px "Songti SC",serif'
  c.fillText('季熔', 70, 446)
  c.font = '28px sans-serif'
  c.fillText('西比尔计划     ·     第三次唤醒', 70, 961)
  const page = mesh(
    root,
    new T.PlaneGeometry(0.41, 0.539),
    new T.MeshBasicMaterial({ map: texture(c) }),
    x,
    16.919,
    z,
  )
  page.rotation.order = 'YXZ'
  page.rotation.set(-Math.PI / 2, -Math.PI / 2, 0, 'YXZ')
  frame.build(root, true)
}

// Reflections reuse an environment probe. The direct view projects the
// moving city separately from grass, water, buildings and the actors.
export function garden(renderer: T.WebGLRenderer, city: T.Scene, quality: Quality, interior = false) {
  const sky = new T.WebGLCubeRenderTarget(quality === 'low' ? 512 : 1024, {
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  })
  const probe = new T.CubeCamera(3, 79000, sky)
  probe.position.set(0, 4, 0)
  probe.update(renderer, city)
  const scene = new T.Scene(),
    root = group(scene)
  scene.environment = sky.texture
  const skyline = horizon(renderer, city, root, sky.texture, quality)
  scene.fog = new T.FogExp2(0x849eb1, 0.000883)
  const sun = new T.DirectionalLight(0xffe7bb, 3.05)
  const ambient = new T.HemisphereLight(0xd5ebff, 0x857a70, 1.23)
  sun.castShadow = true
  sun.shadow.bias = -0.00016
  sun.shadow.normalBias = 0.026
  const resolution = Math.min(3072, profiles[quality].shadow)
  sun.shadow.mapSize.set(resolution, resolution)
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 420 })
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(ambient, sun, sun.target)
  const { grass, shadeTree } = turf(root)
  promenade(root)
  const inlays = new Batch(undefined, finish('metal'))
  for (const side of sides) {
    for (let i = 0; i < 32; i++)
      inlays.add(118 + i * 1.575, 0.079, -28 + side * 2.06, 1.564, 0.037, 0.083, 0xb39567)
  }
  inlays.build(root, true)
  const foliage = leaves()
  const buildings = group(root)
  const lifts = architecture(buildings, grass, sky.texture, foliage)
  neighbourhood(buildings, foliage)
  const iris = pavilion(root, foliage, interior)
  memorial(root)
  const foreground = group(root)
  remembrance(foreground)
  const groundCover = group(root)
  const updateGrass = meadow(groundCover, quality)
  const sprays = new Batch(new T.PlaneGeometry(), foliage)
  precinct(buildings, sprays)
  const train = parkServices(root, sprays, shadeTree)
  basinRim(root)
  const wind = orchards(root, shadeTree, sprays)
  sprays.build(root, true)
  office(buildings)
  const shade = districtShade(renderer, scene, buildings, quality)
  const jets = fountain(root),
    lake = water(root, groundCover)
  let target = -999
  let illuminate: ReturnType<typeof siteLight> | undefined
  function update(
    t: number,
    camera: T.PerspectiveCamera,
    beat = '',
    phase = 1,
    gi = true,
    beam?: Uniforms,
  ) {
    const lightMap = parkMaps().light
    if (!illuminate && lightMap) illuminate = siteLight(root, lightMap, shade, beam)
    skyline(camera)
    const inBeds =
      Math.abs(camera.position.x) < 22 &&
      camera.position.z > -16 &&
      camera.position.z < 55 &&
      camera.position.y < 12
    const byRoses = camera.position.x > 105 && camera.position.x < 168 && camera.position.y < 11
    updateGrass(t, inBeds, byRoses, camera.position)
    const loop = camera.position.x > 200 && camera.position.y < 13
    const next = loop
      ? 224
      : byRoses
        ? 152
        : camera.position.x > 60
          ? waterX
          : inBeds
            ? 1
            : camera.position.z < -47
              ? -66
              : camera.position.z > 41
                ? 59
                : 0
    if (target !== next) {
      target = next
      const span = inBeds || byRoses ? 31 : 70
      Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span })
      sun.shadow.camera.updateProjectionMatrix()
      sun.shadow.normalBias = inBeds || byRoses ? 0.009 : 0.026
      sun.shadow.bias = inBeds || byRoses ? -0.000035 : -0.00016
      sun.target.position.set(
        inBeds || target === -66 || target === 59 ? 0 : target,
        0,
        inBeds ? 14 : byRoses || loop ? fountainZ : target === -66 || target === 59 ? target : -14,
      )
      sun.position.copy(sun.target.position).add(new T.Vector3(-48.9, 77.55, -150))
      renderer.shadowMap.needsUpdate = true
    }
    const dawn = beat === 'dawn'
    const morning = dawn || beat === 'list'
    const light = dawn ? T.MathUtils.smootherstep(phase, 0, 0.85) : 1
    const open = beat ? light : 0.56 - 0.43 * Math.cos(t * 0.33)
    iris(open, byRoses)
    sun.intensity = (morning ? 0.18 + 0.82 * light : 1) * (interior ? 9.78 : 4.85)
    illuminate?.(gi, sun.intensity / 9.78)
    sun.color.set(morning ? 0xffc697 : 0xffebc7)
    ambient.intensity = morning ? 0.63 + 0.53 * light : 1.18
    foreground.visible = camera.position.x < 70
    lifts(t)
    wind(t)
    train(t)
    jets(
      t,
      renderer.domElement.height,
      beat === 'briefing' ? T.MathUtils.smoothstep(phase, 0.05, 0.6) : 1,
      camera,
    )
    lake(t)
  }
  return { scene, update, sun, root }
}

// An authoring-only alternative. It never replaces the villa in the novel.
export function islandSection() {
  const scene = new T.Scene(),
    island = group(scene),
    cap = group(island, 1, 0, -13)
  scene.background = new T.Color(0x112330)
  cap.rotation.y = -Math.PI / 2
  memorial(cap, true)
  const jets = fountain(cap)
  const body = new Batch(),
    lights = new Batch(undefined, flat(0xffffff))
  const steel = 0x59717a,
    gray = 0xb0bcba,
    black = 0x192934
  body.add(0, -1.52, -13, 100, 3, 26, steel)
  body.add(0, -0.18, -13, 100, 0.32, 26, 0x71a24a)
  body.add(0, -14.53, -13, 100, 2.3, 26, steel)
  body.add(0, -8.15, -16, 45, 10.45, 25, black)
  for (const s of sides) {
    body.add(s * 36.23, -5.8, -13, 27.52, 5.6, 26, steel)
    body.add(s * 36.23, -12.66, -13, 27.52, 1.56, 26, steel)
    body.add(s * 36.23, -10.25, -15, 27.52, 3.29, 25, black)
    body.add(s * 50, -7.99, -13, 0.48, 15.79, 26, gray)
    body.add(s * 22.29, -8.24, -13, 0.69, 10.46, 26, gray)
    body.add(s * 34, -10, -2, 24, 0.44, 0.4, s > 0 ? 0xdd7027 : 0x599abc)
    body.add(s * 34, -10.7, -2, 24, 0.4, 0.4, 0x708a98)
    body.add(s * 60, -12, -13, 20, 7, 26, steel)
    body.add(s * 60, -0.13, -13, 20, 0.26, 4, 0xe6dfc9)
    const water = mesh(
      island,
      new T.BoxGeometry(20, 7.64, 25),
      new T.MeshPhongMaterial({ color: 0x31abb9, opacity: 0.68, transparent: true }),
      60 * s,
      -4.69,
      -13,
    )
    water.renderOrder = 1
    for (let j = 0; j < 4; j++) body.add(s * (53 + j * 4), -4.2, -13, 0.4, 8.5, 0.8, gray)
  }
  body.add(0, -3.12, -13, 45, 0.39, 26, gray)
  body.add(0, -13.24, -13, 45, 0.42, 26, gray)
  for (const { x, y, active } of cells) {
    body.add(x, y, -2.66, 1.87, 1.5, 2.64, active ? 0xb2592b : 0x5a707a)
    body.add(x, y, -1.31, 1.56, 1.19, 0.13, black)
    body.add(x, y + 0.06, -1.2, 1.44, 0.77, 0.18, active ? 0xd88749 : 0x899b9d)
    lights.add(x - 0.45, y - 0.439, -1.101, 0.49, 0.117, 0.05, active ? 0xffd48d : 0x52636e)
  }
  const r = random(332)
  for (let i = 0; i < 36; i++) {
    const x = (i - 17.5) * 2.73
    body.add(x, 1.23, -24.5, 0.23, 2.59, 0.23, 0x6f5944)
    const h = r() + 0.74
    const crown = mesh(
      island,
      new T.SphereGeometry(1.6, 8, 7),
      stone(i % 9 ? 0x537548 : 0xe097a0),
      x,
      3,
      -24.5,
    )
    crown.scale.y = h
  }
  body.build(island)
  lights.build(island)
  const sun = new T.DirectionalLight(0xffe9c8, 2.6)
  sun.position.set(19, 42, 11)
  scene.add(sun, new T.HemisphereLight(0xecffff, 0xabbac8, 1.6))
  return { scene, jets }
}
