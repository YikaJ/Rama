import { leafCards } from './plantAsset'
import { parkStation } from './rail/access'
import { forestFloor } from './forestFloor'
import { swifts } from './swifts'
import { bridges } from './bridge'
import { clockTower } from './clocktower'
import { neighbourhood } from './quarter'
import { districtShade } from '../lighting/district'
import { precinct } from './precinct'
import { canopy } from './canopy'
import { aisleLights, floweringBorders } from './flowers'
import { memorial } from './memorial'
import { horizon } from './horizon'
import type { Cylinder } from './hull'
import { sunlight, type Daylight } from './daylight'
import { assembly } from './assembly'
import { fountain } from './fountain'
import { grove } from './grove'
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { canvas, texture, Batch, group, mesh, stone, flat, ring } from './kit'
import { random, fountainZ, cells, waterX, quayOffset, quayWidth, quayTop } from './plan'
import { turf, promenade, meadow, islandGeometry, parkMaps } from './ground'
import { siteLight } from '../lighting/exterior'
import type { Uniforms } from '../lighting/surfaces'
import { pavilion } from './villa'
import { grainMap } from '../opening/fabric'
import type { FrameSize, Quality } from '../quality'
import { profiles } from '../quality'
import { finish, remembrance, softContacts, parkServices, basinRim } from './landscape'

