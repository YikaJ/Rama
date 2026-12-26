import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { caseMarkers } from './caseMarkers'
import type { DoorTarget } from './models/ferry/passageDoors'
import { deck, floorAt, type Walker } from './models/ferry/layout'
import type { FlightCase } from './models/ferry/flightCases'
import type { CasePose } from './models/ferry/caseMotion'

const phases: Record<CasePose['phase'], string> = {
  sealed: '开启',
  venting: '泄压中',
  unlocking: '解锁中',
  opening: '开盖中',
  open: '合上',
  closing: '合盖中',
  locking: '锁定中',
  charging: '复压中',
}
function write(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text
}
function show(node: HTMLElement, on: boolean) {
  if (node.hidden !== !on) node.hidden = !on
}

export function boardingHud(
  camera: PerspectiveCamera,
  screenSpace: boolean,
  items: FlightCase[],
) {
  const markers = caseMarkers(camera, items)
  const node = (id: string) => document.getElementById(id)!
  const prompt = node('casePrompt'),
    label = node('caseLabel'),
    key = node('caseKey')
  const verb = node('verb'),
    nearId = node('nearCaseId'),
    mode = node('focusMode')
  const line = node('pressureLine'),
    gauge = node('caseGauge'),
    reading = node('caseReading')
  const focus = node('activateFocus'),
    focusText = node('focusText')
  const doorMark = node('doorMark'),
    doorName = node('doorMarkLabel'),
    legendIcon = node('focusLegendIcon')
  const meterName = node('meterName')
  const anchor = new Vector3(),
    body = new Vector3()
  node('walking').classList?.toggle('directRenderer', !screenSpace)
  function focusing(active: boolean) {
    show(mode, active)
    focus.setAttribute('aria-pressed', String(active))
    write(focusText, active ? '退出聚焦' : '聚焦')
  }
  type Pin = {
    marker: Vector3
    reachable: boolean
    caption: string
    symbol: string
  }
  function objectPin(gate?: Pin, player?: Walker, showPlayer = true, y = 0) {
    let visible = false
    if (gate && doorMark.style && (!mode.hidden || !gate.reachable)) {
      anchor.copy(gate.marker).project(camera)
      if (
        Math.abs(anchor.x) < 0.955 &&
        Math.abs(anchor.z) <= 1 &&
        Math.abs(anchor.y) < 0.98
      ) {
        const left = (1 + anchor.x) * window.innerWidth * 0.5
        const top = Math.max(131, (1 - anchor.y) * window.innerHeight * 0.5)
        let shift = 0
        if (player && showPlayer && !mode.hidden) {
          body
            .set(player.x, y + 1.63, player.z)
            .applyMatrix4(camera.matrixWorldInverse)
          const radius = Math.min(
            window.innerWidth * 0.22,
            (0.245 *
              camera.projectionMatrix.elements[5] *
              window.innerHeight *
              0.5) /
              Math.max(0.12, -body.z),
          )
          body.applyMatrix4(camera.projectionMatrix)
          const dx = left - (body.x + 1) * window.innerWidth * 0.5
          const dy = top - 48 - (1 - body.y) * window.innerHeight * 0.5
          const offset =
            Math.max(0, radius + 32 - Math.abs(dx)) *
            (1 - MathUtils.smoothstep(Math.abs(dy), radius + 16, radius + 88))
          shift = Math.round(
            MathUtils.clamp(
              (dx < 0 ? -1 : 1) * offset,
              38 - left,
              window.innerWidth - 38 - left,
            ),
          )
        }
        doorMark.style.setProperty('--shift', shift + 'px')
        doorMark.style.setProperty('--slope', Math.atan2(shift, 29) + 'rad')
        doorMark.style.setProperty('--stem', Math.hypot(29, shift) + 'px')
        const place =
          'translate3d(' + left.toFixed(1) + 'px,' + top.toFixed(1) + 'px,0)'
        if (doorMark.style.transform !== place) doorMark.style.transform = place
        write(doorName, gate.caption)
        const icon = doorMark.querySelector?.('use')
        if (icon && icon.getAttribute('href') !== gate.symbol)
          icon.setAttribute('href', gate.symbol)
        doorMark.classList.toggle('inReach', gate.reachable)
        visible = true
      }
    }
    show(doorMark, visible)
    const symbol = visible && gate ? gate.symbol : '#usableSymbol'
    if (legendIcon.getAttribute?.('href') !== symbol)
      legendIcon.setAttribute('href', symbol)
    return visible
  }
  function project(
    item: FlightCase | undefined,
    player: Walker,
    showPlayer: boolean,
    gate?: DoorTarget,
    candidates: readonly FlightCase[] = items,
  ) {
    markers.frame(
      player,
      item,
      !mode.hidden,
      showPlayer,
      objectPin(
        gate && {
          marker: gate.marker,
          reachable: gate.reachable,
          caption: gate.door.spec.label,
          symbol: '#hatchSymbol',
        },
        player,
        showPlayer,
        floorAt(player.x, player.z),
      ),
      candidates,
    )
    const door = gate?.reachable ? gate.door : undefined
    show(prompt, !!item || !!door)
    if (!item && !door) return
    let action = '',
      busy = false,
      progress: number | undefined
    if (door && gate) {
      action = door.status
      busy = door.busy
      write(
        label,
        busy ? door.spec.name + '　' + action : action + door.spec.name,
      )
      write(nearId, door.id === 'outer' || busy ? door.spec.label : '')
      show(nearId, door.id === 'outer' || busy)
      write(verb, busy ? action : action + door.spec.name)
      if (busy) progress = door.progress
      anchor.copy(gate.anchor)
    } else if (item) {
      const { x, z, w, h, id } = item.pack
      const { pose } = item.cycle
      busy = item.cycle.busy
      action = phases[pose.phase]
      write(label, busy ? id + '　' + action : action + ' ' + id + ' 航空箱')
      write(nearId, id)
      show(nearId, true)
      if (pose.phase === 'venting' || pose.phase === 'charging')
        progress = pose.pressure
      anchor.set(
        x - Math.sign(x) * (w * 0.5 - 0.01),
        deck.main + h * 0.5 - 0.038,
        z,
      )
    }
    show(key, !busy)
    show(line, progress !== undefined)
    if (progress !== undefined) {
      write(meterName, door ? '行程' : '压差')
      gauge.style?.setProperty('--pressure', String(progress))
      write(reading, Math.round(progress * 100) + '%')
    }
    place(player, showPlayer, floorAt(player.x, player.z), action, busy, door)
  }
  function surface(
    target:
      | (Pin & { point: Vector3; action: string; progress?: number })
      | undefined,
    player: Vector3,
    showPlayer: boolean,
  ) {
    const visible = objectPin(target, player, showPlayer, player.y)
    show(node('focusLegend'), visible && !mode.hidden)
    show(prompt, !!target?.reachable)
    if (!target || !target.reachable) return
    const busy = target.progress !== undefined
    write(label, target.action)
    write(verb, target.action)
    show(nearId, false)
    show(key, !busy)
    show(line, busy)
    if (target.progress !== undefined) {
      write(meterName, '行程')
      gauge.style?.setProperty('--pressure', String(target.progress))
      write(reading, Math.round(target.progress * 100) + '%')
    }
    anchor.copy(target.point)
    place(player, showPlayer, player.y, target.action, busy)
  }
  function place(
    player: Walker,
    showPlayer: boolean,
    y: number,
    action: string,
    busy: boolean,
    door?: DoorTarget['door'],
  ) {
    if (!prompt.style) return
    const width = window.innerWidth,
      height = window.innerHeight
    anchor.project(camera)
    const behind = anchor.z > 1
    const px = (behind ? -1 : 1) * anchor.x
    const edge =
      behind || Math.abs(px) > 0.94 ? (px < 0 ? 'left' : 'right') : ''
    const left = MathUtils.clamp(width * (1 + px) * 0.5, 33, width - 33)
    const top = MathUtils.clamp(
      height * (1 - anchor.y) * 0.5,
      115,
      height - 104,
    )
    // Prefer the side away from the character. Use a short edge cue when
    // the player has walked alongside the case and its lock is off screen.
    let right = px <= 0.025
    if (showPlayer && !edge) {
      body.set(player.x, y + 1.22, player.z).project(camera)
      const actorX = (body.x + 1) * width * 0.5
      const room = left > actorX ? width - left : left
      if (room >= 242) right = left > actorX
    }
    const below = !edge && top < height - 156 ? 'yes' : 'no'
    if (prompt.dataset.below !== below) prompt.dataset.below = below
    const compact = !!edge || (right ? width - left : left) < 248
    if (door) {
      if (!busy && compact)
        write(verb, action + (door.id === 'outer' ? '舱门' : door.spec.label))
    } else if (items.length)
      write(verb, busy || compact ? action : action + '航空箱')
    const place =
      'translate3d(' + left.toFixed(1) + 'px,' + top.toFixed(1) + 'px,0)'
    if (prompt.style.transform !== place) prompt.style.transform = place
    if (prompt.dataset.edge !== edge) prompt.dataset.edge = edge
    const side = right ? 'right' : 'left'
    if (prompt.dataset.side !== side) prompt.dataset.side = side
  }
  function reset() {
    markers.reset()
    prompt.hidden = doorMark.hidden = true
    focusing(false)
  }
  return { focusing, project, surface, reset, dispose: markers.dispose }
}
