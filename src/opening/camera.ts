import * as T from 'three'
import type { Cast } from './actors'
import type { Optics } from '../rendering/film'
import { vec, up } from './fabric'
import { ease, clamp, type OpeningClock } from './sequence'
import type { gasSky } from './sky'
import { localRadius } from './space'
const mix = T.MathUtils.lerp
// C² start / stop, for a head settling on a mark or a dolly coming to rest.
const settle = (s: number, start: number, end: number) => {
  const x = clamp((s - start) / (end - start))
  return x * x * x * (10 + x * (6 * x - 15))
}
type V = [number, number, number]
const track = (...points: V[]) =>
  new T.CatmullRomCurve3(
    points.map((v) => vec(...v)),
    false,
    'centripetal',
  )
const engine = track([-734, -2212, -271], [-691, -2194, -163], [-589, -2138, -31])
const wide = track([-2510, -4540, 3020], [-2360, -4140, 2733], [-2040, -3824, 2548])
const approach = track([-1260, -1176, 1737], [-836, -849, 1086], [-541, -491, 786], [-307, -279, 569])
const pair = track([-10.26, -7.69, 14.81], [-7.17, -5.11, 10.21], [-4.264, -3.15, 7.33])
const diagnosis = track([0.441, -1.89, 1.241], [0.548, -1.828, 1.198], [0.68, -1.842, 1.12])
const profile = track([1.193, -0.782, 0.38], [1.051, -0.743, 0.528], [0.926, -0.661, 0.718])
export function director(
  cam: T.PerspectiveCamera,
  cast: Cast,
  lens: Optics,
  sky: ReturnType<typeof gasSky>,
) {
  let shadow = 0
  function aim(eye: T.Vector3, p: T.Vector3, fov: number, roll = 0, dof = 0, focus?: T.Vector3) {
    cam.position.copy(eye)
    cam.up.copy(up)
    cam.lookAt(p)
    cam.rotateZ(roll)
    cam.fov = fov
    const forward = p.clone().sub(eye).normalize()
    lens.focus = Math.max(0.04, (focus ?? p).clone().sub(eye).dot(forward))
    lens.dof = dof
    shadow = p.y
  }
  return (clock: OpeningClock) => {
    const t = clock.time,
      f = clock.real,
      n = clock.shot,
      A = cam.aspect,
      s = clock.timecode
    const { lead, hip, pack, guide, anchor, other } = cast
    const micro = Math.sin(f * 2.3) * 0.006 + Math.sin(f * 3.7) * 0.003
    let planet = [4, 4, 1, 0],
      star = 1
    lens.exposure = 1.04
    lens.black = 0
    lens.flash = 0
    lens.lampPower = lens.streak = lens.lampX = lens.lampY = 0
    lens.mask = 0
    lens.blur = 0
    cam.near = n <= 2 ? 26 : 0.037
    cam.far = n <= 2 ? 22000 : 138
    if (n === 1 && s < 2.68) {
      // Start inside the industrial scale of the machine, then cut on the
      // bass decay to the same port, now with the wheel above it.
      const u = clamp(s / 2.68)
      aim(
        engine.getPoint(u),
        vec(-394 + u * 86, -1775 - 136 * u, -205 + u * 123),
        42,
        -0.517 + 0.017 * u,
        1.6,
      )
      planet = [1.431, -1.121, 1.35, 0.709]
      lens.black = 1 - ease(s, 0.03, 0.53)
      lens.exposure = 0.874
    } else if (n === 1) {
      const u = 1 - (1 - clamp((s - 2.68) / 6.42)) ** 1.64
      aim(wide.getPoint(u), vec(1042 - 195 * u, -291 - 257 * u, -localRadius), 51.8, -0.612 + 0.056 * u)
      planet = [1.195 + 0.121 * u, -1.126 + 0.115 * u, 1.372, 0.758]
      lens.exposure = 1.096
      lens.black = ease(s, 9.02, 9.57)
    } else if (n === 2) {
      const v = clamp((s - 9.6) / 4.8),
        u = 1 - (1 - v) ** 1.82
      aim(
        approach.getPoint(u),
        vec(-198 * (1 - u), 311 * (1 - u) - 38, -66 * (1 - u)),
        48.3,
        -0.244 + 0.164 * u,
      )
      planet = [A * 0.655, -1.058 - 0.182 * u, 1.36, 0.729]
      lens.black = 1 - ease(s, 9.6, 9.92)
      lens.exposure = 1.066
    } else if (n === 3 && s < 17.36) {
      const u = settle(s, 14.23, 17.6)
      const p = lead.clone().add(vec(-0.08 + 0.094 * u, 0.687, 0.016 - 0.13 * u))
      aim(
        profile.getPoint(u),
        p,
        34,
        -0.048 + 0.023 * u,
        7.64,
        lead.clone().add(vec(0.169, 0.693, -0.224)),
      )
    } else if (n === 3) {
      // The first full two-shot establishes who is above whom and the
      // spacing between workers before a single input is requested.
      const u = 1 - (1 - (s - 17.36) / 6.64) ** 1.58
      aim(
        pair.getPoint(u),
        vec(0.27 - 0.596 * u, mix(-2.47, -1.192, u), 0.361),
        30.6,
        -0.123 + 0.084 * u,
        2.06,
      )
    } else if (n === 4 && t < 11.17) {
      if (s < 26.28) {
        const u = clamp((s - 24) / 2.28)
        aim(
          vec(-2.422 + 0.435 * u, hip.y - 1.01, 1.246 + 0.481 * u),
          vec(0.164, -1.333 + 0.324 * u, 0.486),
          46,
          -0.229 - 0.032 * u,
          2.1,
          lead,
        )
        planet = [A * 0.775, 0.683 - 0.14 * u, 0.877, 0.43]
      } else {
        // Reverse to Zhu on the reply, then follow the eyeline to C03.
        const u = settle(s, 26.33, 29.096),
          listen = settle(s, 27.71, 29.12)
        const face = hip.clone().add(vec(-0.097, 0.747, -0.223))
        const eye = vec(-1.165 + 0.2 * u, hip.y + 1.273 + 0.007 * u, 0.69 + 0.477 * u)
        const p = face.clone().add(vec(0.07, 0.026, 0.083))
        p.lerp(cast.service.handle, 0.268 * listen)
        aim(eye, p, 34, -0.066 + 0.086 * u, 7.18, face.clone().lerp(cast.service.handle, 0.26 * listen))
        planet = [A * 0.751, 0.663, 0.991, 0.328]
      }
    } else if (n === 4) {
      const u = settle(s, 29.014, 32.57),
        contact = clock.serviced(1, 0.96)
      const eye = diagnosis.getPoint(u)
      eye.y += micro * 0.63
      const p = vec(0.899 + 0.107 * u - 0.186 * contact, -2.059 - 0.023 * u + 0.062 * contact, 0.267)
      const focus = cast.service.handle.clone().lerp(cast.service.detector, clock.focus * (1 - contact))
      aim(eye, p, 38.4, -0.066 + 0.053 * u, 4.37, focus)
      lens.mask = 0.873
    } else if (n === 5) {
      const s = clock.climbing
      const rise = Math.sin((s % 1) * Math.PI) ** 2
      const glance = settle(clock.timecode, 44.61, 45.99)
      const viewY = hip.y + 0.723 + micro
      const p = vec(hip.x + 0.018 * Math.sin(f * 1.6), viewY, hip.z + 0.018)
      const bob = 0.016 * Math.sin(Math.PI * s)
      aim(
        p,
        vec(
          0.015 + 0.075 * Math.sin(s * 3.14),
          viewY + (0.501 + 0.231 * rise + 0.982 * glance) * (p.z - 0.187) + bob,
          0.187,
        ),
        74,
        -0.022 + 0.036 * Math.sin(s * 3.14) + micro,
        2.69,
        vec(0, viewY + 0.061, 0.236),
      )
      lens.mask = 0.92
    } else if (n === 6) {
      // Let him finish the joke on camera. The focus goes from his
      // faceplate to the hand before the offending fastener gets a close-up.
      const u = settle(s, 47.762, 51.361)
      const face = lead.clone().add(vec(0.095, 0.679, -0.231))
      const p = face.clone().lerp(vec(0.352, 1.572, 0.217), 0.94 * u)
      const eye = vec(1.142 - 0.273 * u, 1.241 + 0.201 * u + micro * 0.2, 0.553 + 0.435 * u)
      aim(eye, p, 37.8, -0.064 + 0.031 * u, 9.14, face.lerp(other.p, settle(s, 48.851, 50.24)))
    } else if (n === 7) {
      const u = settle(s, 52.16, 54.53)
      const bolt = vec(0.5, 1.6, 0.064)
      const eye = vec(0.748 - 0.175 * u, 1.734 - 0.039 * u, 0.664 - 0.114 * u)
      const p = vec(0.378 + 0.075 * u, 1.611, 0.098)
      aim(
        eye,
        p,
        29,
        -0.081,
        10.4,
        other.p
          .clone()
          .add(vec(0, 0, 0.061))
          .lerp(bolt, settle(s, 52.49, 53.456)),
      )
    } else if (n === 8) {
      // Let the handle retreat through frame. The empty bolt holes stay put.
      const u = settle(s, 54.812, 56.92)
      const eye = vec(0.619 + 0.071 * u, 1.836 + 0.137 * u, 0.879 + 0.185 * u)
      const p = vec(0.264 - 0.068 * u, 1.584 - 0.081 * u, 0.13 + 0.041 * u)
      aim(eye, p, 36.2, 0.05 - 0.114 * u, 5.61, other.p.clone().lerp(vec(0.309, 1.6, 0.013), 0.945 * u))
    } else if (s < 61.92 && n <= 10) {
      // Keep the loose socket on screen while Zhu lunges. The player's
      // press moves the white glove first, and the visor follows it.
      const press = clock.action(3, 0.828)
      const push = settle(s, 59.61, 61.83)
      const follow = pack.clone().add(vec(-0.036, 0.106 - 0.09 * press, 0.038))
      const high = cast.black.p.clone().add(vec(0.046, -0.087, 0.082))
      const tilt = settle(s, 60.34, 62.12)
      const eye = vec(
        0.398 - 0.336 * push,
        0.427 + 0.176 * press + 0.411 * push + micro,
        1.894 - 0.086 * press - 0.143 * push,
      )
      const view = follow.clone().lerp(high, 0.6 * tilt)
      aim(
        eye,
        view,
        57 - 0.9 * press,
        -0.084 + 0.093 * press + 0.047 * tilt,
        5.17,
        pack.clone().lerp(high, settle(s, 60.56, 61.845)),
      )
      lens.mask = 0.83
    } else if (n <= 13) {
      // Catch, suspension, the passive heel and both bodies separating
      // share one track. The camera reacts just after the physical hit.
      const widen = ease(s, 62.73, 64.89)
      const loose = ease(s, 64.7, 66.16)
      const drift = settle(s, 66.105, 69.18)
      const catchIn = settle(s, 61.91, 62.88)
      const recoil = Math.max(0, s - 65.968)
      const shake = s < 65.968 ? 0 : Math.sin(recoil * 34) * Math.exp(-recoil * 10)
      const eye = vec(
        -0.911 - 0.12 * catchIn - 2.348 * widen - 0.253 * loose - 1.38 * drift,
        2.089 + 0.076 * catchIn - 1.37 * widen - 0.143 * loose - 0.82 * drift,
        0.751 + 0.136 * catchIn + 1.399 * widen + 0.098 * loose + 1.129 * drift,
      )
      const center = anchor.clone().add(vec(0.048, -0.193 + 0.147 * catchIn, 0.043))
      center.lerp(vec(-0.139, 0.675, 0.635), widen)
      center.addScaledVector(vec(0.098, -0.04, 0.043), loose)
      center.addScaledVector(vec(0.65, -0.513, 1.957), drift)
      center.y += 0.055 * shake
      center.x += 0.082 * shake
      const plane = anchor.clone().lerp(cast.hero.local(0.021, 0.37, -0.17), settle(s, 63.06, 64.62))
      plane.lerp(hip, drift)
      aim(
        eye,
        center,
        34.7 + 8.7 * widen + 2.02 * drift,
        -0.057 + 0.106 * widen + 0.041 * shake + 0.078 * drift,
        7.65 - 5.86 * widen,
        plane,
      )
      planet = [A * 0.641, 0.98 - 0.281 * drift, 1.123, 0.381]
      lens.streak = shake * 9.45
      lens.flash = 0.048 * Math.abs(shake)
    } else if (n === 14) {
      // The reverse starts as the spool catches. Let the body recoil on
      // its own. Pull the camera only after arrest; dwell on the final size.
      const check = ease(s, 68.92, 70.63)
      const open = ease(s, 70.31, 74.937)
      const pull = Math.pow(52, open) - 1
      const eye = vec(
        -0.419 - pull - 0.062 * check,
        0.211 + 0.069 * pull - 0.066 * check,
        0.786 + 0.034 * pull - 0.126 * open,
      )
      const interest = vec(0.863, -0.221 + 0.058 * check, 3.95).lerp(vec(0.734, -0.225, 4.01), open)
      aim(eye, interest, 41.84 + 5.16 * open, 0.096 - 0.066 * check - 0.177 * open)
      cam.rotateY(-0.064 - 0.081 * open)
      cam.rotateX(0.031 + 0.029 * open)
      lens.exposure = 1.023
      star = 0.482
      planet = [0.798 + 0.296 * open, 0.704 + 0.145 * open, 1.326 + 0.012 * open, 0.09 - 0.173 * open]
    } else if (n < 17) {
      lens.black = 1
    } else if (n <= 19) {
      // The first rack resolves the partner's lamp. A second follows his
      // instruction to the line. Input adds a small, bounded shoulder turn.
      const wake = settle(s, 87.36, 89.38),
        line = settle(s, 89.491, 91.655)
      const aiming = clock.aim,
        draw = clock.pulling,
        close = ease(s, 96, 97.38)
      const beat = Math.sin(Math.PI * draw)
      const load = beat * beat
      const dip = 0.036 * load
      const lookUp = settle(s, 98.81, 99.54) * (1 - settle(s, 99.68, 100.27))
      const eye = hip.clone().add(vec(0.039 + 0.022 * beat, 0.795 + 0.009 * load, 0.018))
      const hand = eye
        .clone()
        .add(
          vec(
            -0.045 + 0.251 * aiming - 0.029 * close - 0.031 * beat,
            -0.451 - 0.018 * close + dip + 0.088 * lookUp + 0.008 * Math.sin(f * 2.7),
            -0.69,
          ),
        )
      const voice = lead.clone().add(vec(0.26 - 0.608 * (1 - wake), 0.389 + 0.355 * (1 - wake), 0.213))
      const eyeLine = voice.clone().lerp(hand, line)
      const focus = voice.clone().lerp(guide, settle(s, 89.94, 91.4))
      aim(
        eye,
        eyeLine,
        48.8 + 13.2 * line,
        0.54 * (1 - wake) +
          0.126 * (1 - line) -
          0.207 * aiming +
          0.048 * beat +
          0.011 * Math.sin(f * 2.08),
        4.98 - 1.87 * close,
        focus,
      )
      lens.black = 1 - ease(s, 87.04, 88.121)
      lens.blur = 11.74 * (1 - ease(s, 87.49, 89.176))
      lens.mask = 1
    } else {
      const u = ease(t, 50.15, 52.12),
        v = ease(t, 49, 50.29)
      const close = cast.pickup.site.clone().add(vec(-0.097 + 0.077 * v, 0.133 - 0.053 * v, 0.021))
      aim(
        vec(0.236 + 0.426 * u, 1.226 + 0.026 * u, 1.635 + 0.275 * u),
        close.clone().lerp(vec(-0.261, 1.421, 0.988), 0.574 * u),
        51 + 7.7 * u,
        -0.301 + u * 0.349,
        5.98,
        close.clone().lerp(vec(-0.346, 1.423, 0.955), u),
      )
      lens.mask = 0.75
      lens.black = t >= 53 ? 1 : 0
    }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld(true)
    if ((n === 3 && s < 17.36) || (n === 6 && s < 49) || n === 20 || (s > 87 && s < 91.43)) {
      const head = cast.partner.head
      const light = head.localToWorld(vec(0.002, 0.257, -0.161))
      const axis = vec(0, 0.177, -0.984).applyQuaternion(head.getWorldQuaternion(new T.Quaternion()))
      const hit = axis.dot(cam.position.clone().sub(light).normalize())
      light.project(cam)
      lens.lampX = (light.x + 1) * 0.5
      lens.lampY = (light.y + 1) * 0.5
      lens.lampPower =
        ease(hit, 0.83, 0.997) *
        (n === 3 ? 1.16 : n === 6 ? 0.234 : n === 20 ? 0.144 : 0.928 * (1 - ease(s, 89.45, 90.42)))
    }
    sky.set(cam, planet[0], planet[1], planet[2], planet[3], star)
    return shadow
  }
}
