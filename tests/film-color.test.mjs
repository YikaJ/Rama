import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, WebGLRenderTarget } from 'three'
import { createServer } from 'vite'
import { filmAmount } from '../src/lighting/filmColor.ts'

test('the film look is on by default and original colour can be requested without changing the save', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'location', original)
    else delete globalThis.location
  })
  globalThis.location = new URL('https://example.invalid/rama?view=walk')
  const amount = filmAmount()
  assert.equal(amount.value, 1)
  amount.value = 0
  assert.equal(filmAmount().value, 1)
  location.searchParams.set('grade', 'original')
  assert.equal(filmAmount().value, 0)
})

test('colour runs once at display time across film, recorder and station, never during metering or a black cut', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { film } = await vite.ssrLoadModule('/src/opening/film.ts')
  const { recorderOptics } = await vite.ssrLoadModule('/src/lighting/optics.ts')
  const { stationOutput } = await vite.ssrLoadModule('/src/scene/stationOutput.ts')
  const { filmColor } = await vite.ssrLoadModule('/src/lighting/filmColor.ts')
  const camera = new PerspectiveCamera(62, 16 / 9, 0.04, 2600)
  const scene = new Scene()
  const passes = []
  let target
  const renderer = {
    extensions: { has: () => true },
    setSize(width, height) {
      this.resolution = [width, height]
    },
    setRenderTarget(next) {
      target = next
    },
    render(object) {
      passes.push({ target, material: object.material })
    },
    clear() {
      passes.push({ target, clear: true })
    },
  }
  function check(expected) {
    const final = passes.filter((p) => p.target === null)
    assert.equal(final.length, 1)
    assert.equal(passes.filter((p) => p.material?.fragmentShader.includes(filmColor)).length, 1)
    assert.equal(final[0].material.uniforms.filmAmount.value, expected)
    passes.length = 0
  }
  const pipeline = film(renderer)
  pipeline.resize(1809, 1017, 0.625)
  assert.deepEqual(renderer.resolution, [1809, 1017])
  assert.deepEqual([pipeline.width, pipeline.height], [1131, 636])
  pipeline.resize(1280, 720)
  pipeline.lens.daylight = 1
  pipeline.draw(scene, camera, 0)
  check(1)
  pipeline.amount.value = 0
  pipeline.draw(scene, camera, 1)
  check(0)
  const recorder = await recorderOptics(renderer, {}, 'medium', false)
  pipeline.output(recorder.finish)
  recorder.u.roomGain.value = 1
  pipeline.draw(scene, camera, 2)
  check(1)
  recorder.u.filmAmount.value = 0
  pipeline.draw(scene, camera, 3)
  check(0)
  pipeline.lens.black = 1
  pipeline.draw(scene, camera, 4)
  assert.deepEqual(passes, [{ target: null, clear: true }])
  passes.length = 0
  const station = stationOutput()
  station(renderer, scene, camera, new WebGLRenderTarget(320, 180), true, false)
  check(1)
})
