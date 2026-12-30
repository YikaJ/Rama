import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { captureScene, warmupPass, preparePrograms } from '../src/rendering/passes.ts'
import { distantPass } from '../src/rendering/distant.ts'
import { planarCapture } from '../src/rendering/planar.ts'

function setup() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(66, 1.7, 0.01, 1000)
  camera.position.set(2, 3, 10)
  camera.lookAt(2, 0, 0)
  const outer = new T.WebGLCubeRenderTarget(128)
  const read = { target: outer, face: 4, mip: 1 }
  const renderer = {
    capabilities: { maxTextureSize: 4096 },
    extensions: { has: () => true },
    autoClear: true,
    xr: { enabled: true },
    state: { buffers: { depth: { setMask() {} } } },
    shadowMap: { autoUpdate: true, needsUpdate: true },
    getRenderTarget: () => read.target,
    getActiveCubeFace: () => read.face,
    getActiveMipmapLevel: () => read.mip,
    setRenderTarget(target, face = 0, mip = 0) {
      Object.assign(read, { target, face, mip })
    },
    render() {},
  }
  function restored() {
    assert.equal(read.target, outer)
    assert.equal(read.face, 4)
    assert.equal(read.mip, 1)
    assert.equal(scene.overrideMaterial, null)
    assert.ok(renderer.xr.enabled && renderer.shadowMap.autoUpdate && renderer.shadowMap.needsUpdate)
  }
  return { renderer, scene, camera, read, restored }
}

test('offscreen work restores target, face, mip, overrides and shadow requests even when rendering fails', async () => {
  const { scene, renderer, read, camera, restored } = setup()
  const target = new T.WebGLRenderTarget(128, 96)
  const depth = new T.MeshDepthMaterial()
  renderer.render = () => {
    assert.equal(read.target, target)
    assert.equal(scene.overrideMaterial, depth)
    assert.equal(renderer.shadowMap.autoUpdate, false)
    assert.equal(renderer.shadowMap.needsUpdate, false)
    throw new Error('failed capture')
  }
  assert.throws(() => captureScene(renderer, target, scene, camera, depth), /failed capture/)
  restored()
  const pass = warmupPass(renderer, 56, 32, { samples: 2 })
  let disposed = 0
  assert.throws(
    () =>
      pass.draw((buffer) => {
        assert.equal(buffer, read.target)
        assert.equal(buffer.texture.type, T.HalfFloatType)
        assert.equal(buffer.samples, 2)
        buffer.addEventListener('dispose', () => disposed++)
        throw new Error('failed warmup')
      }),
    /failed warmup/,
  )
  restored()
  pass.dispose()
  assert.equal(disposed, 1)
  renderer.compileAsync = async () => {
    assert.equal(read.target, target)
    throw new Error('failed compile')
  }
  const pending = preparePrograms(renderer, scene, camera, target)
  restored()
  await assert.rejects(pending, /failed compile/)
})

test('a generic distant pass redraws on frame, travel, projection and content changes, and retries failed captures', () => {
  const { renderer, scene, camera, restored } = setup()
  const frame = new T.Matrix4()
  const sky = distantPass(renderer, { near: 12, far: 4000, pixels: 1920 * 1080, maxTravel: 0.75 })
  let draws = 0
  const next = () => sky.render(scene, camera, 1440, () => draws++, frame)
  const foreground = new T.Scene()
  foreground.add(sky.backdrop)
  assert.equal(next(), true)
  sky.backdrop.onBeforeRender(renderer, foreground, camera)
  assert.equal(sky.backdrop.material.uniforms.directView.value, true)
  sky.backdrop.onBeforeRender(renderer, foreground, camera.clone())
  assert.equal(sky.backdrop.material.uniforms.directView.value, false)
  assert.equal(next(), false)
  camera.position.x += 0.04
  assert.equal(next(), false)
  camera.position.z += 1
  assert.equal(next(), true)
  frame.makeRotationY(0.05)
  assert.equal(next(), true)
  camera.zoom = 1.15
  camera.updateProjectionMatrix()
  assert.equal(next(), true)
  sky.invalidate()
  renderer.render = () => {
    throw new Error('sky interrupted')
  }
  assert.throws(next, /sky interrupted/)
  restored()
  renderer.render = () => {}
  assert.equal(next(), true)
  assert.equal(next(), false)
  assert.equal(draws, 6)
  sky.dispose()
  assert.equal(foreground.children.length, 0)
})

test('the same planar capture honours moving parents, cargo layers, resize, reverse playback and failure recovery', () => {
  const { scene, renderer, camera, restored } = setup()
  const carrier = new T.Group(),
    floor = new Reflector(new T.PlaneGeometry(40, 40), { multisample: 0 })
  floor.rotation.x = -Math.PI / 2
  scene.add(carrier)
  carrier.add(floor)
  const update = planarCapture(floor)
  const draw = (t) => update(renderer, scene, camera, t)
  assert.equal(draw(5), true)
  assert.equal(draw(5.001), false)
  carrier.visible = false
  assert.equal(draw(5.1), false)
  carrier.visible = true
  floor.camera.layers.set(2)
  assert.equal(draw(5.002), true)
  floor.getRenderTarget().setSize(320, 180)
  assert.equal(draw(5.003), true)
  assert.equal(draw(5.001), true)
  carrier.position.y += 0.12
  assert.equal(draw(5.01), true)
  renderer.render = () => {
    throw new Error('mirror interrupted')
  }
  assert.throws(() => draw(6), /mirror interrupted/)
  assert.ok(floor.visible)
  restored()
  renderer.render = () => {}
  assert.equal(draw(6), true)
  restored()
  floor.dispose()
})

