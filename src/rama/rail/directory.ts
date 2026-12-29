import {
  ringLines,
  longLines,
  route,
  linkFor,
  directionOf,
  directRide,
  type Stop,
  type Leg,
} from './network.ts'
import { linkTo } from '../../scene/paths'

export function directory(panel: HTMLDialogElement, change: (leg: Leg, to?: Stop) => boolean) {
  const x = [69, 154, 239, 324, 584, 669, 754, 839]
  const y = [54, 116, 178, 240, 302, 364, 426]
  const stops = ringLines.flatMap((l) => l.stops)
  const position = (k: Stop) =>
    k.axial >= 0 ? x[k.axial] : k.id === 'park' ? 454 : k.id === 'lake' ? 519 : 389
  panel.innerHTML = `
  <div class="diagramHead"><div><small>RAMA　 /　 CITY TRANSIT</small><h2>生活筒轨道交通</h2></div><button id="railZoom" type="button">放大图</button><button id="backToStation">继续</button></div>
  <div class="railColumns">
    <section class="network">
      <svg viewBox="0 0 908 470" role="group" aria-label="八纵七环站点分布">
        ${ringLines.map((l, i) => '<path data-path="' + l.id + '" d="M 33 ' + y[i] + 'H 875" stroke="' + l.tint + '"/><text x="23" y="' + (y[i] + 4) + '">' + l.id + '</text><text x="885" y="' + (y[i] + 4) + '">' + l.id + '</text>').join('')}
        ${longLines.map((l, i) => '<path data-path="' + l.id + '" d="M ' + x[i] + ' 43 V 437" stroke="' + l.tint + '"/><text x="' + x[i] + '" y="23">' + l.id + '</text>').join('')}
        ${stops
          .map((k) => {
            const x0 = position(k),
              y0 = y[k.ring]
            const fit = k.name.length > 5 ? ' textLength="69" lengthAdjust="spacingAndGlyphs"' : ''
            return (
              '<g data-node="' +
              k.id +
              '" role="button" tabindex="0" aria-label="' +
              k.name +
              '" transform="translate(' +
              x0 +
              ',' +
              y0 +
              ')"><rect x="-31" y="-18" width="62" height="48"/><circle r="6"/><text y="25"' +
              fit +
              '>' +
              k.name +
              '</text></g>'
            )
          })
          .join('')}
      </svg>
    </section>
    <section class="routeChoice">
     <small id="actualStation"></small>
     <h3 id="stationSelected"></h3>
     <div id="directions"></div>
     <button id="railSound" type="button">关闭声音</button>
     <p>选择同线站点可步行上车，到站自动下车。中央公园和调蓄湖设有地面电梯。其他线路可单独预览。</p>
     <a href="${linkTo('/rama?view=map')}">全城展开图</a>
     <a href="${linkTo('/preview/station')}">模型工坊</a>
    </section>
  </div>`
  const get = (q: string) => panel.querySelector<HTMLElement>(q)!
  const choices = get('#directions')
  const map = get('.network')
  const zoom = get('#railZoom')
  let selected: Stop
  const markers = Array.from(panel.querySelectorAll<SVGGElement>('g[data-node]'))
  let current: Leg,
    locked = false
  function pick(s: Stop) {
    selected = s
    markers.forEach((n) => n.classList.toggle('selected', n.dataset.node === s.id))
    get('#stationSelected').textContent = s.name
    choices.replaceChildren()
    const trip = directRide(current, s)
    if (trip) {
      const button = document.createElement('button')
      button.textContent = '乘车前往 · ' + trip.count + ' 站 · ' + directionOf(trip.first)
      button.disabled = locked
      button.onclick = () => {
        if (change(trip.first, s)) panel.close()
      }
      choices.appendChild(button)
    }
    for (const line of [ringLines[s.ring], longLines[s.axial]].filter(Boolean)) {
      if (trip && current.line === line) continue
      const header = document.createElement('strong')
      header.textContent = line.id + '　' + (line.ring ? '环线' : '纵线')
      header.style.color = line.tint
      choices.appendChild(header)
      const dirs = ([1, -1] as const).map((dir) => route(line, s, dir))
      for (const [i, leg] of dirs.entries()) {
        if (i && dirs[0].dir === leg.dir) continue
        const button = document.createElement('button')
        const here = current.start === s && current.line === line && current.dir === leg.dir
        const action = here
          ? '当前站台'
          : current.start !== s
            ? '异地预览 ↗'
            : current.line === line
              ? '改乘反向'
              : '换乘预览 ↗'
        button.textContent = action + '　' + directionOf(leg) + ' · ' + leg.end.name
        button.disabled = locked && !here
        button.onclick = () => {
          if (here || change(leg)) panel.close()
          else if (line !== current.line) location.assign(linkTo(linkFor(leg)))
        }
        choices.appendChild(button)
      }
    }
    if (locked) {
      const info = document.createElement('p')
      info.textContent = '请在列车停稳后下车再换乘。'
      choices.appendChild(info)
    }
  }
  markers.forEach((m, i) => {
    m.onclick = () => pick(stops[i])
    m.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        pick(stops[i])
      }
    }
  })
  get('#backToStation').onclick = () => panel.close()
  function magnify(on: boolean) {
    map.classList.toggle('magnified', on)
    zoom.textContent = on ? '全网图' : '放大图'
    map.scrollLeft = on
      ? Math.max(0, (position(selected) / 908) * map.scrollWidth - map.clientWidth / 2)
      : 0
    map.scrollTop = on
      ? Math.max(0, (y[selected.ring] / 470) * map.scrollHeight - map.clientHeight / 2)
      : 0
  }
  zoom.onclick = () => magnify(!map.classList.contains('magnified'))
  return (leg: Leg, aboard: boolean) => {
    current = leg
    locked = aboard
    get('#actualStation').textContent = leg.line.id + '　/　' + leg.start.name
    markers.forEach((m) => m.classList.toggle('current', m.dataset.node === leg.start.id))
    panel
      .querySelectorAll<SVGPathElement>('[data-path]')
      .forEach((p) => p.classList.toggle('active', p.dataset.path === leg.line.id))
    pick(leg.start)
    panel.showModal()
    magnify(false)
    get('.routeChoice').scrollTop = 0
  }
}
