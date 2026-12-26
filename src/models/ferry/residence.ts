import { Group, PerspectiveCamera, Vector3 } from 'three'
import { SceneSlot, detailDemand, projectedPixels } from '../../scene/residency'
import { geometryBudget, releaseOwned } from '../../scene/resources'
import { inspectionShell } from '../shuttle'
import { flightFittings } from './flightDeck'
import { updateThrottle } from './instruments'

function release(group: Group) {
  releaseOwned(group)
  if (typeof window !== 'undefined')
    queueMicrotask(() => window.dispatchEvent(new Event('gm-residency')))
}
const levels = { enter: 170, leave: 125, prefetch: 104 }
const focus = new Vector3()
export class ShuttleResidence {
  private hull = new SceneSlot(inspectionShell, release)
  private detail = new SceneSlot(() => {
    const cabin = flightFittings()
    this.detailBytes = geometryBudget(cabin).bytes
    return cabin
  }, release)
  private active?: Group
  private outline?: import('three').Object3D
  private detailBytes = 0
  private hullBytes = 0
  private shown = false
  open() {
    const shell = this.hull.require()
    this.hullBytes = geometryBudget(shell).bytes
    const ship = shell.clone()
    this.active = ship
    this.outline = ship.getObjectByName('flight deck outline')!
    return ship
  }
  prefetch() {
    if (this.active && !this.shown) this.detail.prepare()
  }
  cancelPrefetch() {
    if (!this.shown) this.detail.release()
  }
  get detailed() {
    return this.shown
  }
  pin(power: number) {
    if (!this.active || this.shown) return
    const group = this.detail.require()
    this.active.add(group)
    updateThrottle(group, power)
    this.outline!.visible = false
    this.shown = true
  }
  update(
    camera: PerspectiveCamera,
    viewport: number,
    force: boolean,
    power: number,
  ) {
    const ship = this.active
    if (!ship) return false
    const before = this.shown
    const distance = camera.position.distanceTo(
      ship.localToWorld(focus.set(0, 1, -14.15)),
    )
    const size = projectedPixels(4.3, distance, viewport, camera.fov)
    const demand = detailDemand(size, this.shown, force, levels)
    if (demand === 'show') this.pin(power)
    else {
      if (this.shown) {
        this.detail.resident?.removeFromParent()
        this.outline!.visible = true
        this.shown = false
      }
      if (demand === 'prepare') this.detail.prepare()
      else this.detail.release()
    }
    return before !== this.shown
  }
  close() {
    if (!this.active) return
    this.detail.resident?.removeFromParent()
    this.outline = undefined
    this.active = undefined
    this.shown = false
    this.hull.release()
    this.detail.release()
  }
  report() {
    return {
      shell: this.hull.report(),
      fittings: this.detail.report(),
      detail: this.shown ? '驾驶舱细节' : '外观轮廓',
      bytes:
        (this.hull.resident ? this.hullBytes : 0) +
        (this.detail.resident ? this.detailBytes : 0),
    }
  }
}
