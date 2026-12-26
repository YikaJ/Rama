// A desktop shell can keep multiple WebGL previews "visible" simultaneously.
// Give the last interacted city its frame budget. Passive copies retain the
// last image and can resume immediately on focus, pointer input or scrolling.
// If the active tab disappears unexpectedly, its heartbeat expires.
export function previewActivity() {
  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('galactic-mystery:orbital-preview')
      : undefined
  const listeners = new AbortController()
  const signal = listeners.signal
  const key = Math.random().toString(36)
  let owner = '',
    lease = 0,
    sent = 0,
    chosen = 0
  let wake = true
  function claim(renew?: Event | true) {
    if (document.hidden || !channel) return
    if (owner !== key) wake = true
    owner = key
    if (renew !== true) chosen = performance.timeOrigin + performance.now()
    sent = performance.now()
    channel.postMessage({ key, active: true, chosen })
  }
  function leave() {
    if (owner === key) channel?.postMessage({ key, active: false })
    owner = ''
    wake = true
  }
  if (channel) {
    channel.onmessage = ({ data }) => {
      if (data?.active) {
        if (
          data.chosen < chosen ||
          (data.chosen === chosen && data.key < owner)
        )
          return
        chosen = data.chosen
        owner = data.key
        lease = performance.now() + 2600
      } else if (owner === data?.key) {
        owner = ''
      }
    }
    for (const type of ['focus', 'pointerdown', 'keydown', 'wheel'])
      window.addEventListener(type, claim, {
        signal,
        passive: true,
        capture: true,
      })
    document.addEventListener(
      'visibilitychange',
      () => (document.hidden ? leave() : claim()),
      { signal },
    )
    window.addEventListener('pagehide', leave, { signal })
    claim()
  }
  return {
    active(now: number) {
      if (!channel) return true
      if (owner !== key) {
        if (owner && now < lease) return false
        claim()
      } else if (now - sent > 850) claim(true)
      return true
    },
    resumed() {
      const first = wake
      wake = false
      return first
    },
    dispose() {
      leave()
      listeners.abort()
      channel?.close()
    },
  }
}
