import { touchGame } from '../scene/phone'
import { linkTo, shared } from '../scene/paths.ts'
import './opening.css'
import { clamp, cuts, dialogue, ease, type OpeningClock } from './sequence'
import { vec } from './fabric'
import type { Cast } from './actors'
import type { PerspectiveCamera } from 'three'

export type Mode = 'loading' | 'intro' | 'playing' | 'paused' | 'ended' | 'review'
export function screen() {
  document.title = '摇篮 · 工业一号舰 | 星际谜案'
  document.body.insertAdjacentHTML(
    'beforeend',
    `<main class="cinema" data-mode="loading">
 <div class="stage"><canvas tabindex="0" aria-label="工业一号舰互动开场"></canvas>
 <div class="title"><div class="brand"><i></i>星际谜案</div>
 <h1>摇篮</h1><div class="roman">CRADLE</div>
 <div class="experiences">
   <button class="start" id="start" aria-keyshortcuts="E"><kbd>E</kbd>开始序章</button>
   <a class="start" id="boardShip" aria-keyshortcuts="B" href="${linkTo('/preview/shuttle?view=walk')}"><kbd>B</kbd>登艇体验</a>
 </div>
 ${shared ? '<div class="offlineLinks"><button id="watchStory" type="button">自动连看</button><a href="#/preview/station">模型工坊</a><a href="#/opening?review">分镜审阅</a></div>' : ''}
 <div class="offlineLinks"><a href="${linkTo('/story')}">新千年游牧</a><a href="${linkTo('/rama')}">罗摩号</a><a href="${linkTo('/rama?view=walk&start=park')}">中央公园</a><a href="${linkTo('/rama?view=rail')}">城内轨道</a><a href="${linkTo('/rama?view=walk')}">唤醒厅 · 第三人称</a></div>
 <div id="loading" role="status">正在准备开场</div></div>
 <div class="chapter" hidden><div>CHAPTER 1</div><strong>工业一号舰</strong></div>
 <div class="words" hidden><b></b><span></span></div>
 <button class="cue" hidden type="button">
 <span class="focusDot"></span><span class="leader"></span><span class="command">
 <svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="24" /><circle id="countdown" cx="27" cy="27" r="24" pathLength="1"/></svg>
 <kbd>E</kbd></span><span class="verb"></span>
 <span class="alignment" hidden><i></i><em></em></span></button>
 <div class="balancePad" hidden><button type="button" data-turn="KeyA" aria-label="向左转肩">‹</button><button type="button" data-turn="KeyD" aria-label="向右转肩">›</button></div>
 <div class="pause">
 <div class="pausebox"><div class="cut"></div><h2>已暂停</h2>
 <a id="storyLink" hidden href="${linkTo('/story')}">进入正篇 · 新千年游牧</a><button id="resume">继续</button><button id="replay">从头播放</button><button id="returnCut" hidden>返回分镜</button>
 <a id="back" href="${linkTo('/preview/station')}">回到模型工坊</a></div></div>
 </div>
 <div class="controls"><button id="sound" title="声音 M" aria-label="静音"><svg viewBox="0 0 24 24"><path d="M3 9H7L12 5V19L7 15H3Z M15.5 8Q19 12 15.5 16 M18.5 5Q25 12 18.5 19"/></svg></button>
 <button id="fullscreen" aria-label="全屏" title="全屏 F"><svg viewBox="0 0 24 24"><path d="M4 10V4H10M14 4H20V10 M20 14V20H14M10 20H4V14"/></svg></button>
 <button id="pause" aria-label="暂停" title="暂停 Esc"><svg viewBox="0 0 24 24"><path d="M8 5V19M16 5V19" stroke-width="3"/></svg></button></div>
 <dialog id="renderFilm"><p>摇篮  /  1080p · 24 fps</p>
 <output id="printing">正在准备渲染</output><button id="cancelPrint">取消导出</button></dialog>
 <dialog id="proof" aria-label="导出预览"><div id="proofContent"></div>
 <footer><a id="saveFile"></a><button id="closeProof">关闭</button></footer></dialog>
 <div id="stats" hidden><div id="numbers"></div><button id="report">导出逐镜数据</button></div>
 <div class="review" hidden><button id="before" aria-label="上一镜">‹</button><select aria-label="选择分镜"></select><button id="after" aria-label="下一镜">›</button>
 <input type="range" aria-label="时间" min="0" max="110" step=".01" value="0">
 <output></output><button id="watch">从此处游玩</button><button id="demo">自动连看</button><button id="frame">保存画面</button><button id="printFilm">导出审片</button></div>
 </main>`,
  )
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
  const main = $('main'),
    stage = $('.stage'),
    words = $('.words'),
    speaker = $('.words b'),
    line = $('.words span'),
    chapter = $('.chapter')
  const cue = $<HTMLButtonElement>('.cue'),
    verb = $('.verb'),
    key = $('.command kbd'),
    bar = $('.alignment')
  const balance = $('.balancePad')
  const ring = document.querySelector<SVGCircleElement>('#countdown')!
  const hud = $('.controls'),
    text = $('#stats'),
    sound = $('#sound'),
    select = $<HTMLSelectElement>('.review select')
  const timeline = $<HTMLInputElement>('.review input'),
    time = $('.review output')
  cuts.forEach(([_, name], i) =>
    select.add(new Option(String(i + 1).padStart(2, '0') + '　' + name, String(i + 1))),
  )
  let spoken = -1,
    spokenUntil = 0
  let mode: Mode = 'loading',
    lastLine = -2,
    lastAction = '',
    hideAt = 0,
    stats = false
  const pos = vec()
  const visible = () => {
    hideAt = performance.now() + 2150
    hud.classList.remove('dim')
  }
  function setMode(m: Mode) {
    if (m !== 'playing') balance.hidden = true
    mode = m
    main.dataset.mode = m
    $('#pause').hidden = m !== 'playing'
    $('#resume').hidden = m === 'ended'
    $('#storyLink').hidden = m !== 'ended'
    $('.pause h2').textContent = m === 'ended' ? '工业一号舰' : '已暂停'
    $('.cut').textContent = m === 'ended' ? 'CHAPTER 1' : 'CRADLE'
    $('.review').hidden = m !== 'review'
    $('.experiences').hidden = m === 'loading'
    $('#loading').hidden = m !== 'loading'
    if (m === 'playing') hideAt = 0
    else visible()
  }
  function update(clock: OpeningClock, cam: PerspectiveCamera, cast: Cast, rehearsal = false) {
    const t = clock.time
    const active = mode === 'playing' || mode === 'review'
    const candidate = active
      ? dialogue.findIndex(([a, b]) => clock.timecode >= a && clock.timecode < b)
      : -1
    if (candidate !== spoken) {
      spoken = candidate
      if (spoken >= 0) spokenUntil = clock.real + dialogue[spoken][1] - dialogue[spoken][0]
    }
    let word = clock.real <= spokenUntil ? spoken : -1
    if (word < 0 && active && clock.hintAfterMiss) word = dialogue.length
    if (word !== lastLine) {
      words.hidden = word < 0
      if (word >= 0) {
        const [, , who, s] = dialogue[word] ?? [0, 0, '搭档', '先稳住。等绳子摆回来。']
        speaker.textContent = who
        line.textContent = s
        words.classList.toggle('other', who === '搭档')
      }
      lastLine = word
    }
    const card = active && t >= 33.5 && t < 36
    chapter.hidden = !card
    if (card) chapter.style.opacity = String(ease(t, 33.5, 33.79) * (1 - ease(t, 35.63, 35.97)))
    const clean = (t >= 24 && t < 42.28) || t >= 48.6
    hud.classList.toggle('dim', mode === 'playing' && (clean || performance.now() > hideAt))
    main.classList.toggle('noMouse', mode === 'playing' && performance.now() > hideAt)
    const beat = clock.cue
    cue.hidden = !active || !beat || clean || rehearsal
    balance.hidden = !touchGame() || cue.hidden || beat?.kind !== 'catch' || mode !== 'playing'
    if (!beat || cue.hidden) return
    const need = beat.kind === 'catch' && !clock.aligned
    const retry = clock.missed > 0.08
    const id = beat.kind + beat.step + need + retry
    if (id !== lastAction) {
      lastAction = id
      verb.textContent =
        beat.kind === 'focus'
          ? '聚焦'
          : beat.kind === 'inspect'
            ? '检查压差'
            : beat.kind === 'secure'
              ? '压紧锁扣'
              : beat.kind === 'climb'
                ? beat.step === 0
                  ? '按住上爬'
                  : ''
                : retry
                  ? '再试一次'
                  : beat.kind === 'support'
                    ? '托住'
                    : beat.kind === 'catch'
                      ? need
                        ? '转肩'
                        : '抓绳'
                      : beat.step === 0
                        ? beat.kind === 'haul'
                          ? '收绳'
                          : '攀爬'
                        : ''
      key.textContent = beat.kind === 'focus' ? 'Q' : beat.kind === 'climb' ? 'W' : need ? 'A D' : 'E'
      if (touchGame()) {
        key.textContent = beat.kind === 'climb' ? '↑' : need ? '↔' : '点按'
        if (beat.kind === 'climb') verb.textContent = '按住上爬'
        else if (!need && !verb.textContent) verb.textContent = '换手'
      }
      cue.setAttribute('aria-label', key.textContent + ' ' + (verb.textContent || '换手'))
      cue.classList.toggle('adjust', need)
      cue.classList.toggle('retry', retry)
      cue.classList.toggle('tether', beat.kind === 'haul' || beat.kind === 'catch')
      bar.hidden = beat.kind !== 'catch'
    }
    if (!bar.hidden)
      bar.style.setProperty('--hand', clamp(0.5 + clock.offset * 0.57, 0.017, 0.983) * 100 + '%')
    pos.copy(cast.stepPoint).project(cam)
    const px = (pos.x * 0.5 + 0.5) * 100,
      py = (0.5 - pos.y * 0.5) * 100
    const reverse = beat.kind === 'secure' || (beat.kind !== 'haul' && beat.kind !== 'catch' && px > 54)
    cue.classList.toggle('reverse', reverse)
    cue.style.left = clamp(px, reverse ? 32 : 6, reverse ? 94 : 68) + '%'
    cue.style.top = clamp(py, 14.5, 79) + '%'
    ring.style.strokeDashoffset = String(1 - clock.cueStrength)
  }
  function review(clock: OpeningClock) {
    select.value = String(clock.shot)
    time.textContent = clock.timecode.toFixed(2).padStart(5, '0') + ' s'
    timeline.value = String(clock.timecode)
  }
  setMode('loading')
  return {
    canvas: $<HTMLCanvasElement>('canvas'),
    stage,
    main,
    $,
    numbers: $('#numbers'),
    get mode() {
      return mode
    },
    setMode,
    visible,
    update,
    cue,
    sound,
    text,
    select,
    timeline,
    review,
    stats() {
      text.hidden = !(stats = !stats)
      return stats
    },
  }
}
