import {
  ringLines,
  ringLength,
  turnRadius,
  longLines,
  route,
  linkFor,
  directionOf,
  directRide,
  type Stop,
  type Leg,
} from './network.ts'
import { linkTo } from '../../scene/paths'
import { radius } from '../plan.ts'
import { timetable } from './traffic'

// Keep the angles to scale. The three short R04 hops would collide on
// the circle, so their names fan out onto separate leaders below it.
export function ringDiagram(leg: Leg, distance: number) {
  const x = 454,
    y = 215,
    r = 170
  const pos = (s: number) => [x + r * Math.sin(s / radius), y + r * Math.cos(s / radius)]
  const [px, py] = pos(leg.start.s + (leg.dir * distance) / turnRadius)
  const fields = leg.line.stops.map((stop) => {
    const [u, v] = pos(stop.s)
    const hub = stop.axial >= 0
    const side = Math.sign(stop.s)
    const row = side < 0 ? stop.axial : 7 - stop.axial
    const at = hub ? 55 + row * 91 : side === 0 ? 441 : 409
    const edge = x + side * (hub ? 260 : 199)
    const tx = edge + side * 93
    const align = side < 0 ? 'end' : side > 0 ? 'start' : 'middle'
    const slot = hub ? longLines[stop.axial].id : ''
    const path = side === 0 ? 'V' + (at - 27) : 'L' + (edge - 42 * side) + ' ' + at + ' H' + edge
    return `<g data-stop="${stop.id}">
      <path class="hit" d="M ${u} ${v} ${path}"/><path class="trackLink" d="M ${u} ${v} ${path}"/>
      <circle cx="${u}" cy="${v}" r="${hub ? 6 : 3}"/>
      <g role="button" tabindex="0" aria-label="${stop.name}"><rect x="${tx - 94}" y="${at - 31}" width="188" height="65"/>
      <text x="${edge + side * 12}" y="${at + (hub ? 0 : 7)}" style="text-anchor:${align}">${stop.name}</text>
      ${hub ? `<text x="${edge + side * 12}" y="${at + 21}" class="transfer" style="text-anchor:${align}">${slot}　换乘</text>` : ''}
    </g></g>`
  })
  return `<circle class="orbit" cx="${x}" cy="${y}" r="${r}"/>
    <circle class="orbit inner" cx="${x}" cy="${y}" r="${r - 12}"/>
    <path class="sense" transform="translate(${x} ${y - r}) scale(${-leg.dir},1)" d="M-11 -7 L3 0 L-11 7 M1 -7 L15 0 L1 7"/>
    <text x="${x}" y="195" class="ringName">${leg.line.id}</text>
    <text x="${x}" y="232" class="ringKm">${(ringLength / 1000).toFixed(2)} km</text>
    <text x="${x}" y="263" class="ringInfo">${directionOf(leg)}　·　${leg.line.stops.length} 站</text>
    ${fields.join('')}
    <circle class="aboard" cx="${px}" cy="${py}" r="11"/>`
}

export function directory(panel: HTMLDialogElement, change: (leg: Leg, to?: Stop) => boolean) {
  const x = [69, 154, 239, 324, 584, 669, 754, 839]
  const y = [54, 116, 178, 240, 302, 364, 426]
  const stops = ringLines.flatMap((l) => l.stops)
  const position = (k: Stop) =>
    k.axial >= 0 ? x[k.axial] : k.id === 'park' ? 454 : k.id === 'lake' ? 519 : 389
  panel.innerHTML = `
  <div class="diagramHead"><div><small>RAMA　 /　 CITY TRANSIT</small><h2>生活筒轨道交通</h2></div><button id="railSwitch" type="button">全网图</button><button id="railZoom" type="button">放大图</button><button id="backToStation">继续</button></div>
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
      <svg id="loopDiagram" viewBox="0 0 908 470" role="group" aria-label="环线站点分布"></svg>
    </section>
    <section class="routeChoice">
     <small id="actualStation"></small>
     <h3 id="stationSelected"></h3>
     <div id="directions"></div>
     <button id="railSound" type="button">关闭声音</button>
     <a id="seeLine" href="#" target="_blank" rel="noopener">三维环线 ↗</a>
     <p id="railTip"></p>
     <a href="${linkTo('/rama?view=map')}">全城展开图</a>
     <a href="${linkTo('/preview/station')}">模型工坊</a>
    </section>
  </div>`
  const get = (q: string) => panel.querySelector<HTMLElement>(q)!
  const choices = get('#directions')
  const map = get('.network')
  const zoom = get('#railZoom')
  const swap = get('#railSwitch'),
    loop = get('#loopDiagram'),
    grid = get('[aria-label="八纵七环站点分布"]')
  function diagram(ring: boolean) {
    loop.style.display = ring ? 'block' : 'none'
    grid.style.display = ring ? 'none' : 'block'
    swap.hidden = !current.line.ring
    swap.textContent = ring ? '全网图' : '本线环图'
    magnify(false)
  }
  swap.onclick = () => diagram(loop.style.display === 'none')
  let selected: Stop
  const markers = Array.from(panel.querySelectorAll<SVGGElement>('g[data-node]'))
  let current: Leg,
    locked = false
  function pick(s: Stop) {
    selected = s
    markers.forEach((n) => n.classList.toggle('selected', n.dataset.node === s.id))
    loop
      .querySelectorAll<SVGGElement>('g[data-stop]')
      .forEach((m) => m.classList.toggle('selected', m.dataset.stop === s.id))
    get('#stationSelected').textContent = s.name
    choices.replaceChildren()
    const trip = directRide(current, s)
    if (s === current.start && current.line.ring && !locked) {
      const ride = document.createElement('button')
      ride.className = 'circleRide'
      ride.textContent = '乘一整圈 · 回到本站'
      ride.onclick = () => {
        if (change(current, s)) panel.close()
      }
      choices.appendChild(ride)
    }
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
    zoom.textContent = on ? '还原' : '放大图'
    const ring = loop.style.display !== 'none'
    map.scrollLeft = on
      ? Math.max(0, ((ring ? 454 : position(selected)) / 908) * map.scrollWidth - map.clientWidth / 2)
      : 0
    map.scrollTop = on
      ? Math.max(0, ((ring ? 235 : y[selected.ring]) / 470) * map.scrollHeight - map.clientHeight / 2)
      : 0
  }
  zoom.onclick = () => magnify(!map.classList.contains('magnified'))
  return (leg: Leg, aboard: boolean, distance = 0) => {
    current = leg
    locked = aboard
    get('#railTip').textContent =
      (leg.line.ring
        ? '一圈约 ' + Math.round(timetable(leg.line).duration / 60) + ' 分钟，可中途下车。'
        : '纵线在终点站折返。') + '选站后自动上下车。中央公园和调蓄湖站可乘电梯到地面。'
    loop.innerHTML = leg.line.ring ? ringDiagram(leg, distance) : ''
    loop.querySelectorAll<SVGGElement>('g[data-stop]').forEach((m, i) => {
      const stop = leg.line.stops[i]
      m.classList.toggle('current', stop === leg.start)
      m.onclick = () => pick(stop)
      m.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          pick(stop)
        }
      }
    })
    diagram(leg.line.ring)
    const see = get('#seeLine') as HTMLAnchorElement
    see.hidden = !leg.line.ring
    see.href = linkTo('/rama?view=city&line=' + leg.line.id)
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
