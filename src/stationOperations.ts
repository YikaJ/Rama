import { pageURL } from './scene/paths.ts'
import * as T from 'three'
import { framePlan } from './scene/framePlan'
import { portTraffic } from './scene/portTraffic'
import { trafficFleet } from './models/trafficFleet'
import { terminalCount } from './models'
import { driveExhaust } from './models/cityDrive'
import { convoy } from './models/convoy'
import { rampLighting } from './models/rampLighting'
import { harbor, spinRate } from './models/portLayout'
import { bayRig, freightDoor } from './models/serviceBay'
import { storyCycle } from './scene/bayCycle'
import { driveHabitat } from './models/habitat'
import {
  homePeriod,
  homeRadius,
  interfaceRadius,
  transferPhase,
} from './scene/habitatMotion'
import { finishStructure } from './models/stationFinish'
import { stationDetail, wheelView } from './scene/stationDetail'
import { previewActivity } from './scene/previewActivity'
import { stationPlate } from './scene/stationPlate'
import { galleryX } from './models/gallery'

const axis = new T.Vector3(0, 1, 0)
const rotation = new T.Quaternion()
let simulation: ReturnType<typeof portTraffic> | undefined
let paused = false,
  seconds = 0,
  initialized = false

export function stationOperations(
  scene: T.Scene,
  city: T.Group,
  bridge: T.Group,
  camera: T.PerspectiveCamera,
  sun: T.DirectionalLight,
  target: T.Vector3,
  arm: number,
  workLight: T.PointLight,
  bounce: T.PointLight,
) {
  if (!initialized) {
    const params = pageURL().searchParams
    const start = Number(params.get('at'))
    if (Number.isFinite(start) && start > 0 && start <= 720) seconds = start
    paused = params.get('paused') === '1'
    initialized = true
  }
  const activity = previewActivity()
  const habitat = driveHabitat(city)
  const isolated = city.name === 'wheel preview'
  const port = isolated
    ? undefined
    : dockOperations(
        scene,
        city,
        camera,
        arm,
        workLight,
        bounce,
        habitat,
        bridge,
      )
  const wheel = isolated ? wheelView(city) : undefined
  if (wheel) finishStructure(city)
  let residential = false
  const spinAngle = () => (seconds * spinRate) % (2 * Math.PI)
  const panel = document.getElementById('operations')!
  const button = panel.querySelector('button')!
  const readout = panel.querySelector('span')!
  const annunciator = panel.querySelector('b')!
  panel.hidden = false
  function setPlayback() {
    button.textContent = paused ? '继续运行' : '暂停运行'
    button.setAttribute('aria-pressed', String(paused))
  }
  button.onclick = () => {
    paused = !paused
    setPlayback()
  }
  setPlayback()

  // Camera and city are in the convoy frame. Only a locked port shot and
  // the walk camera inherit the rotating deck's transform.
  function track(angle: number, walk = false) {
    rotation.setFromAxisAngle(axis, angle)
    camera.position.applyQuaternion(rotation)
    if (walk) camera.quaternion.premultiply(rotation)
    else target.applyQuaternion(rotation)
  }
  const fullView = new T.Matrix4()
  const sunLocal = sun.position.clone()
  const shadowLocal = new T.Matrix4(),
    spin = new T.Matrix4()
  let rebuild = true
  let transit = transferPhase(seconds)
  function rotate() {
    const a = spinAngle()
    city.rotation.y = a
    transit = habitat.set(seconds)
    if (port)
      bridge.position
        .set(galleryX, harbor.floor, harbor.radius)
        .applyAxisAngle(axis, a)
    if (port) bridge.rotation.y = Math.PI / 2 + a
    sun.position.copy(sunLocal).applyAxisAngle(axis, a)
  }
  const clock = framePlan([
    {
      id: 'traffic',
      clock: 'simulation',
      run: (dt) => {
        seconds += dt
        port?.traffic.advance(dt)
        return true
      },
    },
    { id: 'rim', changedBy: ['traffic'], run: rotate },
  ])
  rotate()
  let reported = -1,
    lastView = ''
  function serviceCamera() {
    const v = storyCycle(seconds)
    const inside = T.MathUtils.smootherstep(v.enter, 0.46, 1)
    const close = T.MathUtils.smootherstep(v.enter, 0.83, 1)
    const span = Math.max(1, 1.33 / camera.aspect)
    const { lerp } = T.MathUtils
    const offsetZ = lerp(56 * span, 20 + 3 * span, inside)
    target.set(
      v.x + 4 * close,
      harbor.floor + 4.9,
      harbor.radius + v.z - 7.7 * close,
    )
    camera.position.set(
      v.x + lerp(32 * span, 10.7, v.cross),
      harbor.floor + lerp(28, 8.7, Math.max(v.cross * 0.64, inside)),
      harbor.radius + v.z - offsetZ,
    )
    track(spinAngle())
  }
  return {
    activity,
    warmTraffic(renderer: T.WebGLRenderer) {
      port?.warm(renderer, scene)
    },
    background(
      renderer: T.WebGLRenderer,
      buffer: T.WebGLRenderTarget,
      mode: string,
    ) {
      if (!port) return false
      const { plate, detail } = port
      if (rebuild) plate.invalidate()
      // G crosses the glass but stays in the same two lighting passes.
      // Expanding the scissor must not compile another city-wide light set.
      const touring =
        bridge.visible && !detail.state.enclosed && !detail.state.residential
      if (detail.state.glazing || touring) {
        plate.invalidate()
        plate.renderGallery(
          renderer,
          camera,
          buffer,
          detail.state.glazing ?? fullView,
        )
        return true
      }
      const locked =
        mode === 'harbor' || mode === 'approach' || mode === 'apron'
      const key =
        detail.state.enclosed &&
        detail.state.glazing === undefined &&
        storyCycle(seconds).enter === 1
          ? 'inside'
          : locked && detail.state.port
            ? mode
            : ''
      return plate.render(renderer, camera, buffer, key)
    },
    get angle() {
      return spinAngle()
    },
    level() {
      if (residential) return '居住带'
      if (port?.detail.state.glazing !== undefined) return '出发廊桥'
      if (lastView === 'transfer') return '转接舱'
      if (!port) return '轮辐居住环'
      const { port: quay, ship, close, tower, enclosed } = port.detail.state
      return enclosed
        ? '机库内部'
        : ship
          ? '精装运输艇'
          : quay
            ? '停泊港'
            : tower
              ? '中央塔'
              : close
                ? '近轨'
                : '整城远景'
    },
    track,
    serviceCamera,
    transferCamera() {
      const a = spinAngle() + habitat.cars.rotation.y
      const span = Math.max(1, 1.12 / camera.aspect)
      target.set(0, 144, interfaceRadius)
      camera.position.set(
        -35 * span,
        144 + 91 * span,
        interfaceRadius - 38 * span,
      )
      track(a)
    },
    get homeAngle() {
      return spinAngle() + habitat.rotor.rotation.y
    },
    step(dt: number, follow: boolean, mode: string) {
      if (paused || dt <= 0) return false
      const previous = transit.rotation
      clock.run(dt)
      if (mode === 'transfer')
        track(dt * spinRate + transit.rotation - previous)
      else if (follow) track(dt * spinRate)
      return true
    },
    prepare(mode: string) {
      // Only rigid structures cast into the cached key-light map. Transform
      // its projection with the body instead of rasterising the city again.
      rebuild = sun.shadow.needsUpdate
      if (!rebuild)
        sun.shadow.matrix.multiplyMatrices(
          shadowLocal,
          spin.makeRotationY(-spinAngle()),
        )
      const counts = port?.prepare()
      if (wheel) {
        wheel.project(camera, innerHeight)
        residential = wheel.update(seconds)
      } else residential = !!port?.detail.state.residential
      if (residential) {
        if (lastView !== 'inside habitat') {
          lastView = 'inside habitat'
          readout.textContent =
            '居住层半径 ' + (homeRadius / 1000).toFixed(2) + ' km　·　1.00 g'
          annunciator.textContent = '自转周期 ' + homePeriod.toFixed(1) + ' 秒'
        }
        return
      }
      if (reported !== Math.floor(seconds * 4) || mode !== lastView) {
        lastView = mode
        reported = Math.floor(seconds * 4)
        if (mode === 'transfer') {
          readout.textContent =
            '相对港区 ' +
            ((transit.rate - spinRate) * interfaceRadius).toFixed(1) +
            ' m/s'
          annunciator.textContent =
            transit.state +
            (Math.max(transit.fastSeal, transit.slowSeal) === 1
              ? ' · 已接驳'
              : '')
          return
        }
        if (!counts) {
          readout.textContent = '港环 720 秒 / 圈'
          annunciator.textContent =
            '居住带 ' + homePeriod.toFixed(1) + ' 秒 / 圈'
          return
        }
        const { arriving, parked, departing, local, stage } = counts
        readout.textContent =
          '进港 ' + arriving + '　停靠 ' + parked + '　离港 ' + departing
        annunciator.textContent =
          mode === 'service' ? '07 号泊位 · ' + stage : '08 号泊位 · ' + local
      }
    },
    rendered() {
      if (rebuild)
        shadowLocal
          .copy(sun.shadow.matrix)
          .multiply(spin.makeRotationY(spinAngle()))
    },
    dispose() {
      activity.dispose()
      port?.dispose()
      wheel?.dispose()
      button.onclick = null
      panel.hidden = true
      bridge.position.set(galleryX, harbor.floor, harbor.radius)
      bridge.rotation.y = Math.PI / 2
      sun.position.copy(sunLocal)
    },
  }
}
function dockOperations(
  scene: T.Scene,
  city: T.Group,
  camera: T.PerspectiveCamera,
  arm: number,
  workLight: T.PointLight,
  bounce: T.PointLight,
  habitat: ReturnType<typeof driveHabitat>,
  bridge: T.Group,
) {
  const traffic = (simulation ??= portTraffic(terminalCount))
  if (traffic.now < seconds) traffic.advance(seconds - traffic.now)
  const ship = city.getObjectByName('shuttle') as T.Group
  const dock = city.getObjectByName('dock') as T.Group
  const port = bayRig(dock, -1),
    starboard = bayRig(dock, 1),
    hatch = freightDoor(ship)
  const fleet = trafficFleet(terminalCount, ship)
  const detail = stationDetail(city, terminalCount, arm)
  const contact = rampLighting(dock)
  const oldLights = [workLight, bounce].map((light) => ({
    light,
    position: light.position.clone(),
    color: light.color.clone(),
  }))
  workLight.color.setHex(0xdceeff)
  bounce.color.setHex(0xffd4ab)
  ship.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = false
  })
  for (const name of [
    'transfer car',
    '07 boarding stairs',
    'mooring dogs',
    'loader',
  ])
    for (const part of dock.getObjectsByProperty('name', name))
      part.traverse((o) => {
        if (o instanceof T.Mesh) o.castShadow = false
      })
  const exhaust = driveExhaust(city.getObjectByName('hub')!.scale.y)
  const formation = convoy()
  scene.add(fleet.group, exhaust.group, formation.group)
  const plate = stationPlate(
    scene,
    city,
    ship,
    [
      habitat.rotor,
      habitat.cars,
      fleet.group,
      exhaust.group,
      formation.group,
      ...[
        'transfer car',
        '07 boarding stairs',
        'mooring dogs',
        'loader',
        'rolling door',
        'contact',
      ].flatMap((name) => dock.getObjectsByProperty('name', name)),
    ],
    bridge,
  )

  return {
    traffic,
    plate,
    detail,
    warm: fleet.warm,
    prepare() {
      const v = storyCycle(traffic.now)
      ship.position.set(v.x, v.y, v.z)
      const state = detail.update(camera, innerHeight, traffic.now)
      // Reuse the inspector's two local lights. Keep the shader's light
      // count constant across views and place each lamp in its actual bay.
      workLight.position
        .set(-62, harbor.floor + 12.3, harbor.radius + 1)
        .applyAxisAngle(axis, traffic.angle)
      bounce.position
        .set(76, harbor.floor + 12.3, harbor.radius + 1)
        .applyAxisAngle(axis, traffic.angle)
      workLight.intensity = state.port ? 165 : 0
      bounce.intensity = state.port ? 172 : 0
      fleet.group.visible = formation.group.visible =
        !state.enclosed && !state.residential
      exhaust.group.visible = fleet.group.visible && !state.glazing
      if (state.residential) return
      if (!state.enclosed) {
        if (exhaust.group.visible) exhaust.update(traffic.now)
        formation.update(traffic.now)
      }
      const { arriving, parked, departing, local, right, altitude, lift } =
        fleet.update(traffic, camera, state)
      if (state.port) {
        port(v)
        starboard(right)
        contact.update(v, right, altitude, lift)
        if (state.ship) hatch(v.elapsed)
      }

      return { arriving, parked, departing, local, stage: v.stage }
    },
    dispose() {
      plate.dispose()
      fleet.dispose()
      detail.dispose()
      contact.dispose()
      exhaust.dispose()
      formation.dispose()

      for (const { light, position, color } of oldLights) {
        light.position.copy(position)
        light.color.copy(color)
        light.intensity = 0
      }
    },
  }
}
