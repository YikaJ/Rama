import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Group, Matrix4, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import { SceneView, tierFor } from '../src/rendering/visibility.ts'
import { visibleInstances, uploadInstances } from '../src/rendering/instances.ts'

test('a view handles moving decks, parented cameras, portal crops and a logical viewport independently', () => {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.05, 2000)
  const rig = new Group()
  rig.position.set(5, 2, 140)
  rig.rotation.y = 0.37
  rig.add(camera)
  camera.position.set(2, 4, 8)
  const view = new SceneView()
  const frame = new Matrix4()
  view.update(camera, 982, frame)
  assert.ok(view.changed)
  assert.ok(view.eye.distanceTo(camera.getWorldPosition(new Vector3())) < 1e-6)
  assert.ok(!view.update(camera, 982, frame).changed)
  frame.copy(rig.matrixWorld)
  view.update(camera, 982, frame)
  assert.ok(view.changed && view.eye.distanceTo(camera.position) < 1e-6)
  const corner = new Vector3(8, 4, 0)
  assert.ok(view.frustum.containsPoint(corner))
  const crop = new Matrix4().makeScale(4, 4, 1)
  view.narrow(crop)
  assert.ok(!view.frustum.containsPoint(corner))
  assert.ok(view.update(camera, 982, frame).frustum.containsPoint(corner))
  assert.ok(!view.update(camera, 982, frame).changed)
  const focal = view.focal
  camera.zoom = 2
  camera.updateProjectionMatrix()
  assert.ok(view.update(camera, 982, frame).changed)
  assert.equal(view.focal, 2 * focal)
  assert.equal(view.update(camera, 491, frame).focal, focal)
  const child = new SceneView().relativeTo(view.clip, view.eye, new Matrix4().makeTranslation(2, 0, 8))
  assert.ok(child.eye.distanceTo(new Vector3(0, 4, 0)) < 1e-6)
  assert.ok(child.frustum.containsPoint(new Vector3(0, 4, -20)))
  assert.ok(!child.frustum.containsPoint(new Vector3(0, 4, 20)))
})

test('a detail threshold holds either side of the boundary until the margin is crossed', () => {
  const cuts = [0, 10, 20]
  assert.equal(tierFor(-1, 10, cuts), 1)
  assert.equal(tierFor(0, 11, cuts), 0)
  assert.equal(tierFor(1, 9, cuts), 1)
  assert.equal(tierFor(1, 8, cuts), 0)
  assert.equal(tierFor(0, 25, cuts), 2)
})

test('instance uploads are bounded to the live prefix, including a shorter frame and an empty frame', () => {
  const stream = visibleInstances(new Group(), new BoxGeometry(), new MeshBasicMaterial(), 3)
  const { mesh } = stream
  const row = new Float32Array(20)
  new Matrix4().makeTranslation(8, 0, 4).toArray(row)
  row.set([1, 0.5, 0.25], 16)
  stream.append(row, 0)
  stream.append(row, 0)
  stream.commit()
  assert.equal(mesh.count, 2)
  assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: 32 }])
  assert.deepEqual(mesh.instanceColor.updateRanges, [{ start: 0, count: 6 }])
  stream.append(row, 0)
  stream.commit()
  assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: 16 }])
  assert.deepEqual(mesh.instanceColor.updateRanges, [{ start: 0, count: 3 }])
  const version = mesh.instanceMatrix.version
  stream.commit()
  assert.ok(!mesh.visible && mesh.count === 0)
  assert.equal(mesh.instanceMatrix.version, version)
  assert.throws(() => uploadInstances(mesh, 4), RangeError)
  assert.equal(mesh.count, 0)
})
