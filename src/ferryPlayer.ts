import {
  doors,
  doorView,
  isDoorAction,
  isDoorSide,
  opposite,
  type DoorSide,
} from './models/ferry/doors'
import {
  actions,
  doorStroke,
  isAction,
  timeline,
  voyage,
  type Action,
  type Cue,
  type Pose,
} from './models/ferry/sequence'
const bar = document.createElement('div')
bar.id = 'ferry-player'
bar.hidden = true
const keys: Action[] = [
  'parked',
  'boarding',
  'closing',
  'ignition',
  'takeoff',
  'maneuver',
  'boost',
  'cruise',
  'approach',
  'landing',
  'charge',
  'warp',
  'exit',
]
bar.innerHTML =
  '<div class="readouts"><span id="drive"></span><span id="velocity"></span></div><div class="states">' +
  keys
    .map(
      (a) => '<button data-action="' + a + '">' + actions[a].name + '</button>',
    )
    .join('') +
  '</div><div class="transport"><button id="voyage">常规航程</button><button id="playclip">暂停</button><input type="range" aria-label="动作进度" id="scrub" min="0" step=".01"><span id="timecode"></span></div>'
document.querySelector('main')!.append(bar)
const slider = bar.querySelector<HTMLInputElement>('#scrub')!
const play = bar.querySelector<HTMLButtonElement>('#playclip')!
const full = bar.querySelector<HTMLButtonElement>('#voyage')!
const clock = bar.querySelector<HTMLElement>('#timecode')!
const drive = bar.querySelector<HTMLElement>('#drive')!,
  velocity = bar.querySelector<HTMLElement>('#velocity')!
let line = timeline([{ action: 'parked' }]),
  seconds = 0,
  run = false,
  active = -1
