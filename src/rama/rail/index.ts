import * as T from 'three'
import { group } from '../kit'
import { leafCards } from '../plantAsset'
import { atArc, platformZ } from '../plan'
import type { caseAudio } from '../../caseAudio'
import { materials } from './palette'
import { distantStation, guideway, parkToShip, railFrame, trackFrame, trackSpace } from './track'
import { streets } from './streets'
import { rollingStock } from './train'
import { terminal, type floorTile } from './station'
import { liftModel } from './lift'
import { Journey, liftStop, type TripEvent } from './journey'
import { digits, directionOf, level, parkArc, ringLines, route, turnRadius, type Leg } from './network'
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
  const height = level(leg.line)
  const parkLine = leg.line === ringLines[3]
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
  const track = guideway(stage, palette, leg)
  const blocks = group(stage)
  const roadside = streets(blocks, leg, palette, leafCards(plants.leaves0))
  const stops = leg.line.stops
    .filter((s) => !liftStop(s))
    .map((stop) => ({
      stop,
      proxy: distantStation(stage, palette, height),
    }))
  const remote = terminal(stage, palette, tiles, plants, height)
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
          (onward ? '继续前往' + next.name : '请从站台侧下车'),
      )
      if (!onward) look(false)
    }
    if (event === 'hold') announce('请让开车门')
    if (muted()) return
    if (event === 'opening') sound.play(0.92, 0.093, 1450, 233)
    if (event === 'closing') sound.play(1.03, 0.1, 287, 1385)
    if (event === 'depart') sound.play(1.08, 0.17, 66, 147)
    if (event === 'lastCall') chime([783, 783, 783])
    if (event === 'arrival') chime([659, 880])
  }
  const journey = new Journey(leg, rider, platformStart, cue)
  const local = parkLine
    ? journey.lifts.map((lift) => {
        const frame = group(apron)
        frame.matrixAutoUpdate = false
        frame.matrix
          .copy(parkToShip)
          .invert()
          .multiply(railFrame(route(leg.line, lift.stop, 1), 0))
        const terminalView = terminal(frame, palette, tiles, plants, height, true)
        terminalView.info(route(leg.line, lift.stop, lift.x === 0 ? 1 : -1), '候车中', '')
        const low = distantStation(frame, palette, height)
        const { tower, update } = liftModel(apron, palette, lift)
        return { lift, tower, update, terminalView, low }
      })
    : []
  const axis = new T.Vector3()
  const keylight = new T.HemisphereLight(0xd7e8ff, 0xc1986c, 0)
  scene.add(keylight)
  const passing = opposingTraffic(leg.line)
  function placeTrain() {
    const s = journey.service
    const k = s.leg
    const x = journey.chainage
    const lift = journey.lift
    const levelMix = lift ? (lift.height - lift.bottom) / (height - lift.bottom) : Number(journey.deck)
    space.update(k, s.distance, journey.center, levelMix)
    apron.matrix.copy(space.park)
    stage.matrix.copy(space.guide)
    apron.matrixWorldNeedsUpdate = stage.matrixWorldNeedsUpdate = true
    const stationX = s.distance * k.dir
    train.update(k, s.x * k.dir, s.door, s.dwell < 2.65, k.dir)
    train.car.visible = s.phase !== 'waiting'
    trackFrame(train.car, s.x * k.dir, k.line.ring)
    const origin = journey.deck ? x : rider.x > 135 ? parkArc : 0
    for (const { lift, tower, update, terminalView, low } of local) {
      const distance = Math.abs(lift.x - (journey.deck ? x : rider.x))
      const near = distance < 283
      low.visible = !near
      terminalView.root.visible = near
      tower.visible = distance < 1080
      if (tower.visible) update()
    }
    const next = s.distance > k.distance * 0.5
    const stop = next ? k.end : k.start
    const station = next ? (s.distance - k.distance) * k.dir : stationX
    remote.root.visible = !liftStop(stop) && Math.abs(station) < 149
    if (remote.root.visible) trackFrame(remote.root, station, k.line.ring)
    for (const { stop, proxy } of stops) {
      const q = k.line.ring ? atArc(x / turnRadius - stop.s) * turnRadius : x - stop.a
      proxy.visible = Math.abs(q) >= 149 && Math.abs(q) < 1140
      if (proxy.visible) trackFrame(proxy, q, k.line.ring)
    }
    // Local and outer districts overlap in the distance. Each street
    // cell decides whether the park already supplies its land and buildings.
    apron.visible = parkLine && Math.abs(origin - parkArc * 0.5) < 1750
    const oncoming = passing(time, x, k.dir)
    otherFrame.visible = !!oncoming
    if (oncoming) {
      opposite.update(oncoming.leg, oncoming.x, oncoming.door, oncoming.warning, k.dir)
      trackFrame(opposite.car, oncoming.x, k.line.ring)
    }
    track(x)
    roadside(x, time)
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
    const board = k.start.id + k.dir
    if (board !== lastBoard) {
      lastBoard = board
      root.style.setProperty('--route', k.line.tint)
      write('routeCode', k.line.id)
      write('destination', directionOf(k) + ' · ' + k.end.name)
    }
    const name = moving ? k.end : k.start
    write('place', (moving ? '下一站　' : '') + name.name)
    write('stopName', name.en.toUpperCase())
    const message = moving
      ? eta < 9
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
    const clock = moving
      ? Math.floor(eta / 60) + '′' + digits(eta % 60) + '″'
      : phase === 'boarding'
        ? Math.ceil(dwell) + ' s'
        : s.secondsToStop
          ? s.secondsToStop + ' s'
          : ''
    write('serviceStatus', message)
    write('timer', clock)
    get('service').style.setProperty(
      '--progress',
      String(moving ? s.distance / k.distance : phase === 'boarding' ? clamp(dwell / 25) : 0),
    )
    const until = s.distance > k.distance / 2
    const current = until ? route(k.line, k.end, k.dir) : k
    const view = local.find((v) => v.lift.stop === current.start)?.terminalView ?? remote
    view.info(current, moving ? '列车运行中' : message, clock)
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
    if (s.canPass) journey.cross()
    else if (journey.platform) {
      journey.waiting = true
      announce('列车停稳开门后上车')
    }
  }
  function prompt() {
    const s = journey.service
    if (journey.lift) return ''
    if (journey.guided) return '停止引导'
    if (journey.exitZone && journey.station) return '乘电梯下楼'
    if (s.phase === 'running') return s.canSkip ? (journey.accelerated ? '恢复原速' : '加速行程') : ''
    if (s.canPass) return journey.train ? '下车' : '上车'
    return journey.platform ? '候车上车' : ''
  }
  function light() {
    keylight.intensity = 1.18 * T.MathUtils.smoothstep(rider.y, 8, 32)
    // Whole-train batches straddle the camera even when every corner ray
    // points away. A horizontal reflection preserves the same Z direction.
    const m = camera.matrixWorld.elements,
      p = camera.projectionMatrix.elements
    const maxZ = -m[10] + Math.abs(m[2] / p[0]) + Math.abs(m[6] / p[5])
    physical.visible = journey.deck || !!journey.lift || camera.position.z >= 41 || maxZ > 0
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
