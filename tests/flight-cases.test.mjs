import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import * as T from 'three'
import {
  CaseCycle,
  casePose,
  caseTiming,
  lidRadians,
} from '../src/models/ferry/caseMotion.ts'
import { clearAt, deck } from '../src/models/ferry/layout.ts'

test('a pressure cycle cannot unlatch under pressure, vent backwards or restart while moving', () => {
  const cycle = new CaseCycle()
  assert.equal(cycle.pose.phase, 'sealed')
  assert.equal(cycle.pose.pressure, 1)
  for (const mode of ['open', 'close', 'open', 'close']) {
    assert.ok(cycle.start())
    assert.equal(cycle.action, mode)
    let prev = cycle.pose
    while (cycle.busy) {
      assert.equal(cycle.start(), false)
      cycle.step(1 / 120)
      const pose = cycle.pose
      assert.ok(pose.pressure >= 0 && pose.pressure <= 1)
      if (pose.pressure > 0) {
        assert.equal(pose.latch, 0)
        assert.equal(pose.lift, 0)
      }
      if (pose.lift > 0) assert.equal(pose.latch, 1)
      if (mode === 'open') {
        assert.ok(pose.pressure <= prev.pressure)
        assert.ok(pose.lift >= prev.lift)
      } else {
        assert.ok(pose.pressure >= prev.pressure)
        assert.ok(pose.lift <= prev.lift)
        assert.equal(pose.ventTime, -1)
        assert.equal(pose.valve, 0)
      }
      prev = pose
    }
    assert.equal(cycle.opened, mode === 'open')
  }
  assert.equal(casePose('open', caseTiming.vent).valve, 1)
  assert.equal(casePose('open', caseTiming.equal).pressure, 0)
  cycle.start()
  cycle.step(30)
  assert.ok(cycle.opened)
  cycle.reset()
  assert.equal(cycle.pose.phase, 'sealed')
})

test('the pressure, lock and lift curves are continuous and independent of frame rate', () => {
  for (const fps of [24, 30, 60, 120]) {
    const cycle = new CaseCycle()
    cycle.start()
    for (let i = 0; i < fps * 4; i++) {
      const prev = cycle.pose
      cycle.step(1 / fps)
      const { lift, latch, pressure } = cycle.pose
      assert.ok(Math.abs(prev.lift - lift) < 1.25 / fps)
      assert.ok(Math.abs(prev.latch - latch) < 4.59 / fps)
      assert.ok(Math.abs(prev.pressure - pressure) < 3.3 / fps)
      assert.ok(Math.abs(lift - casePose('open', (i + 1) / fps).lift) < 1e-12)
    }
    assert.ok(cycle.opened)
  }
})