const sides = [-1, 1]
function orchards(root: T.Group, shadeTree: ReturnType<typeof turf>['shadeTree'], quality: Quality) {
  const { trees } = grove()
  const contacts = softContacts()
  for (const { x, z, h, f, onIsland } of trees) {
    if (Math.abs(x) < 46 && z > -112 && z < 102) shadeTree(x, z, 0.365 * f)
    if (!onIsland && Math.abs(x) > 45) contacts.add(x, 0.017, z, h * 0.74, 1, h * 0.74, 0xffffff)
  }
  contacts.build(root)
  return canopy(root, quality)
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
        sunColor: { value: new T.Color() },
        sunVector: { value: new T.Vector3() },
        diffuseLight: { value: new T.Color() },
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
      uniform vec3 color,sunColor,sunVector,diffuseLight;
      void main(){
       vec3 v=normalize(cameraPosition-p);
       vec2 uv=p.xz*vec2(.0021,.0042);
       vec2 n=texture2D(noiseTex,uv+time*.0009).rg+texture2D(noiseTex,uv*2.2-time*.001).gb-1.;
       vec3 N=normalize(vec3(n.x*.18,1.,n.y*.14));
       float f=.13+.56*pow(1.-max(v.y,0.),2.);
       vec3 c=texture2D(tDiffuse,q.xy/q.w+n*vec2(.004,.013)).rgb;
       float sun=pow(max(0.,dot(reflect(-v,N),sunVector)),195.);
       float r=length((p.xz-vec2(178.,-28.))/vec2(61.,31.72));
       float wake=exp(-abs(r-1.)*18.);
       float shelf=smoothstep(.98,1.17,r);
       gl_FragColor=vec4(mix(mix(vec3(.044,.29,.235),color*.61,shelf)*(.95+n.y*.22)*diffuseLight,c,f*.79)+sun*1.21*sunColor+vec3(.21,.39,.32)*wake*(.55+n.x)*diffuseLight,1.);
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
  let previous = -1,
    reflectedAt = -Infinity
  return (t: number, day: Daylight, eye: T.Vector3) => {
    // A stationary observer on the lake can still see moving trains above
    // the water. Their reflections must advance even with the clock held.
    if (Math.abs(day.hour - previous) > 0.04 || (eye.x > 32 && Math.abs(t - reflectedAt) > 1 / 12)) {
      previous = day.hour
      reflectedAt = t
      project.identity()
    }
    shader.uniforms.sunVector.value.copy(day.direction)
    shader.uniforms.sunColor.value.copy(day.direct).multiplyScalar(day.power)
    shader.uniforms.diffuseLight.value.copy(day.bounce)
    shader.uniforms.time.value = t
  }
}

function architecture(
  root: T.Group,
  grassMat: T.MeshStandardMaterial,
  sky: T.CubeTexture,
  foliage: T.Material,
) {
  const brass = 0xcaaa74
  const b = new Batch(),
    pillars = new Batch(new T.CylinderGeometry(1, 1, 1, 10))
  const z = fountainZ
  const lifts = assembly(root, sky, foliage)
  const returnLine = bridges(root)
  const island = mesh(root, new T.CylinderGeometry(61, 61, 1.96, 124), stone(0xdad9c7), waterX, -1, z)
  island.scale.z = 0.52
  const islandLawn = mesh(root, islandGeometry(), grassMat, waterX, 0, z)
  islandLawn.receiveShadow = islandLawn.castShadow = true
  const loop = ring(root, 57, 2.9, 0.012, stone(0x68604d), z)
  loop.scale.y = 0.52
  loop.position.x = waterX
  loop.receiveShadow = true
  b.add(waterX, 0.036, z, 120, 0.063, 4.28, 0xeee9d8)
  // Quays, parallel footpaths and a low lakeside rail.
  for (const s of sides) {
    b.add(waterX + s * 132, -0.42, z, 1.2, 1.04, 360, 0xb4ae93)
    b.add(waterX + s * quayOffset, quayTop - 0.089 / 2, z, quayWidth, 0.089, 360, 0xbcb99c)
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
    returnLine(t)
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
export function garden(
  renderer: T.WebGLRenderer,
  city: Cylinder,
  quality: Quality,
  interior = false,
  connected = false,
) {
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
  const skyline = horizon(renderer, city, group(scene), sky.texture, quality)
  const fog = new T.FogExp2(0x849eb1, 0.000883)
  scene.fog = fog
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
  if (!connected) parkStation(root)
  const inlays = new Batch(undefined, finish('metal'))
  for (const side of sides) {
    for (let i = 0; i < 32; i++)
      inlays.add(118 + i * 1.575, 0.079, -28 + side * 2.06, 1.564, 0.037, 0.083, 0xb39567)
  }
  inlays.build(root, true)
  const foliage = leafCards(parkMaps().plants.leaves0)
  const buildings = group(root)
  const lifts = architecture(buildings, grass, sky.texture, foliage)
  neighbourhood(buildings, foliage, connected)
  const iris = pavilion(root, foliage, sky.texture, interior)
  memorial(root)
  const foreground = group(root)
  remembrance(foreground)
  const groundCover = group(root)
  const updateGrass = meadow(groundCover, quality)
  const borders = floweringBorders(groundCover, quality)
  const markers = aisleLights(groundCover)
  const sprays = new Batch(new T.PlaneGeometry(), foliage)
  precinct(buildings, sprays)
  const train = parkServices(root, sprays, connected)
  basinRim(root)
  const flock = swifts(root)
  const wind = orchards(root, shadeTree, quality)
  const shadeBeds = forestFloor(groundCover)
  sprays.build(root, true)
  office(buildings)
  const shade = districtShade(renderer, scene, buildings, quality)
  const jets = fountain(root),
    lake = water(root, groundCover)
  let target = -999,
    shadowTime = -Infinity
  let illuminate: ReturnType<typeof siteLight> | undefined
  const noon = sunlight(15.4),
    morningLight = sunlight(8.5)
  const lastSun = new T.Vector3()
  function update(
    t: number,
    camera: T.PerspectiveCamera,
    beat = '',
    phase = 1,
    gi = true,
    beam?: Uniforms,
    waterPressure = 1,
    frame?: FrameSize,
    day = beat === 'dawn' || beat === 'list' ? morningLight : noon,
    rail?: { ship: T.Matrix4; park: T.Matrix4; remote: boolean; overview: boolean },
    onTrack = false,
    prints?: T.Vector4[],
  ) {
    // Vegetation density follows apparent size in the logical viewport.
    // Particle footprints, unlike LOD, are measured in scene texels.
    const viewHeight = frame?.viewport[1] ?? renderer.domElement.clientHeight
    const renderHeight = frame?.scene[1] ?? renderer.domElement.height
    const lightMap = parkMaps().light
    if (!illuminate && lightMap) illuminate = siteLight(root, lightMap, shade, beam)
    skyline(camera, day, rail?.ship, frame?.scene[0], t, onTrack)
    root.visible = !rail?.remote
    if (rail) {
      root.matrixAutoUpdate = false
      root.matrix.copy(rail.park)
      root.matrixWorldNeedsUpdate = true
    }
    shade.align(day.direction)
    const inBeds =
      Math.abs(camera.position.x) < 22 &&
      camera.position.z > -16 &&
      camera.position.z < 55 &&
      camera.position.y < 12
    const byRoses = camera.position.x > 105 && camera.position.x < 168 && camera.position.y < 11
    if (root.visible) updateGrass(t, camera.position, day, prints)
    borders(t, camera, day)
    markers(day.lamps)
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
    if (!onTrack && target !== next) {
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
      renderer.shadowMap.needsUpdate = true
    }
    if (renderer.shadowMap.needsUpdate || lastSun.distanceToSquared(day.direction) > 0.000004) {
      lastSun.copy(day.direction)
      sun.position.copy(sun.target.position).addScaledVector(lastSun, 175)
      renderer.shadowMap.needsUpdate = true
    }
    if (onTrack) {
      const lens = sun.shadow.camera
      const span = rail?.overview ? 132 : 22
      if (lens.right !== span) {
        Object.assign(lens, { left: -span, right: span, top: span, bottom: -span })
        lens.updateProjectionMatrix()
      }
      sun.target.position.copy(camera.position)
      if (rail?.overview) sun.target.position.y = 21
      sun.position.copy(sun.target.position).addScaledVector(day.direction, 175)
      renderer.shadowMap.needsUpdate = true
      target = -999
    }
    // Keep the moving tree shadows coherent beside the path. Avoid a
    // second full scene render on every frame or while inside the hall.
    if (
      quality !== 'low' &&
      quality !== 'medium' &&
      camera.position.y < 9 &&
      (Math.abs(camera.position.x) < 46 || byRoses || loop) &&
      Math.abs(t - shadowTime) >= 1 / 10
    )
      renderer.shadowMap.needsUpdate = true
    if (renderer.shadowMap.needsUpdate) shadowTime = t
    const dawn = beat === 'dawn'
    const morning = dawn || beat === 'list'
    const light = dawn ? T.MathUtils.smootherstep(phase, 0, 0.85) : 1
    const open = beat ? light : 0.56 - 0.43 * Math.cos(t * 0.33)
    iris(open, byRoses, t)
    const intensity =
      (morning ? 0.18 + 0.82 * light : 1) *
      (interior ? T.MathUtils.lerp(9.78, 5.35, T.MathUtils.smoothstep(camera.position.y, 20, 33)) : 4.85)
    sun.intensity = intensity * day.power
    illuminate?.(gi, intensity / 9.78, day.bounce)
    sun.color.copy(day.direct)
    ambient.color.copy(day.sky)
    ambient.groundColor.copy(day.haze).multiplyScalar(0.42)
    ambient.intensity = (morning ? 0.63 + 0.53 * light : 1.18) * day.fill
    scene.environmentIntensity = day.fill
    fog.color.copy(day.haze).multiplyScalar(0.45)
    if (!root.visible) return
    foreground.visible = camera.position.x < 70
    lifts(t)
    wind(t, camera, viewHeight, renderer.shadowMap.needsUpdate, day.direction)
    shadeBeds(t, camera, viewHeight * camera.projectionMatrix.elements[5] * 0.5)
    flock(t)
    train?.(t)
    jets(
      t,
      renderHeight,
      beat === 'briefing' ? T.MathUtils.smoothstep(phase, 0.05, 0.6) : waterPressure,
      camera,
    )
    lake(t, day, camera.position)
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
