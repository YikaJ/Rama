import { Box3, Ray, Vector3, MathUtils, type PerspectiveCamera } from 'three'
import {
  cargoIndex,
  deck,
  type CargoPack,
  type Walker,
} from './models/ferry/layout'
import { focusCapacity } from './models/ferry/caseQuery'
import type { FlightCase } from './models/ferry/flightCases'

// Cheap visibility queries against cargo envelopes. Check multiple points on
// the front lip because, down the aisle, only the near corner may be visible.
export function caseSightline() {
  const obstacles: CargoPack[] = []
  const bounds = new Box3()
  const line = new Ray(),
    hit = new Vector3()
  return (eye: Vector3, point: Vector3, item: FlightCase) => {
    const distance = eye.distanceToSquared(point)
    if (eye.z < -7.65) {
      const t = (-7.65 - eye.z) / (point.z - eye.z)
      if (Math.abs(eye.x + t * (point.x - eye.x)) > deck.portal) return false
    }
    line.origin.copy(eye)
    line.direction.subVectors(point, eye).normalize()
    cargoIndex.query(
      Math.min(eye.x, point.x),
      Math.min(eye.z, point.z),
      Math.max(eye.x, point.x),
      Math.max(eye.z, point.z),
      obstacles,
    )
    for (const box of obstacles) {
      if (box === item.pack) continue
      bounds.min.set(box.x - box.w / 2, deck.main, box.z - box.d / 2)
      bounds.max.set(box.x + box.w / 2, deck.main + box.h, box.z + box.d / 2)
      if (
        line.intersectBox(bounds, hit) &&
        hit.distanceToSquared(eye) < distance - 0.001
      )
        return false
    }
    return true
  }
}

export function caseMarkers(camera: PerspectiveCamera, items: FlightCase[]) {
  const layer = document.getElementById('objectMarks')!,
    legend = document.getElementById('focusLegend')!
  const pins = items.slice(0, focusCapacity).map((item) => {
    const pin = document.createElement('div')
    pin.className = 'objectMark'
    pin.hidden = true
    pin.innerHTML =
      '<svg width="40" height="40" aria-hidden="true"><use href="#usableSymbol"/></svg><b>' +
      item.pack.id +
      '</b><i></i>'
    layer.append?.(pin)
    return { item, pin, shift: 0 }
  })
  const clear = caseSightline()
  const world = new Vector3(),
    point = new Vector3(),
    head = new Vector3()
  const offsets = [0, 0, -0.31, 0.31, -0.45, 0.45]
  function frame(
    p: Walker,
    target: FlightCase | undefined,
    scanning: boolean,
    showPlayer: boolean,
    doorVisible = false,
    candidates: readonly FlightCase[] = items,
  ) {
    const inside = p.z > -7.65 && Math.abs(p.x) < deck.holdHalf
    if (!inside || !layer.style) {
      layer.hidden = true
      legend.hidden = !(doorVisible && scanning)
      return
    }
    const width = window.innerWidth,
      height = window.innerHeight
    head.set(p.x, deck.main + 1.63, p.z).applyMatrix4(camera.matrixWorldInverse)
    const radius = MathUtils.clamp(
      (0.17 * height * camera.projectionMatrix.elements[5]) / (-2 * head.z),
      18,
      74,
    )
    head.applyMatrix4(camera.projectionMatrix)
    const headX = (head.x + 1) * width * 0.5,
      headY = (1 - head.y) * height * 0.5
    let count = 0
    for (let i = 0; i < pins.length; i++) {
      const marker = pins[i],
        pin = marker.pin,
        item = candidates[i]
      if (!item) {
        if (!pin.hidden) pin.hidden = true
        continue
      }
      if (marker.item !== item) {
        marker.item = item
        pin.querySelector('b')!.textContent = item.pack.id
      }
      const { x, z, w, d, h } = item.pack
      const selected = item === target
      if (!scanning && (selected || Math.abs(p.z - z) > 6.8)) {
        pin.hidden = true
        continue
      }
      // On nearby cases favour the visible end of the rail. A fixed pin
      // at the centre of a long rail can land on the player's shoulder.
      const dz = camera.position.z - z
      offsets[0] =
        0.37 *
        MathUtils.clamp(dz / 2, -1, 1) *
        (1 - MathUtils.smoothstep(Math.abs(dz), 5, 7))
      let visible = false
      for (const offset of offsets) {
        world.set(
          x - Math.sign(x) * (w / 2 - 0.044),
          deck.main + h - 0.025 - item.cycle.pose.lift * 0.166,
          z + offset * d,
        )
        point.copy(world).project(camera)
        if (
          Math.abs(point.z) > 1 ||
          Math.abs(point.x) > 0.967 ||
          point.y < -0.88 ||
          point.y > 0.77 ||
          !clear(camera.position, world, item)
        )
          continue
        const left = Math.max(
          31,
          Math.min(width - 31, (point.x + 1) * width * 0.5),
        )
        const top = (1 - point.y) * height * 0.5
        if (top < 125) continue
        // Keep the pin on the actual case. Only the icon at the other
        // end of the leader moves around the avatar's head and shoulders.
        let shift = 0
        if (scanning && showPlayer) {
          const dx = left - headX,
            dy = top - 48 - headY
          const clearance = radius + 28
          const weight =
            1 - MathUtils.smoothstep(Math.abs(dy), radius + 25, radius + 77)
          shift = MathUtils.clamp(
            Math.sign(dx || 1) * Math.max(0, clearance - Math.abs(dx)) * weight,
            30 - left,
            width - left - 30,
          )
        }
        shift = Math.round(shift)
        if (marker.shift !== shift) {
          marker.shift = shift
          pin.style.setProperty('--shift', shift + 'px')
          pin.style.setProperty('--slope', Math.atan2(shift, 29) + 'rad')
          pin.style.setProperty('--stem', Math.hypot(29, shift) + 'px')
        }
        const pos =
          'translate3d(' + left.toFixed(1) + 'px,' + top.toFixed(1) + 'px,0)'
        if (pin.style.transform !== pos) pin.style.transform = pos
        if (pin.hidden) pin.hidden = false
        pin.classList.toggle('inReach', selected)
        visible = true
        count++
        break
      }
      if (!visible && !pin.hidden) pin.hidden = true
    }
    if (layer.hidden !== (count === 0)) layer.hidden = count === 0
    const hideLegend = !scanning || (count === 0 && !doorVisible)
    if (legend.hidden !== hideLegend) legend.hidden = hideLegend
  }
  function reset() {
    layer.hidden = legend.hidden = true
  }
  return { frame, reset, dispose: () => layer.replaceChildren?.() }
}