test('three independent cargo cases have seated crops, connected gas stays, and depth-tested focus', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  const previousDocument = globalThis.document
  const ctx = new Proxy(
    { measureText: () => ({ width: 1 }) },
    { get: (o, k) => o[k] ?? (() => ctx) },
  )
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  try {
    const { freightHold } = await vite.ssrLoadModule(
      '/src/models/ferry/cargo.ts',
    )
    const { caseInReach } = await vite.ssrLoadModule('/src/caseInteraction.ts')
    const { releaseOwned } = await vite.ssrLoadModule('/src/scene/resources.ts')
    const hold = freightHold()
    const items = hold.cases
    assert.deepEqual(
      items.map((x) => x.pack.id),
      ['B1', 'A2', 'B3'],
    )
    assert.equal(caseInReach(items, { x: 0, z: deck.z }, 0), undefined)
    assert.equal(caseInReach(items, { x: 0, z: 8.02 }, Math.PI), undefined)
    let disposed = 0
    const shared = new Set()
    for (const item of items) {
      const { root, pack, tray, lid, cycle, mist } = item
      const { x, z, w, d, h, id } = pack
      const yaw = (-Math.sign(x) * Math.PI) / 2
      assert.equal(caseInReach(items, { x: 0, z }, yaw), item)
      assert.equal(caseInReach(items, { x: 0, z }, Math.PI), item)
      assert.equal(caseInReach(items, { x: 0, z }, -yaw), undefined)
      assert.equal(caseInReach(items, { x, z }, yaw), undefined)
      assert.equal(
        caseInReach(items, { x: -Math.sign(x) * 0.95, z }, yaw),
        undefined,
      )
      assert.ok(!tray.visible && !mist.visible)
      const rim = root.getObjectByName('case contour')
      assert.ok(!rim.visible)
      item.highlight(1, true)
      assert.ok(
        rim.visible && rim.material.depthTest && !rim.material.depthWrite,
      )
      item.highlight(0, false)
      const point = new T.Vector3(),
        matrix = new T.Matrix4()
      const foam = tray.getObjectByName('moulded produce liner')
      assert.ok(foam?.isMesh)
      assert.equal(foam.receiveShadow, true)
      const seats = foam.geometry.attributes.position
      const produce = tray.children.filter((m) => m.isInstancedMesh)
      assert.ok(produce.every((batch) => batch.material === foam.material))
      assert.equal(
        seats.count,
        169 * produce.reduce((sum, m) => sum + m.count, 0),
      )
      let minShade = Infinity,
        maxShade = 0
      for (let j = 0; j < seats.count; j++) {
        const shade = foam.geometry.attributes.color.getY(j)
        minShade = Math.min(minShade, shade)
        maxShade = Math.max(maxShade, shade)
        assert.ok(seats.getY(j) < lid.position.y - 0.09)
      }
      assert.ok(maxShade > 4 * minShade)
      const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
      foam.material.onBeforeCompile(shader)
      const lamp = shader.uniforms.caseLamp.value
      assert.equal(lamp.w, 0)
      const floorY = lamp.y
      assert.equal(produce.length, 5)
      assert.ok(produce.reduce((sum, o) => sum + o.count, 0) >= 40)
      for (const mesh of produce) {
        shared.add(mesh.geometry)
        mesh.addEventListener('dispose', () => disposed++)
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix)
          let lo = Infinity,
            hi = -Infinity
          const positions = mesh.geometry.attributes.position
          for (let v = 0; v < positions.count; v++) {
            point.fromBufferAttribute(positions, v).applyMatrix4(matrix)
            lo = Math.min(lo, point.y)
            hi = Math.max(hi, point.y)
          }
          assert.ok(hi <= lid.position.y - 0.0359)
          const base =
            lid.position.y -
            0.253 +
            (mesh.name === 'tomato' ? 0.048 : mesh.name === 'gourd' ? 0.018 : 0)
          assert.ok(Math.abs(lo - base) < 1e-6)
        }
      }
      assert.ok(cycle.start())
      const gates = { outer: true, inner: true, cockpit: true }
      assert.ok(clearAt(x, z, 0.08, gates, deck.main + h + 0.25))
      assert.ok(
        !clearAt(
          x,
          z,
          0.08,
          { ...gates, raised: new Set([id]) },
          deck.main + h + 0.25,
        ),
      )
      for (let k = 0; k < 101; k++) {
        cycle.step(0.04)
        item.apply()
        root.updateMatrixWorld(true)
        assert.equal(tray.visible, cycle.pose.lift > 0.00001)
        if (cycle.time > 0.6 && cycle.time < 1.75) assert.ok(mist.visible)
        const limits = new T.Box3().setFromObject(lid, true)
        assert.ok(limits.max.y < 1.1)
        assert.ok(
          limits.min.x >= x - w / 2 - 0.003 &&
            limits.max.x <= x + w / 2 + 0.003,
        )
        assert.ok(
          limits.min.z >= z - d / 2 - 0.003 &&
            limits.max.z <= z + d / 2 + 0.003,
        )
        for (const s of [-1, 1]) {
          const stay = root.getObjectByName(id + ' gas stay ' + s)
          const rod = stay.getObjectByName('piston')
          assert.ok(rod.position.y > 0 && rod.position.y < 0.43)
          const top = rod.localToWorld(new T.Vector3(0, 0.405, 0))
          const pin = lid.localToWorld(
            new T.Vector3(s * (d / 2 - 0.188), -0.037, (w - 0.217) * 0.286),
          )
          assert.ok(pin.distanceTo(top) < 1e-6)
        }
      }
      assert.ok(!mist.visible)
      assert.equal(lid.rotation.x, -lidRadians)
      assert.equal(lamp.w, Math.sin(lidRadians))
      assert.ok(lamp.y > floorY + 0.21)
      assert.equal(items.filter((i) => i.cycle.opened).length, 1)
      item.reset()
    }
    assert.equal(shared.size, 5)
    releaseOwned(hold)
    assert.equal(disposed, 15)
  } finally {
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
    await vite.close()
  }
})

test('manual sound cues follow the pressure timeline and silent runs never create a device', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const original = globalThis.AudioContext
  t.after(() => {
    if (original) globalThis.AudioContext = original
    else delete globalThis.AudioContext
  })
  const notes = []
  let devices = 0,
    closed = 0,
    stopped = 0
  const param = {
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  }
  const node = {
    connect(next) {
      return next
    },
    disconnect() {},
  }
  globalThis.AudioContext = class {
    sampleRate = 48000
    state = 'running'
    currentTime = 0
    constructor() {
      devices++
    }
    createBuffer() {
      return { getChannelData: () => new Float32Array(20) }
    }
    createBufferSource() {
      return {
        ...node,
        start: (at, offset, length) => notes.push({ at, length }),
        stop: () => stopped++,
      }
    }
    createBiquadFilter() {
      return { ...node, Q: {}, frequency: param }
    }
    createGain() {
      return { ...node, gain: param }
    }
    close() {
      closed++
    }
  }
  const { caseAudio } = await vite.ssrLoadModule('/src/caseAudio.ts')
  const sound = caseAudio(),
    cycle = new CaseCycle()
  const move = (dt) => {
    const start = cycle.time
    cycle.step(dt)
    sound.step(cycle, start)
  }
  cycle.start()
  move(5)
  assert.equal(devices, 0)
  cycle.reset()
  cycle.start()
  sound.enable(cycle)
  move(0.31)
  assert.equal(notes.length, 0)
  move(0.12)
  assert.equal(notes.length, 1)
  move(0.2)
  assert.equal(notes.length, 3)
  assert.ok(notes.at(-1).length > 0.8)
  move(0.66)
  assert.equal(notes.length, 3)
  move(4)
  assert.equal(notes.length, 7)
  cycle.start()
  sound.enable(cycle)
  move(4)
  assert.equal(devices, 1)
  assert.ok(
    notes.slice(7).length > 0 && notes.slice(7).every((n) => n.length < 0.25),
  )
  sound.dispose()
  assert.equal(closed, 1)
  assert.equal(stopped, notes.length)
})
