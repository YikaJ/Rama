import { linkTo } from '../scene/paths'
import { profiles, readQuality } from '../quality'
import { chapters } from './script'
import './story.css'

export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export function layout() {
  document.title = '新千年游牧 · 星际谜案'
  document.body.insertAdjacentHTML(
    'beforeend',
    `
 <main id="story" data-mode="cut">
  <canvas id="stage" aria-label="第三人称探索与互动过场" tabindex="0"></canvas>
  <div id="mattes" aria-hidden="true"></div>
  <div id="sceneTitle"><small id="serial"></small><h1 id="chapter"></h1></div>
  <div id="explore">
   <header><small id="room"></small><strong id="objective"></strong></header>
   <div id="pins"></div>
   <div class="legend">
    <span><kbd>WASD</kbd> 移动</span><span><kbd>Shift</kbd> 加速</span>
    <button id="eyes"><kbd>V</kbd> <span id="eyeName">近过肩</span></button>
    <button id="activateFocus"><kbd>Q</kbd> 聚焦</button>
    <span><kbd>E</kbd> 互动</span>
   </div>
  </div>
  <div id="captions" role="status"><b id="speaker"></b><span id="dialogue"></span></div>
  <div id="interlude">
   <h2 id="question"></h2><div id="choices"></div>
   <div id="interval" hidden><i></i></div>
   <small>方向键选择　 E 确认</small>
  </div>
  <button id="timing"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" pathLength="1"/></svg><kbd>E</kbd><strong></strong></button>
  <button id="skip">下一句　↵</button>
  <div id="tools"><button id="pauseStory" title="暂停与章节选择 Esc" aria-label="暂停与章节选择">Ⅱ</button></div>
  <div id="curtain"></div>
  <section id="pauseMenu" hidden>
    <div id="pages">
      <small>星际谜案　 /　 STORY</small>
      <h2 id="menuHeading">航程暂停</h2><p id="ending" hidden></p>
      <button id="continue">继续游戏</button>
      <button id="loadSave" hidden>读取主线存档</button>
      <button id="restart">重玩本章</button>
      <button id="restartAll">从第一章重新开始</button>
      <a id="openReview" href="${linkTo('/story?review=arrival')}">分镜试演 ↗</a>
      <a href="${linkTo('/rama')}">罗摩号 · 生活筒 ↗</a>
      <a href="${linkTo('/opening')}">回到首页 ↗</a>
      <div id="options"><select id="tier" aria-label="画质">${Object.entries(profiles)
        .map(
          ([key, p]) =>
            '<option value="' +
            key +
            '" ' +
            (key === readQuality() ? 'selected' : '') +
            '>画质 · ' +
            p.name +
            '</option>',
        )
        .join('')}</select><button id="muteStory">声音　开</button></div>
      <p id="saveStatus"></p>
    </div>
    <div id="logbook">
      <small>章节试演　 /　 独立进度</small>
      <div id="chapters">${chapters.map(([title], i) => '<button data-start="' + i + '"><i>0' + (i + 1) + '</i>' + title + '</button>').join('')}</div>
      <small id="branchTitle">航程分支　 /　 点击回到节点前</small><div id="branches"></div>
    </div>
  </section>
  <output id="meter" hidden></output>
 </main>`,
  )
  return el<HTMLCanvasElement>('stage')
}
