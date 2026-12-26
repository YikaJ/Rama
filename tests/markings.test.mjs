import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Box3, Group, Matrix4, Raycaster, Triangle, Vector3 } from 'three'

// Work in each marking's *own plane*, including canted stabilisers and
// mirrored doors. A bounding box alone would flag curved hulls behind it.
function intrusion(mark, mesh, volume) {
  const tr = mark.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const geo = mesh.geometry
  if (!geo.boundingBox.clone().applyMatrix4(tr).intersectsBox(volume))
    return false
  const p = geo.attributes.position,
    ix = geo.index,
    tri = new Triangle()
  const vertex = (out, i) =>
    out.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(tr)
  for (let i = 0; i < (ix?.count ?? p.count); i += 3) {
    vertex(tri.a, i)
    vertex(tri.b, i + 1)
    vertex(tri.c, i + 2)
    if (volume.intersectsTriangle(tri)) return true
  }
  return false
}

// Resolve a point in the paint layout on the triangles actually submitted
// by Three, using the UV mapping rather than a second surface approximation.
function skinPoint(mesh, plate, z, down) {
  const { height, side } = mesh.userData.livery
  const { position, uv, normal } = mesh.geometry.attributes
  const index = mesh.geometry.index
  const u = (z - plate.fore) / (plate.aft - plate.fore)
  const point = new Vector3(side > 0 ? 1 - u : u, 1 - down / height, 0)
  const face = new Triangle(),
    weights = new Vector3()
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    ;[face.a, face.b, face.c].forEach((v, k) =>
      v.set(uv.getX(tri[k]), uv.getY(tri[k]), 0),
    )
    if (
      !face.getBarycoord(point, weights) ||
      Math.min(weights.x, weights.y, weights.z) < -1e-6
    )
      continue
    const sample = (attr) =>
      tri.reduce(
        (v, id, k) =>
          v.addScaledVector(
            new Vector3().fromBufferAttribute(attr, id),
            weights.getComponent(k),
          ),
        new Vector3(),
      )
    return {
      pos: sample(position).applyMatrix4(mesh.matrixWorld),
      normal: sample(normal).transformDirection(mesh.matrixWorld),
    }
  }
  throw Error('UV is outside the shoulder skin')
}

function checkVolume(meshes, source, local, frame, text) {
  const bounds = local.clone().applyMatrix4(frame)
  for (const mesh of meshes) {
    if (
      mesh === source ||
      !mesh.geometry.boundingBox
        .clone()
        .applyMatrix4(mesh.matrixWorld)
        .intersectsBox(bounds)
    )
      continue
    assert.ok(
      !intrusion({ matrixWorld: frame }, mesh, local),
      text +
        ' obstructed by ' +
        (mesh.userData.inscription || mesh.parent.name),
    )
  }
}

test('GM-407 markings have clear faces, inset margins and unobstructed oblique views on both sides', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, ws: false, hmr: false },
    optimizeDeps: { noDiscovery: true },
  })
  const old = globalThis.document
  try {
    const ctx = new Proxy(
      { measureText: () => ({ width: 1 }) },
      { get: (o, k) => o[k] ?? (() => ctx) },
    )
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    const load = (name) => vite.ssrLoadModule('/src/models/' + name + '.ts')
    const { shuttle } = await load('shuttle')
    const { plate } = await load('ferry/livery')
    const { boardingStairs, passage } = await load('ferry/boardingDeck')
    const { freightHold } = await load('ferry/cargo')
    const scene = new Group()
    scene.add(shuttle(), boardingStairs(), passage(), freightHold())
    scene.updateMatrixWorld(true)
    const meshes = [],
      marks = []
    scene.traverseVisible((m) => {
      if (!m.isMesh) return
      m.geometry.computeBoundingBox()
      meshes.push(m)
      if (m.userData.inscription) marks.push(m)
    })
    const panels = meshes.filter((m) => m.userData.livery)
    assert.equal(panels.length, 2)
    assert.equal(
      marks.length +
        panels.reduce(
          (total, m) => total + m.userData.livery.legends.length,
          0,
        ),
      60,
    )
    for (const mark of marks) {
      const volume = mark.geometry.boundingBox.clone()
      volume.min.z = -0.001
      volume.max.z = 0.28
      checkVolume(
        meshes,
        mark,
        volume,
        mark.matrixWorld,
        mark.userData.inscription,
      )
    }
    const ray = new Raycaster()
    for (const panel of panels) {
      const { legends, height, side } = panel.userData.livery
      const point = (z, down) => skinPoint(panel, plate, z, down)
      const upper = point(-3, 0.1),
        lower = point(-3, height - 0.1)
      // A flat plate or a separate floating stencil cannot pass this check.
      assert.ok(upper.normal.angleTo(lower.normal) > 0.67)
      assert.ok(side * (lower.pos.x - upper.pos.x) > 0.67)
      assert.ok(upper.normal.x * side > 0 && lower.normal.x * side > 0)
      assert.equal(panel.material.transparent, false)
      for (const { text, z, down, width: w, height: h } of legends) {
        assert.ok(
          z - w / 2 >= plate.fore + plate.trim &&
            z + w / 2 <= plate.aft - plate.trim,
          text + ' off panel',
        )
        assert.ok(
          down - h / 2 >= plate.trim && down + h / 2 <= height - plate.trim,
        )
        assert.ok(Math.abs(z - plate.divider) > w / 2 + plate.trim)
        assert.ok(
          plate.seams.every((y) => Math.abs(y - down) > h / 2 + plate.trim),
        )
        for (const other of legends)
          if (text !== other.text)
            assert.ok(
              Math.abs(other.z - z) > (other.width + w) / 2 + 0.05 ||
                Math.abs(other.down - down) > (other.height + h) / 2 + 0.05,
              text + ' overlaps ' + other.text,
            )
        // Fit successive strips to each local tangent. Only the painted
        // triangle itself is allowed within the reserved clearance.
        const strips = Math.ceil(h / 0.16)
        for (let j = 0; j < strips; j++) {
          const { pos, normal } = point(
            z,
            down - h / 2 + ((j + 0.5) * h) / strips,
          )
          const right = new Vector3(0, 1, 0).cross(normal).normalize()
          const up = normal.clone().cross(right)
          const frame = new Matrix4()
            .makeBasis(right, up, normal)
            .setPosition(pos)
          const ww = w * 0.5 + 0.025,
            hh = h / (2 * strips) + 0.025
          checkVolume(
            meshes,
            panel,
            new Box3(
              new Vector3(-ww, -hh, -0.005),
              new Vector3(ww, hh, plate.clearance),
            ),
            frame,
            text,
          )
        }
        for (const u of [-0.49, 0, 0.49])
          for (const v of [-0.49, 0.49]) {
            const { pos, normal } = point(z + w * u, down + h * v)
            for (const skew of [-1.25, 0, 1.25]) {
              const eye = pos
                .clone()
                .addScaledVector(normal, 1.02)
                .add(new Vector3(0, -0.24, skew))
              ray.set(eye, pos.clone().sub(eye).normalize())
              ray.far = eye.distanceTo(pos) + 0.001
              const [hit] = ray.intersectObjects(meshes, false)
              assert.ok(
                hit?.object === panel && hit.point.distanceTo(pos) < 0.001,
                text + ' occluded at ' + [u, v, skew],
              )
            }
          }
      }
    }
  } finally {
    if (old === undefined) delete globalThis.document
    else globalThis.document = old
    await vite.close()
  }
})
