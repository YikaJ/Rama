// Use the logical viewport: a temporary reduction of the GPU render scale
// must never also remove scene detail or narrative content.
export function projectedPixels(
  metres: number,
  distance: number,
  height: number,
  verticalFov: number,
) {
  return (
    (metres * height) /
    (2 * Math.tan((verticalFov * Math.PI) / 360) * Math.max(0.01, distance))
  )
}
export type Thresholds = { enter: number; leave: number; prefetch: number }
export function detailDemand(
  pixels: number,
  shown: boolean,
  pinned: boolean,
  t: Thresholds,
) {
  if (pinned || pixels >= (shown ? t.leave : t.enter)) return 'show'
  if (pixels >= t.prefetch) return 'prepare'
  return 'release'
}

// A slot owns one resource, never the shared textures/materials it refers to.
// Forecast requests run at idle. An explicit close-up takes priority. On exit
// keep a short warm interval so reversing a camera does not rebuild everything.
export class SceneSlot<T> {
  private value?: T
  private pending?: () => void
  private timer?: ReturnType<typeof setTimeout>
  private create: () => T
  private dispose: (value: T) => void
  private keepMs: number
  loads = 0
  releases = 0
  lastBuildMs = 0
  constructor(create: () => T, dispose: (resource: T) => void, keepMs = 10000) {
    this.create = create
    this.dispose = dispose
    this.keepMs = keepMs
  }
  get resident() {
    return this.value
  }
  private retain() {
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
  }
  require() {
    this.retain()
    this.pending?.()
    this.pending = undefined
    if (this.value === undefined) {
      const t = performance.now()
      this.value = this.create()
      this.lastBuildMs = performance.now() - t
      this.loads++
    }
    return this.value
  }
  prepare() {
    this.retain()
    if (this.value !== undefined || this.pending) return
    const build = () => {
      this.pending = undefined
      this.require()
    }
    if (typeof requestIdleCallback === 'function') {
      const token = requestIdleCallback(build, { timeout: 420 })
      this.pending = () => cancelIdleCallback(token)
    } else {
      const token = setTimeout(build, 0)
      this.pending = () => clearTimeout(token)
    }
  }
  release() {
    this.pending?.()
    this.pending = undefined
    if (this.timer !== undefined || this.value === undefined) return
    this.timer = setTimeout(() => this.clear(), this.keepMs)
  }
  clear() {
    this.retain()
    this.pending?.()
    this.pending = undefined
    if (this.value === undefined) return
    this.dispose(this.value)
    this.value = undefined
    this.releases++
  }
  report() {
    return {
      resident: !!this.value,
      loading: !!this.pending,
      loads: this.loads,
      releases: this.releases,
      lastBuildMs: this.lastBuildMs,
    }
  }
}

// The first request starts preparation. Speculation and activation share
// the promise. A failed attempt is never published as a ready resource.
export function prepareOnce<T>(load:()=>Promise<T>){
  let pending:Promise<T>|undefined
  return ()=>pending??=load().catch(error=>{
    pending=undefined
    throw error
  })
}

// A build yields at explicit boundaries, never while changing GPU state.
// Leave room for input, animation and composition of the active view.
export function frameSlice(milliseconds=6){
  let started=performance.now()
  return async(force=false)=>{
    if(!force&&performance.now()-started<milliseconds)return
    if(typeof document!=='undefined' && !document.hidden)await new Promise<number>(resolve=>requestAnimationFrame(resolve))
    started=performance.now()
  }
}
