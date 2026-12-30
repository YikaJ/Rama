import * as T from 'three'
import { group } from '../kit'
import { leafCards } from '../plantAsset'
import { atArc, platformZ } from '../plan'
import type { caseAudio } from '../../caseAudio'
import { materials } from './palette'
import {
  corridor,
  distantStation,
  guideway,
  parkToShip,
  railFrame,
  trackFrame,
  trackSpace,
} from './track'
import { streets } from './streets'
import { rollingStock } from './train'
import { terminal, type floorTile } from './station'
import { worksite } from './worksite'
import { standby } from './grid'
import { liftModel } from './lift'
import { Journey, liftStop, type TripEvent } from './journey'
import {
  digits,
  directionOf,
  level,
  ringHeight,
  ringLines,
  route,
  turnRadius,
  type Leg,
  type Line,
  type Stop,
} from './network'
import { clamp, otherTrack, ramp } from './service'
import { opposingTraffic } from './traffic'
import { traction } from './sound'
import './rail.css'

// Rolling stock and pedestrians share the park's metre frame. The train's
// local -X points along the positive arc; +Z leads to the A concourse.
export function railway(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  leg: Leg,
  rider: T.Vector3,
  platformStart: boolean,
  tiles: Awaited<ReturnType<typeof floorTile>>,
  plants: Record<string, T.BufferGeometry>,
  sound: ReturnType<typeof caseAudio>,
  announce: (s: string) => void,
  muted: () => boolean,
) {
  const get = (id: string) => document.getElementById(id)!
  const root = get('rama')
  const parkLine = ringLines[3]
  const physical = group(scene)
  const stage = group(physical),
    apron = group(physical),
    space = trackSpace()
  stage.matrixAutoUpdate = apron.matrixAutoUpdate = false
  const palette = materials()
  const train = rollingStock(stage, palette)
  const otherFrame = group(stage, 0, 0, otherTrack)
  otherFrame.rotation.y = Math.PI
  const opposite = rollingStock(otherFrame, palette)
  const rail = corridor()
  const track = guideway(stage, palette)
  const blocks = group(stage)
  const roadside = streets(blocks, palette, leafCards(plants.leaves0))
  const proxies = Array.from({ length: 4 }, () => distantStation(stage, palette, ringHeight))
  // One station per deck, shared by the entire city. No new assets or
  // scene transition when the passenger changes lines.
  const depot = (height: number) => {
    const view = terminal(stage, palette, tiles, plants, height)
    view.root.visible = false
    return { ...view, site: worksite(view.root, palette, height) }
  }
  const decks = new Map<number, ReturnType<typeof depot>>()
  let remote: ReturnType<typeof depot> | undefined, nearLeg: Leg | undefined
  function approach(k: Leg, arriving: boolean, offset: number) {
    const end = arriving ? k.end : k.start
    if (remote) remote.root.visible = false
    if (liftStop(end) || Math.abs(offset) >= 149) return
    const line = arriving ? (k.path?.endLine ?? k.line) : k.line
    const h = level(line)
    if (!decks.has(h)) decks.set(h, depot(h))
    remote = decks.get(h)!
    if (!arriving) nearLeg = k
    else if (nearLeg?.start !== end || nearLeg.line !== line)
      nearLeg = standby(end, line, k.dir, k.path?.exit)
    remote.root.visible = true
    rail.place(remote.root, offset)
    remote.site(end)
  }
  let motor: ReturnType<typeof traction> | undefined
  let overview = false
  let time = 0,
    lastBoard = ''
  function chime(notes: number[]) {
    const ctx = sound.context
    if (!ctx || ctx.state !== 'running' || muted()) return
    for (const [i, hz] of notes.entries()) {
      const bell = ctx.createOscillator(),
        amp = ctx.createGain(),
        when = ctx.currentTime + i * 0.27
      bell.frequency.value = hz
      amp.gain.setValueAtTime(0, when)
      amp.gain.linearRampToValueAtTime(0.048, when + 0.011)
      amp.gain.exponentialRampToValueAtTime(0.0001, when + 0.59)
      bell.connect(amp).connect(ctx.destination)
      bell.start(when)
      bell.stop(when + 0.61)
    }
  }
  function cue(event: TripEvent) {
    if (event === 'liftStart') {
      if (!muted()) sound.play(0.76, 0.071, 344, 118)
      chime([660])
      return
    }
    if (event === 'liftStop') {
      chime([659, 988])
      announce(journey.deck ? 'R04　·　1 站台' : journey.leg.start.name + '　·　地面层')
      return
    }
    if (!journey.deck) return
    if (event === 'arrival') {
      const next = journey.destination
      const onward = next && next !== journey.leg.start
      announce(
        '到达' +
          journey.leg.start.name +
          '站　·　' +
          (onward ? '继续前往' + next.name : journey.station ? '请从 A 口出站' : '站外建设中'),
      )
      if (!onward) look(false)
    }
    if (event === 'hold') announce('请让开车门')
    if (muted()) return
    if (event === 'opening') sound.play(0.92, 0.093, 1450, 233)
    if (event === 'closing') sound.play(1.03, 0.1, 287, 1385)
    if (event === 'depart') sound.play(1.08, 0.17, 66, 147)
    if (event === 'lastCall') chime([783, 783, 783])
    if (event === 'arrival') chime([659, 988, 1318])
  }
  const journey = new Journey(leg, rider, platformStart, cue)
  const local = journey.lifts.map((lift) => {
    const frame = group(apron)
    frame.matrixAutoUpdate = false
    frame.matrix
      .copy(parkToShip)
      .invert()
      .multiply(railFrame(route(parkLine, lift.stop, 1), 0))
    const terminalView = terminal(frame, palette, tiles, plants, ringHeight, true)
    terminalView.info(route(parkLine, lift.stop, lift.x === 0 ? 1 : -1), '候车中', '')
    const low = distantStation(frame, palette, ringHeight)
    const { tower, update } = liftModel(apron, palette, lift)
    return { lift, tower, update, terminalView, low }
  })
  const axis = new T.Vector3()
  const keylight = new T.HemisphereLight(0xd7e8ff, 0xc1986c, 0)
  scene.add(keylight)
  const fleet = new Map<Line, ReturnType<typeof opposingTraffic>>()
  function placeTrain() {
    const s = journey.service
    const k = s.leg
    const changed = rail.update(k, s.distance)
    if (changed) track(rail)
    const pose = journey.position
    const height = pose.h
    const lift = journey.lift
    const levelMix = lift ? (lift.height - lift.bottom) / (height - lift.bottom) : Number(journey.deck)
    space.update(k, s.distance, journey.center, levelMix)
    apron.matrix.copy(space.park)
    stage.matrix.copy(space.guide)
    apron.matrixWorldNeedsUpdate = stage.matrixWorldNeedsUpdate = true
    const stationX = s.distance * k.dir
    const line = k.path?.lineAt(s.distance) ?? k.line
    train.update(line === k.line ? k : { ...k, line }, s.x * k.dir, s.door, s.dwell < 2.65, k.dir)
    train.car.visible = s.phase !== 'waiting'
    trackFrame(train.car, s.x * k.dir, k.line.ring)
    const nearPark = Math.abs(pose.a - parkLine.stops[0].a) < 930 && Math.abs(pose.s) < 1750
    const origin = journey.deck ? pose.s * turnRadius : rider.x
    for (const { lift, tower, update, terminalView, low } of local) {
      const distance = Math.abs(lift.x - origin)
      const near = distance < (journey.deck || lift.height > 12 ? 283 : 160)
      low.visible = !near
      terminalView.root.visible = near
      tower.visible = distance < 1080
      if (tower.visible) update()
    }
    const next = s.distance > k.distance * 0.5
    const station = next ? (s.distance - k.distance) * k.dir : stationX
    approach(k, next, station)
    let count = 0
    function far(stop: Stop, q: number) {
      if (liftStop(stop) || Math.abs(q) >= 1140 || count === proxies.length) return
      if (Math.abs(q) < 149 && !k.path) return
      if (
        k.path &&
        ((stop === k.start && s.distance < 149) || (stop === k.end && k.distance - s.distance < 149))
      )
        return
      const proxy = proxies[count++]
      proxy.visible = true
      rail.place(proxy, q)
    }
    if (k.path) for (const { stop, at } of k.path.via) far(stop, (s.distance - at) * k.dir)
    else
      for (const stop of k.line.stops)
        far(stop, k.line.ring ? atArc(pose.s - stop.s) * turnRadius : pose.a - stop.a)
    for (let i = count; i < proxies.length; i++) proxies[i].visible = false
    apron.visible = !journey.deck || nearPark
    const onTrunk = line.ring
      ? Math.abs(pose.a - line.stops[0].a) < 0.01
      : Math.abs(atArc(pose.s - line.stops[0].s)) < 0.01
    if (!fleet.has(line)) fleet.set(line, opposingTraffic(line))
    const face =
      pose.yaw === undefined ? 1 : Math.sign(line.ring ? Math.cos(pose.yaw) : Math.sin(pose.yaw))
    const oncoming =
      onTrunk && fleet.get(line)!(time, line.ring ? pose.s * turnRadius : pose.a, k.dir * face)
    otherFrame.visible = !!oncoming
    if (oncoming) {
      opposite.update(oncoming.leg, oncoming.x * face, oncoming.door, oncoming.warning, k.dir)
      trackFrame(opposite.car, oncoming.x * face, line.ring)
    }
    if (changed)
      roadside.align(
        rail,
        nearPark ? pose.s * turnRadius : Infinity,
        liftStop(next ? k.end : k.start) ? Infinity : station,
      )
  }
  function step(dt: number, carry: (dx: number, dy: number) => void) {
    time += dt
    journey.step(dt, carry)
    if (journey.deck && document.hasFocus() && !muted() && sound.context) {
      motor ??= traction(sound.context)
      motor.update(journey.service.phase === 'waiting' ? 0 : journey.service.speed, journey.train)
    } else motor?.stop()
    placeTrain()
  }
  function write(id: string, text: string) {
    const target = get(id)
    if (target.textContent !== text) target.textContent = text
  }
  function look(on: boolean) {
    overview = on
    root.classList.toggle('railTour', on)
    write('tour', on ? '回到角色' : '观景')
  }
  function follow() {
    if (!overview) return
    const s = journey.service
    const height = journey.position.h
    if (journey.platform && !journey.guided && !journey.station) {
      // Survey the actual reserved site from over the opposite track.
      camera.position.set(journey.center - 40, height + 42, platformZ + 49)
      camera.lookAt(axis.set(journey.center, height + 10, platformZ - 42))
      camera.fov = 55
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      return
    }
    const distance = Math.min(s.distance, s.leg.distance - s.distance)
    const a = ramp(distance / 58)
    const clear = ramp(distance / 8) * (1 - a)
    // Once past the platform, ease around the outside of the consist.
    // Looking ahead shows the guideway bending into the upper districts.
    const follow = ramp((distance - 115) / 475)
    const side = s.leg.dir
    const sweep = Math.sin(follow * Math.PI)
    camera.position.set(
      journey.center + side * (38.5 + 4.7 * a - 108 * follow),
      height + 1.84 + 4.86 * a + 1.46 * clear + 21 * follow + 6.1 * sweep,
      platformZ - 5.67 - 12.4 * a - 12 * sweep,
    )
    camera.lookAt(
      axis.set(
        journey.center + side * (19.8 - 18 * follow),
        height + 1.37 + 11.8 * follow,
        platformZ + 1.42,
      ),
    )
    camera.fov = 54 + 10 * follow
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function signs() {
    const s = journey.service
    const { leg: k, phase, dwell, eta } = s
    const moving = phase === 'running'
    root.classList.toggle('inCabin', journey.train && !overview)
    const awaiting = journey.platform && !journey.destination && phase === 'boarding'
    write('tour', overview ? '回到角色' : awaiting && !journey.station ? '站外一览' : '观景')
    const line = k.path?.lineAt(s.distance) ?? k.line
    const board =
      line.id +
      k.start.id +
      k.end.id +
      k.dir +
      Number(!!k.path) +
      phase +
      Number(awaiting) +
      Number(journey.choosing)
    if (board !== lastBoard) {
      lastBoard = board
      root.style.setProperty('--route', line.tint)
      write('routeCode', line.id)
      write(
        'destination',
        journey.choosing
          ? '按 M 选择目的地'
          : awaiting
            ? journey.station
              ? '乘梯可至地面'
              : '仅开放站台'
            : directionOf(k) + ' · ' + k.end.name,
      )
    }
    const name = moving ? k.end : k.start
    write('place', (moving ? (k.path ? directionOf(k) + '　' : '下一站　') : '') + name.name)
    write('stopName', name.en.toUpperCase())
    const message = journey.choosing
      ? '车门保持开启'
      : awaiting
        ? journey.station
          ? 'A 口开放'
          : '站外建设中'
        : moving
          ? k.path
            ? eta <= 3
              ? '即将到站'
              : s.age < 2
                ? '驶离站台'
                : '高速行驶'
            : eta < 9
              ? '即将到站'
              : Math.round(s.speed * 3.6) + ' km/h'
          : s.blocked
            ? '请让开车门'
            : phase === 'closing'
              ? '车门关闭中'
              : phase === 'arriving'
                ? '列车进站'
                : phase === 'waiting' || phase === 'leaving'
                  ? '候车中'
                  : !s.canPass
                    ? '正在开门'
                    : dwell < 3
                      ? '即将关门'
                      : journey.train
                        ? '已上车'
                        : '请上车'
    if (moving && k.path) {
      const left = k.distance - s.distance
      write(
        'destination',
        '剩余 ' + (left < 1000 ? Math.ceil(left) + ' m' : (left / 1000).toFixed(2) + ' km'),
      )
    }
    const clock = moving
      ? k.path
        ? eta + ' s'
        : Math.floor(eta / 60) + '′' + digits(eta % 60) + '″'
      : phase === 'boarding'
        ? journey.platform || journey.choosing || (s.justArrived && !!k.path)
          ? ''
          : Math.ceil(dwell) + ' s'
        : s.secondsToStop
          ? s.secondsToStop + ' s'
          : ''
    write('serviceStatus', message)
    write('timer', clock)
    get('service').style.setProperty(
      '--progress',
      String(
        moving ? s.distance / k.distance : phase === 'boarding' && journey.train ? clamp(dwell / 25) : 0,
      ),
    )
    if (remote?.root.visible && nearLeg) remote.info(nearLeg, moving ? '列车运行中' : message, clock)
    const view = local.find((v) => v.lift.stop === k.start)?.terminalView
    if (view?.root.visible) view.info(k, moving ? '列车运行中' : message, clock)
    get('exitTrain').hidden = !journey.platform || !journey.station || journey.guided
  }
  function activate() {
    const s = journey.service
    if (journey.lift) return
    if (journey.guided) {
      journey.cancel()
      return
    }
    if (journey.exitZone && journey.station) {
      journey.joinLift(journey.station)
      return
    }
    if (s.canSkip) {
      journey.speedUp()
      return
    }
    if (s.phase === 'running') return
    if (journey.platform) journey.boardDirect()
    else if (s.canPass) journey.cross()
  }
  function prompt() {
    const s = journey.service
    if (journey.lift) return ''
    if (journey.guided) return '停止引导'
    if (journey.exitZone && journey.station) return '乘电梯下楼'
    if (s.phase === 'running') return s.canSkip ? (journey.accelerated ? '恢复原速' : '加速行程') : ''
    if (journey.platform) return '直达' + s.leg.end.name
    return s.canPass ? '下车' : ''
  }
  const view = new T.Frustum(),
    projection = new T.Matrix4()
  const carriage = new T.Box3(new T.Vector3(-35, -1.6, -2), new T.Vector3(35, 3.8, 2))
  const bounds = new T.Box3()
  otherFrame.updateMatrix()
  function light() {
    keylight.intensity = 1.18 * T.MathUtils.smoothstep(rider.y, 8, 32)
    // Whole-train batches straddle the camera even when every corner ray
    // points away. A horizontal reflection preserves the same Z direction.
    const m = camera.matrixWorld.elements,
      p = camera.projectionMatrix.elements
    const maxZ = -m[10] + Math.abs(m[2] / p[0]) + Math.abs(m[6] / p[5])
    physical.visible = journey.deck || !!journey.lift || camera.position.z >= 41 || maxZ > 0
    if (!physical.visible) return
    // Use this frame's heading. A sudden reverse pan must see the current traffic.
    roadside.animate(rail, time)
    // Retain the full soffit, footings, doors and lift at eye level.
    // Platform furniture is hidden by the slab when seen from below.
    const high = journey.deck || camera.position.y > ringHeight - 9
    for (const { terminalView } of local) terminalView.furnishings.visible = high
    if (high) return
    // A 67 m carriage bounds to a sphere reaching the grass. Test its
    // shallow box in guideway coordinates before submitting its fittings.
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(space.guide)
    view.setFromProjectionMatrix(projection)
    if (train.car.visible) {
      train.car.updateMatrix()
      train.car.visible = view.intersectsBox(bounds.copy(carriage).applyMatrix4(train.car.matrix))
    }
    if (otherFrame.visible) {
      opposite.car.updateMatrix()
      bounds.copy(carriage).applyMatrix4(opposite.car.matrix).applyMatrix4(otherFrame.matrix)
      otherFrame.visible = view.intersectsBox(bounds)
    }
    train.inside.visible = opposite.inside.visible = false
  }
  return {
    journey,
    step,
    signs,
    follow,
    activate,
    prompt,
    look,
    light,
    stop: () => motor?.stop(),
    get frame() {
      return { ship: space.ship, park: space.park, remote: !apron.visible, overview }
    },
    get overview() {
      return overview
    },
  }
}
