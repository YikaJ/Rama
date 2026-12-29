import { needsTurn } from '../scene/phone'
import { linkTo, replacePage } from '../scene/paths'
import { chapters, type Room, type Shot } from './script'
import { el } from './ui'
import { hallAngles,shotDuration } from './shots'
import { readDraft, takes, timeline } from './rehearsal'
import './review.css'

const names: Record<string, string> = {
  probe: '探测器轨迹',
  arch: '观景台全景',
  view: '舷窗',
  ticket: '预约终端',
  ration: '领取托盘',
  echo: '伊萨卡',
  child: '母亲和孩子',
  book: '地球百科指南',
  leaving: '远去的伊萨卡',
  cabin: '方舱全景',
  rise: '透明井道',
  bar: '扶手',
  grip: '手部特写',
  tumble: '翻转',
  track: '巡检平台',
  friend: '薛源近景',
  heat: '热像屏',
  extend: '延伸平台',
  coil: '观察窗',
  patrol: '交叉组',
  table: '餐桌全景',
  drink: '营养饮料',
  bag: '工作包',
  candies: '草莓软糖',
  paper: '餐巾纸',
  door: '连廊全景',
  gear: '门扇近景',
  log: '检修日志',
  socket: '检修板',
  rings: '磁圈全景',
  lock: '旋梯入口',
  pulse: '薛源面罩',
  locker: '装备柜',
  take: '防护服',
  express: '中央公园',
  dial: '中央喷泉',
  crown: '穹顶采光窗',
  villa: '湖心别墅',
  roses: '月季花径',
  office: '议政厅窗前',
  morning: '晨光',
  meridian: '唤醒厅 · 星历钟',
  forecourt: '唤醒厅 · 回望入口',
  name: '唤醒名单',
}

