// Homogeneous actions run inside one ordered system. Work is proportional
// to the number moving, including their terminal update, never the room size.
export function activeMotions<T>(advance: (item: T, dt: number) => boolean) {
  const live = new Set<T>()
  let peak = 0,
    visits = 0,
    last = 0
  function wake(item: T) {
    live.add(item)
    peak = Math.max(peak, live.size)
  }
  function step(dt: number) {
    // A completion can wake another action. Defer new members to the next
    // tick instead of giving them the elapsed time of their predecessor.
    last = live.size
    if (!last) return false
    let remaining = last
    for (const item of live) {
      if (!advance(item, dt)) live.delete(item)
      if (--remaining === 0) break
    }
    visits += last
    return true
  }
  function reset() {
    live.clear()
    peak = visits = last = 0
  }
  return {
    wake,
    step,
    reset,
    get size() {
      return live.size
    },
    stats: (name?: (item: T) => string) => ({
      active: live.size,
      peak,
      visits,
      last: live.size ? last : 0,
      ids: name ? Array.from(live, name) : [],
    }),
  }
}
