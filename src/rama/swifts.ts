import * as T from 'three'
import { random, tau } from './plan'

// A flock follows the warm updraft from the basin into the open reservoir.
// Flight speed is in metres per second. The delayed response at the tips
// lets the birds alternate between powered flight and long banking glides.
export function swifts(parent: T.Group) {
  const path = new T.CatmullRomCurve3(
    [
      [-29, 27, -37],
      [4, 22, -51],
      [37, 19, -46],
      [63, 14, -23],
      [86, 11, 16],
      [82, 8, 66],
      [58, 13, 80],
      [24, 23, 62],
      [-21, 28, 39],
      [-34, 26, 6],
    ].map((p) => new T.Vector3(...p)),
    true,
  )
  const vertices: number[] = [],
    colors: number[] = []
  const tri = (a: number[], b: number[], c: number[], shade: number) => {
    vertices.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) colors.push(shade, shade * 0.97, shade * 0.91)
  }
  for (const s of [-1, 1]) {
    const edges = [
      [0, 0.014, 0.094, -0.084],
      [0.105, 0.036, 0.09, -0.075],
      [0.19, 0.051, 0.036, -0.11],
      [0.27, 0.044, -0.017, -0.124],
      [0.344, 0.019, -0.178, -0.181],
    ].map(([x, y, a, b]) => [
      [s * x, y, a],
      [s * x, y - 0.013, b],
    ])
    for (let i = 1; i < edges.length; i++) {
      const a = edges[i - 1],
        b = edges[i]
      tri(a[0], a[1], b[0], i === 4 ? 0.36 : 0.81)
      tri(a[1], b[1], b[0], i === 4 ? 0.34 : 0.689)
    }
    tri([0, 0, 0], [s * 0.057, 0, -0.215], [0, 0.011, -0.163], 0.32)
    const back = [0, 0.047, 0.037],
      belly = [0, -0.046, 0.021],
      neck = [0, 0.021, 0.171]
    const flank = [0.045 * s, 0.004, 0.052],
      tail = [0, 0.0, -0.178]
    tri(back, flank, neck, 0.61)
    tri(neck, flank, belly, 0.86)
    tri(back, flank, tail, 0.49)
    tri(belly, flank, tail, 0.793)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const sun = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true, emissive: 0x302e28 })
  const t = { value: 0 }
  sun.onBeforeCompile = (shader) => {
    shader.uniforms.flutter = t
    shader.vertexShader =
      'uniform float flutter;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     float phase=float(gl_InstanceID);
     float u=abs(position.x);
     float power=smoothstep(.13,.97,cos(1.69*flutter+phase*3.7));
     float angle=power*.78*sin((22.+mod(phase,3.5))*flutter+phase-2.8*u);
     transformed.y+=u*sin(angle);
     transformed.x*=cos(angle);
   `,
      )
  }
  const count = 12
  const flock = new T.InstancedMesh(g, sun, count)
  flock.frustumCulled = false
  parent.add(flock)
  const p = new T.Object3D(),
    next = new T.Vector3(),
    r = random(273)
  const length = path.getLength()
  const members = Array.from({ length: count }, (_, i) => ({
    lag: 1.33 * i + 1.24 * r(),
    lateral: (i % 2 === 0 ? -1 : 1) * (0.68 + 3.27 * r() + 0.336 * i),
    alt: r() * 3.56,
    scale: 0.81 + r() * 0.39,
  }))
  return (time: number) => {
    t.value = time
    members.forEach(({ lag, lateral, alt, scale }, i) => {
      const u = ((time * 11.5 + length - 40 - lag) % length) / length
      path.getPointAt(u, p.position)
      path.getPointAt((u + 0.003) % 1, next)
      p.lookAt(next)
      p.translateX(lateral + 0.33 * Math.sin(time * 0.83 + i))
      p.position.y += alt + 0.42 * Math.sin(0.71 * time + 2.31 * i)
      p.rotateZ(0.16 + 0.18 * Math.cos(u * 4 * tau + 0.31 * i))
      p.scale.setScalar(scale)
      p.updateMatrix()
      flock.setMatrixAt(i, p.matrix)
    })
    flock.instanceMatrix.needsUpdate = true
  }
}
