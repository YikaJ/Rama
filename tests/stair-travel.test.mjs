import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { Group, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  floorAt,
  deck,
  gangway,
  companionway,
  paceAt,
} from '../src/models/ferry/layout.ts'

// Feed the movement result to the real clip mixer, joint solver and skinned
// shoe vertices. No camera-dependent assertions or screenshot estimates.
test('sideways stair travel alternates planted soles, keeps knees apart and survives turns', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { mannequin } = await vite.ssrLoadModule('/src/models/mannequin.ts')
  const bytes = await readFile(
    new URL('../public/characters/mannequin.glb', import.meta.url),
  )
  const gltf = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => gltf)
  const actor = mannequin(),
    parent = new Group()
  await actor.mount(parent)
  const shoes = [[], []],
    point = new Vector3()
  actor.root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return
    const bones = mesh.geometry.attributes.skinIndex
    for (let j = 0; j < bones.count; j++) {
      const name = mesh.skeleton.bones[bones.getX(j)].name
      if (/^(foot|ball)_/.test(name))
        shoes[name.endsWith('_l') ? 0 : 1].push({ mesh, j })
    }
  })
  const feet = ['l', 'r'].map((s) => actor.root.getObjectByName('foot_' + s))
  const knees = ['l', 'r'].map((s) => actor.root.getObjectByName('calf_' + s))
  const position = actor.root.position,
    travel = { dx: 0, dz: 0 }
  const side = new Vector3(),
    a = new Vector3(),
    b = new Vector3()
  function gap(pair) {
    return pair[1]
      .getWorldPosition(b)
      .sub(pair[0].getWorldPosition(a))
      .dot(side)
  }
  function height(sole) {
    let low = Infinity
    for (const { mesh, j } of sole) {
      mesh.getVertexPosition(j, point).applyMatrix4(mesh.matrixWorld)
      low = Math.min(low, point.y - floorAt(point.x, point.z, true))
    }
    return low
  }
  for (const hz of [30, 60, 120])
    for (const flight of [gangway, companionway])
      for (const fast of [false, true]) {
        const ext = flight === gangway,
          dt = 1 / hz
        const stride = (flight.bottom - flight.top) / flight.steps
        const width = ext ? 0.63 : 0.52
        const desc =
          (ext ? 'boarding' : 'cockpit') +
          ' ' +
          hz +
          ' Hz ' +
          (fast ? 'run' : 'walk')
        function place(frac, lane) {
          const u = flight.bottom - (flight.steps * 0.5 + frac) * stride
          position.set(ext ? u : lane, 0, ext ? deck.z + lane : u)
          position.y = floorAt(position.x, position.z)
          actor.root.rotation.y = ext ? Math.PI / 2 : 0
          actor.update(0, 0)
          travel.dx = travel.dz = 0
          for (let i = 0; i < hz * 0.5; i++) actor.update(dt, 0, travel)
          return paceAt(position.x, position.z, fast)
        }
        function move(up, across, speed) {
          travel.dx = (ext ? -up : across) * speed * dt
          travel.dz = (ext ? across : -up) * speed * dt
          position.x += travel.dx
          position.z += travel.dz
          position.y = floorAt(position.x, position.z)
          if (across || up) {
            const delta =
              Math.atan2(-travel.dx, -travel.dz) - actor.root.rotation.y
            actor.root.rotation.y +=
              Math.atan2(Math.sin(delta), Math.cos(delta)) *
              (1 - Math.exp(-15 * dt))
          }
          actor.update(dt, across || up ? speed : 0, travel)
          parent.updateMatrixWorld(true)
          side.set(1, 0, 0).applyQuaternion(actor.root.quaternion)
          const kneeGap = gap(knees),
            ankleGap = gap(feet)
          assert.ok(kneeGap > 0.12, desc + ' knees crossed ' + kneeGap)
          assert.ok(
            ankleGap > 0.065 && ankleGap < 0.32,
            desc + ' ankles crossed or splayed ' + ankleGap,
          )
          const contact = shoes.map(height)
          const support = Math.min(...contact)
          assert.ok(
            support >= -0.01 && support < 0.045,
            desc + ' unsupported step ' + support,
          )
          return contact
        }
        for (const dir of [-1, 1])
          for (const frac of [-0.48, 0, 0.48]) {
            const speed = place(frac, -width * dir)
            const last = [new Vector3(), new Vector3()],
              peak = [0, 0]
            let frames = 0,
              anchored = 0
            const elevation = position.y
            for (let i = 0; i < Math.floor((2 * width) / speed / dt); i++) {
              const clearance = move(0, dir, speed)
              assert.equal(position.y, elevation)
              if (i * dt < 0.28) continue
              let planted = false
              for (let k = 0; k < 2; k++) {
                const here = feet[k].getWorldPosition(point)
                if (clearance[k] < 0.014 && here.distanceTo(last[k]) < 0.002)
                  planted = true
                last[k].copy(here)
                peak[k] = Math.max(peak[k], clearance[k])
              }
              frames++
              if (planted) anchored++
            }
            assert.ok(
              peak.every((y) => y > 0.045),
              desc + ' both feet must lift',
            )
            assert.ok(
              anchored / frames > 0.83,
              desc + ' lateral slide ' + anchored + '/' + frames,
            )
            for (let i = 0; i < hz * 0.6; i++) move(0, 0, speed)
            assert.ok(
              shoes.every((set) => height(set) < 0.015),
              'both feet must settle when blocked',
            )
          }
        // Exercise the problematic switch from side travel into the previous
        // alternating step, two rapid reversals and opposing diagonal approaches.
        const speed = place(-0.75, 0)
        for (const [up, across, length] of [
          [1, 0, 1.7 * stride],
          [0, 1, 0.47],
          [0, -1, 0.95],
          [0, 0, 0.27],
          [0, 1, 0.4],
          [1, 0, 2 * stride],
          [0, -1, 0.37],
          [-1, 0, 1.3 * stride],
          [0.707, 0.707, 0.7],
          [-0.707, -0.707, 0.72],
        ])
          for (let i = 0; i < Math.round((length / speed) * hz); i++)
            move(up, across, speed)
      }
  // The pressure shaft moves the renderer's parent after each solver tick.
  // A stale parent transform here twists the legs on the very next frame.
  const {spiral,stairs,ramp}=await import('../src/story/floor.ts')
  for (const dir of [-1,1]){
    actor.root.rotation.y=dir<0?0:Math.PI
    actor.update(0,0)
    for(let i=0;i<550;i++){
      const z=(dir<0?4:-8)+dir*Math.min(12,i*.024)
      parent.position.set(0,0,0)
      parent.rotation.y=0
      position.set(0,-ramp(z)*stairs.rise,z)
      actor.update(1/60,i<500?1.44:0,{dx:0,dz:i<500?dir*.024:0,flight:stairs})
      const f=spiral(z)
      parent.position.set(f.x,0,f.z)
      parent.rotation.y=f.yaw
      parent.updateMatrixWorld(true)
      side.set(1,0,0).applyQuaternion(actor.root.quaternion).applyQuaternion(parent.quaternion)
      assert.ok(gap(knees)>.12 && gap(feet)>.06,'spiral crossover '+z)
      const low=Math.min(...feet.map(foot=>foot.getWorldPosition(point).y-position.y))
      assert.ok(low>-.18&&low<.31,'spiral unsupported ankle '+low+' at '+z)
    }
  }
  actor.dispose()
})
