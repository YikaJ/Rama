import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'

test('glass projection preserves all sampled sight lines across motion and door travel', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { galleryAperture } = await server.ssrLoadModule(
      '/src/scene/galleryAperture.ts',
    )
    const get = galleryAperture(),
      camera = new T.PerspectiveCamera(62, 1.78, 0.052, 32000),
      matrix = new T.Matrix4(),
      v = new T.Vector4()
    let visible = 0,
      hidden = 0
    for (const fov of [36, 62, 71])
      for (const aspect of [0.75, 1.78, 2.39]) {
        camera.fov = fov
        camera.aspect = aspect
        camera.updateProjectionMatrix()
        for (const x of [-17, 0, 8.44, 11.3, 15.5])
          for (const z of [-2.66, -0.38, 2.7])
            for (let k = 0; k < 36; k++)
              for (const pitch of [-0.5, 0, 0.61]) {
                const a = (k * Math.PI) / 18
                camera.position.set(x, 139.8, 4210 + z)
                camera.lookAt(
                  x + Math.cos(a),
                  139.8 + pitch,
                  4210 + z + Math.sin(a),
                )
                camera.updateMatrixWorld()
                matrix.multiplyMatrices(
                  camera.projectionMatrix,
                  camera.matrixWorldInverse,
                )
                for (const shutter of [0.655, 1.02, 1.965]) {
                  const crop = get(camera.position, matrix, shutter)
                  if (crop === null) hidden++
                  for (let i = -19.8; i < 20; i += 1.33)
                    for (let j = 0.79; j < 3.5; j += 0.66) {
                      if (shutter === 0.655 && (i - 10) * (x - 10) < 0) continue
                      v.set(i, 138 + j, 4206.825, 1).applyMatrix4(matrix)
                      if (
                        v.w <= 0 ||
                        Math.abs(v.x) > v.w ||
                        Math.abs(v.y) > v.w
                      )
                        continue
                      assert.ok(crop)
                      v.applyMatrix4(crop)
                      assert.ok(
                        Math.abs(v.x) <= v.w + 0.0001 &&
                          Math.abs(v.y) <= v.w + 0.0001,
                      )
                      visible++
                    }
                }
              }
      }
    assert.ok(hidden > 10000 && visible > 800000)
    assert.equal(get(new T.Vector3(0, 155, 4210), matrix, 0.655), undefined)
    const { belowApron } = await server.ssrLoadModule(
      '/src/models/rimDetail.ts',
    )
    const view = { eye: new T.Vector3(6, 140, 4210), apronSlope: 3.35 / 65 }
    const across = new T.Box3(
      new T.Vector3(-150, -536, -3850),
      new T.Vector3(150, -290, -3510),
    )
    assert.equal(belowApron(view, across), true)
    across.max.y = -245
    assert.equal(
      belowApron(view, across),
      false,
      'partially exposed arcs remain visible',
    )
    assert.equal(
      belowApron(view, across.translate(new T.Vector3(0, 0, 7200))),
      true,
    )
    assert.equal(belowApron({ ...view, apronSlope: 0 }, across), false)
  } finally {
    await server.close()
  }
})