export async function review(
  initial: string,
  prepare: (path: string[], room: Room) => Promise<void>,
  render: (action: string, camera: string, time: number, u: number, dt: number, pan: number) => void,
  size: (w: number, h: number) => void,
) {
  const all = takes()
  let key = all.has(initial) ? initial : 'arrival',
    take = all.get(key)!
  const stage = el('stage'),
    host = el('story')
  host.dataset.mode = 'review'
  host.insertAdjacentHTML(
    'beforeend',
    `
 <section id="rehearsal">
 <div class="timeline">
   <header><a href="${linkTo('/story')}">← 返回正篇</a> <small>分镜试演</small></header>
   <div id="monitorFrame"></div>
   <div class="scrub"><button id="reviewPlay">播放</button><input id="scrubber" type="range" min="0" step=".01" aria-label="段落进度"><output id="reviewTime"></output></div>
   <div id="sceneStrip"></div>
 </div>
 <aside>
   <label>章节<select id="reviewChapter"></select></label>
   <label>段落<select id="reviewTake"></select></label>
   <small id="takeNo"></small>
   <label>机位<select id="reviewAngle"></select></label>
   <label>台词<textarea maxlength="140" id="draftText" rows="3" placeholder="留空，保留无对白画面"></textarea></label>
   <label>停留时间（秒）<input id="seconds" type="number" min=".5" max="30" step=".01"></label>
   <div class="editActions"><button id="restoreLine">还原此句</button><button id="exportTake">导出本段</button></div>
   <p id="draftNotice">试演草稿仅保存在本机，不改变正篇和进度。</p>
 </aside></section>`,
  )
  const monitor = el('monitorFrame')
  monitor.append(stage, el('captions'))
  const chapter = el<HTMLSelectElement>('reviewChapter'),
    takeMenu = el<HTMLSelectElement>('reviewTake'),
    angle = el<HTMLSelectElement>('reviewAngle')
  const words = el<HTMLTextAreaElement>('draftText'),
    seconds = el<HTMLInputElement>('seconds'),
    slider = el<HTMLInputElement>('scrubber')
  const play = el('reviewPlay')
  chapters.forEach(([name], i) => chapter.add(new Option('0' + (i + 1) + '　' + name, String(i))))
  let lines: Shot[] = [],
    clock = timeline(take.lines),
    actionClock = clock,
    pos = 0,
    index = -1,
    playing = false,
    loading = false
  const storage = () => 'gm-rehearsal-1/' + key
  const changed = () => JSON.stringify(lines) !== JSON.stringify(take.lines)
  function playMode(value: boolean) {
    playing = value
    play.textContent = value ? '暂停' : '播放'
  }
  function strike() {
    const l = lines[index]
    words.value = l[2]
    seconds.value = String(Number(shotDuration(l).toFixed(2)))
    angle.value = l[0]
    el('takeNo').textContent =
      String(index + 1).padStart(2, '0') + '  /  ' + lines.length + '　' + (l[1] || '环境')
    for (const [i, b] of Array.from(el('sceneStrip').children).entries())
      b.setAttribute('aria-pressed', String(index === i))
  }
  function paint(dt = 0) {
    if (loading) return
    const sample = clock.sample(pos)
    if (index !== sample.i) {
      index = sample.i
      strike()
    }
    const l = lines[index]
    el('speaker').textContent = l[1]
    el('speaker').hidden = !l[1]
    el('dialogue').textContent = l[2]
    el('captions').hidden = !l[2]
    slider.value = String(pos)
    el('reviewTime').textContent = pos.toFixed(1) + ' / ' + clock.duration.toFixed(1) + ' s'
    render(take.lines[index][0], l[0], pos, actionClock.sample(pos).u, dt, sample.u)
  }
  function compose() {
    clock = timeline(lines)
    actionClock = timeline(lines, take.lines)
    slider.max = String(clock.duration)
    el('sceneStrip').replaceChildren()
    lines.forEach((l, i) => {
      const b = document.createElement('button')
      b.title = l[2] || '环境'
      b.textContent = names[l[0]] + '　' + Number(shotDuration(l).toFixed(2)) + ' s'
      b.style.flexGrow = String(shotDuration(l))
      b.setAttribute('aria-pressed', String(index === i))
      b.onclick = () => {
        playMode(false)
        pos = clock.offsets[i]
        paint()
      }
      el('sceneStrip').append(b)
    })
  }
  function resize() {
    size(monitor.clientWidth, monitor.clientHeight)
    if (lines.length) paint()
  }
  async function choose(id: string) {
    playMode(false)
    loading = true
    key = id
    take = all.get(id)!
    chapter.value = String(take.chapter)
    takeMenu.replaceChildren()
    angle.replaceChildren()
    const options = new Set<string>()
    for (const [k, item] of all) {
      if (item.chapter === take.chapter) takeMenu.add(new Option(item.name, k))
      if (item.room === take.room) item.lines.forEach((l) => options.add(l[0]))
    }
    if(take.room==='office')for(const angle of Object.keys(hallAngles))options.add(angle)
    takeMenu.value = id
    for (const shot of options) angle.add(new Option(names[shot] ?? shot, shot))
    let raw = null
    try {
      raw = localStorage.getItem(storage())
    } catch {}
    lines = readDraft(raw, take.lines, options)
    index = -1
    pos = 0
    compose()
    el('draftNotice').textContent = changed()
      ? '已载入本机草稿。正篇不受影响。'
      : '试演草稿仅保存在本机，不改变正篇和进度。'
    replacePage('/story?review=' + id)
    host.inert = true
    try {
      await prepare(take.path, take.room)
    } finally {
      host.inert = false
      loading = false
    }
    resize()
  }
  function save() {
    playMode(false)
    const fraction = (pos - clock.offsets[index]) / (clock.offsets[index + 1] - clock.offsets[index])
    compose()
    pos = clock.offsets[index] + Math.min(0.99999, fraction) * shotDuration(lines[index])
    try {
      if (changed()) localStorage.setItem(storage(), JSON.stringify({ from: take.lines, to: lines }))
      else localStorage.removeItem(storage())
      el('draftNotice').textContent = changed()
        ? '已保存本机草稿。正篇和进度不受影响。'
        : '已还原本段原稿。'
    } catch {
      el('draftNotice').textContent = '浏览器无法保存草稿，可导出本段。'
    }
    paint()
  }
  function edit(patch: Partial<Record<0 | 2 | 3, string | number>>) {
    lines[index] = Object.assign([...lines[index]] as Shot, patch)
    save()
  }
  words.oninput = () => edit({ 2: words.value })
  seconds.onchange = () => {
    if (seconds.checkValidity() && seconds.value !== '') edit({ 3: seconds.valueAsNumber })
    else seconds.value = String(Number(shotDuration(lines[index]).toFixed(2)))
  }
  angle.onchange = () => edit({ 0: angle.value })
  for (const control of [words, seconds, angle]) control.onfocus = () => playMode(false)
  slider.oninput = () => {
    playMode(false)
    pos = slider.valueAsNumber
    paint()
  }
  chapter.onchange = () => void choose(chapters[Number(chapter.value)][1])
  takeMenu.onchange = () => void choose(takeMenu.value)
  el('restoreLine').onclick = () => {
    lines[index] = [...take.lines[index]]
    save()
    strike()
  }
  el('exportTake').onclick = () => {
    const data = {
      take: key,
      beat: take.path.at(-1),
      path: take.path,
      room: take.room,
      from: take.lines,
      to: lines,
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = 'GM-' + key + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  play.onclick = () => {
    if (pos >= clock.duration - 0.001) pos = 0
    playMode(!playing)
  }
  await choose(key)
  new ResizeObserver(resize).observe(monitor)
  let last = performance.now()
  function frame(now: number) {
    const dt = Math.max(0, Math.min(0.08, (now - last) / 1000))
    last = now
    if (playing && !needsTurn() && !document.hidden && !loading) {
      pos = Math.min(pos + dt, clock.duration)
      paint(dt)
      if (pos === clock.duration) playMode(false)
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