let apply: (p: Pose, clock: number, distance: number) => void = () => {}
let readSide: () => DoorSide | null = () => null
function hatchStatus(side: DoorSide, p: Pose) {
  const { name, code } = doors[side]
  const { unlock, slide } = doorStroke(p[side])
  const status =
    unlock === 0
      ? '已关'
      : slide === 1
        ? '已开'
        : slide === 0
          ? p.side !== side || !run
            ? '未锁闭'
            : p.action === 'boarding'
              ? '解锁中'
              : '锁闭中'
          : '开度 ' + Math.max(1, Math.min(99, Math.round(slide * 100))) + '%'
  return name + ' ' + code + ' · ' + status
}
function draw() {
  const sample = line.sample(seconds)
  if (active !== sample.index) {
    active = sample.index
    if (isDoorAction(sample.pose.action)) bar.dataset.side = sample.pose.side
    else delete bar.dataset.side
    bar
      .querySelectorAll<HTMLButtonElement>('[data-action]')
      .forEach((button) =>
        button.setAttribute(
          'aria-pressed',
          String(button.dataset.action === sample.pose.action),
        ),
      )
    bar.dispatchEvent(
      new CustomEvent('ferrycue', {
        bubbles: true,
        detail: {
          action: sample.pose.action,
          index: active,
          side: sample.pose.side,
        },
      }),
    )
  }
  const p = sample.pose

  const label =
    p.space && p.charge > 0
      ? '跃迁场'
      : p.brake > 0
        ? '反推'
        : p.lift > 0
          ? '升降'
          : '主推'
  const power = Math.max(p.charge, p.power, p.lift, p.brake)
  const doorAction = isDoorAction(p.action)
  const title = doorAction
    ? hatchStatus('port', p)
    : label + '  ' + Math.round(power * 100) + '%'
  if (drive.textContent !== title) drive.textContent = title
  const readout = doorAction
    ? hatchStatus('starboard', p)
    : '相对前向速度  ' + (72 * p.speed).toFixed(1) + ' m/s'
  if (velocity.textContent !== readout) velocity.textContent = readout
  const message = run ? '暂停' : seconds >= line.total ? '重播' : '继续'
  if (play.textContent !== message) play.textContent = message
  if (slider.valueAsNumber !== seconds) slider.value = String(seconds)
  const tc = seconds.toFixed(run ? 1 : 2) + ' / ' + line.total.toFixed(1) + ' s'
  if (clock.textContent !== tc) clock.textContent = tc
  apply(sample.pose, seconds, sample.distance)
}
function save(name: string, side?: DoorSide, other = 0) {
  const u = new URL(location.href)
  u.searchParams.delete('stage')
  u.searchParams.delete('at')
  u.searchParams.set('state', name)
  if (side) {
    u.searchParams.set('side', side)
    // OrbitControls can leave a previously selected camera in the address bar.
    // Reopening the link should show the side visible when the clip was started.
    if (doorView(u.searchParams.get('view')))
      u.searchParams.set('view', doors[side].view)
  } else u.searchParams.delete('side')
  if (other > 0) u.searchParams.set('other', String(other))
  else u.searchParams.delete('other')
  history.replaceState({}, '', u.pathname + u.search)
}
export function runScript(
  cues: readonly Cue[],
  initial = { port: 0, starboard: 0 },
  start = 0,
) {
  line = timeline(cues, initial)
  seconds = start
  active = -1
  run = true
  full.setAttribute('aria-pressed', String(cues.length > 1))
  slider.max = String(line.total)
  draw()
}
function select(a: Action) {
  if (!isDoorAction(a)) {
    save(a)
    runScript([{ action: a }])
    return
  }
  const current = line.sample(seconds).pose
  const facing = readSide()
  const side = facing ?? current.side
  const fraction = current[side]
  // Reverse an interrupted stroke without jumping back to an endpoint.
  const start =
    fraction > 0 && fraction < 1
      ? (a === 'boarding' ? fraction : 1 - fraction) * actions[a].seconds
      : 0
  save(a, side, current[opposite(side)])
  runScript([{ action: a, side }], current, start)
}
export function loadPlayer(
  enabled: boolean,
  url: URL,
  render: (p: Pose, time: number, distance: number) => void,
  readVisibleSide: () => DoorSide | null,
) {
  bar.hidden = !enabled
  document.body.classList.toggle('has-player', enabled)
  if (!enabled) {
    apply = () => {}
    run = false
    return
  }
  apply = render
  readSide = readVisibleSide
  const state = url.searchParams.get('state')
  if (state === 'voyage') runScript(voyage)
  else if (state && isDoorAction(state) && isAction(state)) {
    const requested = url.searchParams.get('side')
    const side = isDoorSide(requested)
      ? requested
      : (doorView(url.searchParams.get('view')) ?? 'starboard')
    // Persist the clip target independently of later camera-only changes.
    if (!isDoorSide(requested)) {
      url.searchParams.set('side', side)
      history.replaceState({}, '', url.pathname + url.search)
    }
    const other = Number(url.searchParams.get('other'))
    const rest = { port: 0, starboard: 0 }
    rest[opposite(side)] = Number.isFinite(other)
      ? Math.max(0, Math.min(1, other))
      : 0
    runScript([{ action: state, side }], rest)
  } else
    runScript([
      {
        action: isAction(state)
          ? state
          : url.searchParams.get('stage') === 'space'
            ? 'cruise'
            : 'parked',
      },
    ])
  const at = url.searchParams.get('at')
  if (at !== null && Number.isFinite(+at)) {
    run = false
    seconds = Math.max(0, Math.min(line.total, +at))
    draw()
  }
  if (state === 'voyage' && !url.searchParams.has('view')) return 'perspective'
  if (state && isDoorAction(state) && !url.searchParams.has('view'))
    return doors[line.sample(seconds).pose.side].view
}
bar
  .querySelectorAll<HTMLButtonElement>('[data-action]')
  .forEach((b) => (b.onclick = () => select(b.dataset.action as Action)))
full.onclick = () => {
  save('voyage')
  runScript(voyage)
}
play.onclick = () => {
  if (!run && seconds >= line.total) {
    seconds = 0
    active = -1
  }
  run = !run
  const url = new URL(location.href)
  if (run) url.searchParams.delete('at')
  else url.searchParams.set('at', seconds.toFixed(4))
  history.replaceState({}, '', url.pathname + url.search)
  draw()
}
slider.oninput = () => {
  run = false
  seconds = slider.valueAsNumber
  draw()
}
slider.onchange = () => {
  const u = new URL(location.href)
  u.searchParams.set('at', String(seconds))
  history.replaceState({}, '', u.pathname + u.search)
}

export function tickPlayer(dt: number) {
  if (!run || bar.hidden) return
  seconds = Math.min(line.total, seconds + dt)
  draw()
  if (seconds === line.total) {
    run = false
    draw()
    document.dispatchEvent(new Event('ferryend'))
  }
}
