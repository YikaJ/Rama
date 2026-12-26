import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Box3, Vector3 } from 'three'
import {
  advance,
  clearAt,
  deck,
  crewDoor,
  radius,
  inDoorway,
} from '../src/models/ferry/layout.ts'

const loader = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
})
const { passageDoors, doorSelector, doorField } = await loader.ssrLoadModule(
  '/src/models/ferry/passageDoors.ts',
)
await loader.close()
const open = { outer: true, inner: true, cockpit: true }
const sealed = { outer: false, inner: false, cockpit: false }
const east = -Math.PI * 0.5,
  west = Math.PI * 0.5,
  aft = Math.PI,
  bow = 0
const airlock = { x: 1.7, z: deck.z },
  landing = { x: 4.7, z: deck.z }
const controls = [
  ['outer', landing, west],
  ['outer', airlock, east],
  ['inner', airlock, west],
  ['inner', { x: 0, z: -6.86 }, bow],
  ['inner', { x: 0, z: -10.67 }, aft],
  ['cockpit', { x: 0, z: -11.12 }, bow],
  ['cockpit', { x: 0, z: -13.29 }, aft],
]

test('the visible side can reopen each manual passage independently without holding an input', () => {
  for (const [id, p, yaw] of controls)
    for (const hz of [30, 60, 120]) {
      const doors = passageDoors(),
        select = doorSelector(doors)
      const leaf = doors[id]
      for (const g of doors.all) g.step(120)
      assert.equal(doors.busy(), false)
      assert.equal(leaf.amount, 0)
      assert.ok(
        clearAt(p.x, p.z, radius, sealed),
        id + ' can stand on either side',
      )
      const aimed = select(p, yaw)
      assert.equal(aimed.door, leaf)
      assert.ok(aimed.reachable)
      for (const opening of [true, false]) {
        assert.ok(leaf.start(p))
        assert.ok(leaf.busy)
        assert.equal(leaf.open, false)
        const duration = leaf.duration
        let frames = 0
        while (leaf.busy && frames < 5 * hz) {
          assert.equal(leaf.start(p), false)
          leaf.step(1 / hz)
          frames++
          if (leaf.busy) assert.ok(!leaf.open)
        }
        assert.ok(Math.abs(frames / hz - duration) <= 1 / hz + 1e-8)
        assert.equal(leaf.amount, opening ? 1 : 0)
        assert.equal(leaf.open, opening)
        assert.equal(select(p, yaw).door, leaf)
        for (const other of doors.all)
          if (other !== leaf) assert.equal(other.amount, 0)
      }
    }
})

test('an occupied sill, lift, return panel or cockpit doorway blocks closure with no pending action', () => {
  for (const [id, point] of [
    ['outer', { x: 3.44, z: deck.z }],
    ['outer', { x: 2.56, z: deck.z }],
    ['inner', { x: 0.12, z: deck.z }],
    ['inner', { x: -0.51, z: deck.z }],
    ['inner', { x: 0.38, z: -7.84 }],
    ['inner', { x: 0, z: -9.79 }],
    ['cockpit', { x: 0, z: deck.pilotDoor }],
  ]) {
    const gate = passageDoors()[id]
    gate.reset(true)
    assert.ok(inDoorway(id, point.x, point.z, radius))
    assert.equal(gate.start(point), false)
    gate.step(30)
    assert.ok(gate.open && !gate.busy)
  }
})

test('closing the door behind the player preserves a safe space and blocks both directions', () => {
  for (const [id, a, b] of [
    ['outer', landing, airlock],
    ['inner', airlock, { x: -0.51, z: deck.z }],
    ['inner', { x: 0, z: -6.68 }, { x: 0, z: -10.89 }],
    ['cockpit', { x: 0, z: -11.35 }, { x: 0, z: -13.29 }],
  ]) {
    const blocked = { ...open, [id]: false }
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      const p = { ...from }
      if (!clearAt(p.x, p.z, radius, blocked)) continue
      advance(p, to.x - p.x, to.z - p.z, blocked)
      assert.ok(!inDoorway(id, p.x, p.z, radius))
      assert.ok(Math.hypot(to.x - p.x, to.z - p.z) > 0.1)
      advance(p, to.x - p.x, to.z - p.z, open)
      assert.ok(Math.hypot(to.x - p.x, to.z - p.z) < 0.001)
    }
  }
  assert.ok(!clearAt(0, -14.3, radius, open))
  assert.ok(!clearAt(0, -14.3, 0.085, open, 0.94))
  assert.ok(clearAt(0, -14.3, 0.085, open, 1.59))
  assert.ok(!clearAt(0, -15.43, 0.085, open, 1.59))
})

test('Q can reveal a distant hatch without enabling E. Focus tracks the installed sliding leaves', () => {
  const gates = passageDoors(),
    select = doorSelector(gates),
    field = doorField()
  const far = select({ x: 13, z: deck.z }, west)
  assert.equal(far.door, gates.outer)
  assert.equal(far.reachable, false)
  assert.equal(select(landing, east), undefined)
  assert.equal(select({ x: -0.37, z: deck.z }, west), undefined)
  const pos = { x: 0, z: -11.15 }
  gates.cockpit.start(pos)
  for (const dt of [0, 0.32, 0.3]) {
    gates.cockpit.step(dt)
    const target = select(pos, bow)
    field.update(target)
    assert.equal(field.state.active, 2)
    const t = gates.cockpit.amount,
      offset = crewDoor.travel * t * t * (3 - 2 * t)
    for (let i = 0; i < 2; i++) {
      const plane = new Box3(field.state.min[i], field.state.max[i])
      for (const z of [crewDoor.front, crewDoor.back]) {
        assert.ok(
          plane.containsPoint(
            new Vector3((i === 0 ? -1 : 1) * (0.275 + offset), 1.168, z),
          ),
        )
      }
    }
  }
  field.update()
  assert.equal(field.state.active, 0)
})
