import {
  ringLines,
  ringLength,
  turnRadius,
  longLines,
  parkStops,
  hubs,
  route,
  directionOf,
  locationAt,
  type Stop,
  type Leg,
} from './network.ts'
import { dispatch, expressLap, stations, districtStops, portStops, connections } from './grid.ts'
import { rapidSchedule } from './service.ts'
import { linkTo } from '../../scene/paths'
import { districts, mapUV, radius } from '../plan.ts'
import { timetable } from './traffic'
import { siteKind } from './worksite'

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

// Only label placement is art-directed. Markers, transfers and the
// highlighted route are projected from the physical railway in metres.
const labelCenters = [...districts.map((d) => d.label), [485, 356], [619, 329]]
const landmarks = [...districtStops, parkStops[0], parkStops[2]]
function xy(p: { s: number; a: number }) {
  const [u, v] = mapUV(p.s, p.a)
  return [42 + 1036 * u, 42 + 596 * v]
}
function trace(points: { s: number; a: number }[]) {
  let last = 0
  return points
    .map((p, i) => {
      const [x, y] = xy(p)
      let op = i ? 'L' : 'M'
      if (i && Math.abs(x - last) > 518)
        op = x < last ? 'L1078 ' + y + 'M42 ' + y + 'L' : 'L42 ' + y + 'M1078 ' + y + 'L'
      last = x
      return op + x.toFixed(1) + ' ' + y.toFixed(1)
    })
    .join('')
}
function marker(s: Stop, body: string) {
  return `<g class="stationPin" data-stop="${s.id}" role="button" tabindex="0" aria-label="${s.name}"><title>${s.name}</title>${body}</g>`
}
function chart() {
  const branches = connections
    .filter((c) => c.kind === 'branch')
    .map((c) => trace(c.points.filter((_, i, l) => i % 8 === 0 || i === l.length - 1)))
    .join('')
  const stops = landmarks.map((s, i) => {
    const [x, y] = xy(s),
      [a, b] = labelCenters[i]
    const w = 19 * s.name.length + 20
    return marker(
      s,
      `<path class="lead" d="M${x} ${y}L${a} ${b}"/><circle cx="${x}" cy="${y}" r="5"/>
      <rect x="${a - w / 2}" y="${b - 14}" rx="5" width="${w}" height="28"/><text x="${a}" y="${b + 6}">${s.name}</text>`,
    )
  })
  const ports = portStops.map((k) => {
    const [x, y] = xy(k),
      b = k.a < 0 ? 22 : 658
    return marker(
      k,
      `<path class="lead" d="M${x} ${y}V${b}"/><circle cx="${x}" cy="${y}" r="3"/>
    <rect x="${x - 25}" y="${b - 12}" width="50" height="24" rx="3"/><text x="${x}" y="${b + 5}">${k.id}</text>`,
    )
  })
  const junctions = hubs.map((k) => {
    const [x, y] = xy(k)
    return marker(
      k,
      `<circle class="catchment" cx="${x}" cy="${y}" r="12"/><circle cx="${x}" cy="${y}" r="4.4"/>`,
    )
  })
  return `<svg viewBox="0 0 1120 680" id="cityGrid" role="group" aria-label="罗摩号全城站点">
    <rect x="42" y="42" width="1036" height="596" fill="none" stroke="#92babe67"/>
    <path class="siding" d="${branches}"/>
    ${ringLines
      .map((l) => {
        const y = xy(l.stops[0])[1]
        return `<path class="trunk" d="M42 ${y}H1078" stroke="${l.tint}"/><text x="20" y="${y + 5}" style="fill:${l.tint}">${l.id}</text><text x="1100" y="${y + 5}" style="fill:${l.tint}">${l.id}</text>`
      })
      .join('')}
    ${longLines.map((l) => `<path class="axial" d="M${xy(l.stops[0])[0]} 42V638"/>`).join('')}
    <path id="routeTrace" />
    <g class="junctions">${junctions.join('')}</g><g class="ports">${ports.join('')}</g>
    <g class="zones">${stops.join('')}</g><circle id="movingCab" r="8"/>
  </svg>`
}
export function directory(
  panel: HTMLDialogElement,
  atlas: HTMLCanvasElement,
  change: (leg: Leg, to: Stop) => boolean,
) {
  panel.innerHTML = `
    <div class="diagramHead">
      <div><small>RAMA　 /　 TRANSIT</small><h2>选择目的地</h2></div>
      <div class="mapTabs"><button id="railSwitch">全城站点</button><button id="viewLoop">观光环线</button></div>
      <button id="railZoom" aria-label="放大线路图">放大</button><button id="backToStation" aria-label="关闭线路图">✕</button>
    </div>
    <div class="railColumns">
      <section>
        <div class="network"><div class="citySheet">${chart()}</div>
          <svg id="loopDiagram" viewBox="0 0 908 470" role="group" aria-label="环线站点分布"></svg>
        </div>
        <div class="routeKey"><span>当前位置</span><span>直达路径</span><span>换乘站</span><small>舰首 B01–12　 /　舰尾 T01–12　 ·　左右相接</small></div>
      </section>
      <section class="routeChoice">
        <div class="finder"><input type="search" placeholder="搜索地点或站号" aria-label="搜索地点或站号" autocomplete="off" />
        <div id="found" hidden></div></div>
        <div class="itinerary">
          <small id="actualStation"></small>
          <h3 id="stationSelected"></h3>
          <div id="zoneName"></div>
        </div>
        <div class="journeyInfo">
          <div id="railTime"></div><p id="railTip"></p>
        </div>
        <div id="directions"></div>
        <div class="mapFooter"><button id="railSound">关闭声音</button><a id="seeLine" target="_blank" rel="noopener">环线全景 ↗</a></div>
      </section>
    </div>`
  const get = <T extends Element = HTMLElement>(q: string) => panel.querySelector<T>(q)!
  const sheet = get('.citySheet'),
    loop = get<SVGElement>('#loopDiagram'),
    map = get('.network')
  sheet.prepend(atlas)
  const input = get<HTMLInputElement>('input')
  const found = get('#found'),
    choices = get('#directions'),
    zoom = get('#railZoom'),
    tip = get('#railTip')
  const regional = get('#railSwitch'),
    scenic = get('#viewLoop')
  let current: Leg,
    selected: Stop,
    locked = false,
    ground = false,
    orbit = false,
    aboard = false
  let sense: Leg['dir'] = 1
  function pick(s: Stop) {
    selected = s
    found.hidden = true
    input.value = ''
    panel.querySelectorAll<SVGGElement>('[data-stop]').forEach((g) => {
      g.classList.toggle('selected', g.dataset.stop === s.id && s !== current.start)
      g.classList.toggle('current', g.dataset.stop === current.start.id)
    })
    get('#stationSelected').textContent = s.name
    const walkable = s === parkStops[1] || s === parkStops[2]
    get('#zoneName').textContent = walkable
      ? 'A 口开放　·　电梯通往地面'
      : s.id + ' · ' + siteKind(s) + ' · 建设中'
    choices.replaceChildren()
    const info = get('#railTime')
    const path = get<SVGPathElement>('#routeTrace')
    path.setAttribute('d', '')
    const activate = (label: string, leg: Leg, stop: Stop, primary: boolean) => {
      const button = document.createElement('button')
      if (primary) button.className = 'callCar'
      button.textContent = label
      button.disabled = locked
      button.onclick = () => {
        if (change(leg, stop)) panel.close()
        else tip.textContent = '请先离开门槛，再选择目的地。'
      }
      choices.append(button)
    }
    if (s !== current.start) {
      const leg = dispatch(current.line, current.start, s, current.facing)
      const seconds = Math.ceil(rapidSchedule(leg).duration)
      info.innerHTML = `<span><b>${(leg.distance / 1000).toFixed(2)}</b> km</span><span>约 <b>${seconds}</b> 秒车程</span>`
      const n = Math.max(30, Math.ceil(leg.distance / 155))
      const points = Array.from({ length: n + 1 }, (_, i) => locationAt(leg, (leg.distance * i) / n))
      path.setAttribute('d', trace(points))
      tip.textContent = ground
        ? '自动步行、乘梯、上车。中途不停靠，到站后自动下车。'
        : '中途不停靠，到站后自动下车。'
      activate(ground ? '步行搭乘直达车' : aboard ? '确认直达' : '乘车直达', leg, s, true)
    } else {
      info.textContent = ground ? '从本站出发' : '已在本站'
      tip.textContent = '点选图上的站点，或输入站名。'
    }
    if (orbit && current.line.stops.includes(current.start) && !aboard && current.facing !== -1) {
      const circuit = route(current.line, current.start, sense)
      const minutes = Math.round(timetable(current.line).duration / 60)
      if (s === current.start) {
        const lap = expressLap(current.line, current.start, sense)
        const seconds = Math.round(rapidSchedule(lap).duration)
        info.textContent = '全程 ' + (ringLength / 1000).toFixed(2) + ' km'
        tip.textContent = '可不停站环游，或沿途逐站停靠。两种方式都会回到本站。'
        activate('高速环游 · 约 ' + seconds + ' 秒', lap, current.start, true)
        activate('逐站观光 · 约 ' + minutes + ' 分钟', circuit, current.start, false)
        if (!locked) {
          const swap = document.createElement('button')
          swap.textContent = sense === 1 ? '改为逆环' : '改为顺环'
          swap.onclick = () => {
            sense = sense === 1 ? -1 : 1
            loop.innerHTML = ringDiagram(route(current.line, current.start, sense), 0)
            pick(current.start)
          }
          choices.append(swap)
        }
      }
    }
    if (locked) {
      tip.textContent = '行程中可查看地图，到站后再选择目的地。'
      if (s === current.start) info.textContent = current.start === current.end ? '高速环游中' : '出发站'
    }
    if (!locked && current.start !== parkStops[1] && s !== parkStops[1]) {
      const home = document.createElement('button')
      home.textContent = '选择中央公园'
      home.onclick = () => pick(parkStops[1])
      choices.append(home)
    }
  }
  function magnify(on: boolean) {
    map.classList.toggle('magnified', on)
    zoom.textContent = on ? '还原' : '放大'
    zoom.setAttribute('aria-label', on ? '还原线路图' : '放大线路图')
    const [u, v] = orbit ? [0.5, 0.5] : mapUV(selected.s, selected.a)
    map.scrollLeft = on ? map.scrollWidth * u - map.clientWidth * 0.5 : 0
    map.scrollTop = on ? map.scrollHeight * v - map.clientHeight * 0.5 : 0
  }
  function diagram(on: boolean) {
    orbit = on
    sheet.hidden = on
    loop.style.display = on ? 'block' : 'none'
    get('.routeKey').style.visibility = on ? 'hidden' : 'visible'
    scenic.setAttribute('aria-pressed', String(on))
    regional.setAttribute('aria-pressed', String(!on))
    pick(on ? current.start : selected)
    magnify(false)
  }
  panel.querySelector('.network')!.addEventListener('click', (e) => {
    const group = (e.target as Element).closest<SVGGElement>('[data-stop]')
    const stop = group && stations.find((k) => k.id === group.dataset.stop)
    if (stop) pick(stop)
  })
  map.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const target = (e.target as Element).closest<SVGGElement>('[data-stop]')
      if (target) {
        e.preventDefault()
        pick(stations.find((k) => k.id === target.dataset.stop)!)
      }
    }
  })
  function selectFromList(s: Stop) {
    selected = s
    diagram(false)
    choices.querySelector('button')?.focus()
  }
  input.oninput = () => {
    const clean = (s: string) => s.toLowerCase().replace(/\s+/g, '')
    const query = clean(input.value)
    found.hidden = !query
    found.replaceChildren()
    if (!query) return
    const hits = [...landmarks, ...portStops, ...hubs].filter((k) =>
      clean(
        k.name + ' ' + k.id + ' ' + k.en + (k === parkStops[1] ? ' 中央公园与议政厅 D15' : ''),
      ).includes(query),
    )
    hits.sort(
      (a, b) =>
        Number(clean(b.name) === query || clean(b.id) === query) -
        Number(clean(a.name) === query || clean(a.id) === query),
    )
    found.scrollTop = 0
    for (const k of hits) {
      const button = document.createElement('button')
      button.innerHTML = `${k.name}<small>${k.id}</small>`
      button.onclick = () => selectFromList(k)
      found.append(button)
    }
    if (!hits.length) found.textContent = '没有匹配的站点'
  }
  input.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'Enter' && !found.hidden) {
      e.preventDefault()
      found.querySelector('button')?.click()
    } else if (e.key === 'ArrowDown') found.querySelector('button')?.focus()
  }
  panel.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element).closest('.finder')) found.hidden = true
  })
  input.onfocus = () => {
    if (input.value) found.hidden = false
  }
  regional.onclick = () => diagram(false)
  scenic.onclick = () => diagram(true)
  zoom.onclick = () => magnify(!map.classList.contains('magnified'))
  get('#backToStation').onclick = () => panel.close()
  return (
    leg: Leg,
    options: { ground: boolean; locked: boolean; aboard: boolean; distance: number; target?: Stop },
  ) => {
    current = leg
    sense = leg.dir
    ground = options.ground
    locked = options.locked
    aboard = options.aboard
    const pos = locationAt(current, options.distance)
    const [u, v] = xy(pos)
    const cab = get('#movingCab')
    cab.setAttribute('cx', String(u))
    cab.setAttribute('cy', String(v))
    const ring = leg.line.ring && leg.line.stops.includes(leg.start) && leg.facing !== -1
    scenic.hidden = !ring
    loop.innerHTML = ring
      ? ringDiagram(leg, leg.path && leg.start !== leg.end ? 0 : options.distance)
      : ''
    const see = get<HTMLAnchorElement>('#seeLine')
    see.href = linkTo('/rama?view=city&line=' + ringLines[leg.start.ring].id)
    get('#actualStation').textContent = leg.start.name + '　出发'
    selected =
      options.target ??
      (locked
        ? leg.end
        : leg.start === parkStops[1]
          ? districtStops.find((k) => k.name === '蓝星海洋馆')!
          : parkStops[1])
    panel.showModal()
    get('#backToStation').focus({ preventScroll: true })
    diagram(!!ring && locked && options.target === leg.start)
    panel.scrollTop = 0
  }
}