test('a fixed replay cannot pass its frame number to the renderer as a survey camera', async (t) => {
  const { runBenchmark } = await import('../src/rendering/benchmark.ts')
  const previous = globalThis.document
  t.after(() => {
    if (previous) globalThis.document = previous
    else delete globalThis.document
  })
  let tick, output
  globalThis.document = {
    hidden: false,
    createElement: () => ({ style: {} }),
    body: {
      append(node) {
        output = node.textContent
      },
    },
  }
  const routeFrames = [],
    shots = []
  const renderer = {
    setAnimationLoop(cb) {
      tick = cb
    },
    info: { render: { calls: 3, triangles: 18 }, memory: { textures: 0, geometries: 2 } },
  }
  const engine = {
    renderer,
    resetTiming() {},
    budget: { changes: 0 },
    description: 'native',
    frame(_ms, _name, submit) {
      submit()
    },
  }
  runBenchmark(engine, new URLSearchParams('n=60'), {
    name: 'Route',
    quality: 'high',
    input: (i) => routeFrames.push(i),
    draw(dt, view) {
      assert.equal(dt, 1 / 60)
      assert.equal(view, undefined)
      shots.push(dt)
    },
    finish: () => ({}),
  })
  let time = performance.now()
  for (let i = 0; i < 86; i++) tick((time += 1000 / 60))
  assert.equal(tick, null)
  const result = JSON.parse(output.slice('Route benchmark '.length))
  assert.equal(result.fps, 60)
  assert.equal(result.meanTriangles, 18)
  assert.equal(shots.length, 25 + 60)
  assert.deepEqual(
    routeFrames,
    Array.from({ length: 60 }, (_, i) => i),
  )
})

test('scene preparation deduplicates maps and respects shader-only textures without uploading render targets', async (t) => {
  const { shaderTextures } = await import('../src/rendering/passes.ts')
  const { scene, renderer, camera, restored } = setup()
  const tex = new T.DataTexture(new Uint8Array(4), 1, 1)
  const extra = tex.clone()
  const attachment = new T.WebGLRenderTarget(1, 1)
  const mat = new T.MeshStandardMaterial({ map: tex, roughnessMap: tex })
  shaderTextures(mat, extra, attachment.texture)
  scene.add(new T.Mesh(new T.PlaneGeometry(), mat), new T.Mesh(new T.BoxGeometry(), mat))
  const loaded = []
  renderer.compileAsync = async () => scene
  renderer.initTexture = (map) => loaded.push(map)
  await preparePrograms(renderer, scene, camera, attachment)
  restored()
  assert.deepEqual(loaded, [tex, extra])
  attachment.dispose()
})

test('coalesced preparation publishes only ready resources and allows retry after a failed start', async () => {
  const { prepareOnce } = await import('../src/scene/residency.ts')
  let attempts = 0
  const ready = prepareOnce(async () => {
    attempts++
    if (attempts === 1) throw Error('transient')
    return { id: attempts }
  })
  const premature = ready()
  assert.equal(premature, ready())
  await assert.rejects(premature, /transient/)
  const first = ready(),
    second = ready()
  assert.equal(first, second)
  assert.equal(await first, await ready())
  assert.equal(attempts, 2)
})

test('the packed mask uses one scratch row, not a full RGBA atlas, and pads a partial last row', async (t) => {
  const { alphaAtlas } = await import('../src/rendering/atlas.ts')
  const previous = globalThis.document
  t.after(() => {
    if (previous) globalThis.document = previous
    else delete globalThis.document
  })
  const pixels = new Uint8ClampedArray(2 * 3 * 4)
  let offset = 0
  const ctx = {
    clearRect() {
      pixels.fill(0)
    },
    save() {},
    restore() {
      offset = 0
    },
    translate(x) {
      offset = x
    },
    getImageData(x, y, w, h) {
      assert.deepEqual([x, y, w, h], [0, 0, 6, 1])
      return { data: pixels }
    },
  }
  const scratch = { getContext: () => ctx }
  globalThis.document = { hidden: true, createElement: () => scratch }
  const map = await alphaAtlas(2, 1, 3, 5, (_, i) => {
    pixels[offset * 4 + 3] = i + 1
  })
  assert.equal(map.format, T.RedFormat)
  assert.equal(map.image.width, 6)
  assert.equal(map.image.height, 2)
  assert.deepEqual([...map.image.data], [1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 0, 0])
  assert.equal(scratch.width, 1)
  map.dispose()
})

test('a small in-frame reflector reuses coverage on a turn while a screen-filling mirror catches exposed edges', () => {
  const { scene, renderer, camera, restored } = setup()
  for (const size of [2, 200]) {
    const floor = new Reflector(new T.PlaneGeometry(size, size), { multisample: 0 })
    scene.add(floor)
    const capture = planarCapture(floor)
    camera.rotation.set(0, 0, 0)
    camera.position.set(0, 0, 8)
    assert.equal(capture(renderer, scene, camera, 1), true)
    camera.rotation.y = 0.12
    assert.equal(capture(renderer, scene, camera, 1.01), size === 200)
    restored()
    floor.removeFromParent()
    floor.dispose()
  }
})
