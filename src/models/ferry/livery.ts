import * as T from 'three'
import { Parts, type V } from '../parts'
import { skins, random } from '../structure'
import { paint as c } from './finish'
import { Shell, tube } from './form'

// These are boundaries of the actual exterior skin. Distances down the side
// follow its developed arc, so the top row does not stretch around the chine.
export const plate = {
  fore: -7.24,
  aft: -0.21,
  top: 0.65,
  bottom: 1.343,
  skin: 0.046,
  divider: -2.69,
  trim: 0.085,
  clearance: 0.32,
  seams: [0.319, 1.615],
}
const legends = [
  { text: 'GM–407', z: -4.906, down: 1.012, width: 3.935, height: 0.759 },
  {
    text: 'ORBITAL  CARGO',
    z: -1.509,
    down: 0.886,
    width: 1.708,
    height: 0.239,
  },
  {
    text: '星际航线  /  货物运输',
    z: -1.509,
    down: 1.204,
    width: 1.695,
    height: 0.188,
  },
]

export function paintSkin(side: number, height: number, code = 'GM–407') {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 544
  const ctx = canvas.getContext('2d')!
  const length = plate.aft - plate.fore
  const xAt = (z: number) => (side === 1 ? plate.aft - z : z - plate.fore)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(canvas.width / length, canvas.height / height)
  // The joints of this hull section are authored in developed metres.
  // Its seam map replaces the repeating plate texture under the lettering.
  const rng = random(4037)
  for (let i = 0; i < 560; i++) {
    const x = rng() * length,
      y = rng() * height
    ctx.fillStyle = 'rgba(63,52,38,' + (0.012 + rng() * 0.039) + ')'
    ctx.fillRect(x, y, rng() ** 3 * 0.018 + 0.0007, rng() ** 3 * 0.294 + 0.015)
  }
  for (const y of plate.seams) {
    ctx.fillStyle = '#c8c8c3'
    ctx.fillRect(0, y - 0.006, length, 0.014)
    ctx.fillStyle = '#575954'
    ctx.fillRect(0, y - 0.003, length, 0.006)
    ctx.fillStyle = '#f1eee6'
    ctx.fillRect(0, y + 0.004, length, 0.003)
    for (let z = plate.fore + 0.16; z < plate.aft - 0.08; z += 0.417) {
      const x = xAt(z)
      const v = y + (y < 0.8 ? 0.052 : -0.052)
      ctx.fillStyle = '#c0bfb9'
      ctx.beginPath()
      ctx.arc(x, v, 0.012, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#555853'
      ctx.beginPath()
      ctx.arc(x, v, 0.006, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(73,58,49,.075)'
      ctx.fillRect(x - 0.006, v + 0.009, 0.012, 0.04 + 0.04 * rng())
    }
    for (const z of [-6.96, -4.76, -2.69, -0.49]) {
      const x = xAt(z)
      ctx.fillStyle = '#868883'
      ctx.fillRect(x - 0.003, y < 0.8 ? 0 : y, 0.006, y < 0.8 ? y : height - y)
    }
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const label of legends) {
    const size = 192
    ctx.save()
    ctx.translate(xAt(label.z), label.down)
    ctx.fillStyle = label.text === 'GM–407' ? '#19232e' : '#233442'
    ctx.font =
      (label.text === 'GM–407' ? '800 ' : '700 ') +
      size +
      'px "Helvetica Neue", Arial, "PingFang SC", sans-serif'
    const text = label.text === 'GM–407' ? code : label.text
    const metrics = ctx.measureText(text)
    const ascent = metrics.actualBoundingBoxAscent ?? size * 0.45
    const descent = metrics.actualBoundingBoxDescent ?? size * 0.35
    ctx.scale(
      label.width / Math.max(metrics.width, 1),
      label.height / Math.max(1, ascent + descent),
    )
    ctx.fillText(text, 0, (ascent - descent) / 2)
    ctx.restore()
  }
  // Printed registration bars break at the edge of the typography. They
  // follow the very same texture coordinates as the lettering.
  const x = xAt(plate.divider)
  ctx.fillStyle = '#a9341f'
  ctx.fillRect(x - 0.021, 0.677, 0.042, 0.67)
  ctx.fillStyle = '#364553'
  for (const offset of [-0.405, 0.4])
    ctx.fillRect(x - 0.042, 1.014 + offset, 0.084, 0.012)
  const rand = random(407)
  ctx.fillStyle = 'rgba(240,235,219,.54)'
  for (let j = 0; j < 1200; j++)
    ctx.fillRect(
      rand() * length,
      rand() * height,
      0.003 + rand() ** 3 * 0.023,
      0.001 + rand() * 0.004,
    )
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 8
  map.colorSpace = T.SRGBColorSpace
  const material = new T.MeshStandardMaterial({
    color: 0xd0cfc1,
    metalness: 0.32,
    roughness: 0.52,
  })
  material.map = map
  material.userData.ownedMap = true
  // Subtle enamel grain and chipping, with no repeated mechanical seams.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       vec2 cell=floor(vMapUv*vec2(3132.,816.));
       float grain=fract(52.982*fract(dot(cell,vec2(.06711056,.00583715))));
       float fade=1.-smoothstep(.65,2.4,max(fwidth(vMapUv.x)*3132.,fwidth(vMapUv.y)*816.));
       diffuseColor.rgb*=.987+(grain-.5)*.093*fade;
      `,
    )
  }
  skins.add(material)
  return material
}

export function hullIdentity(hull: Shell, labels: T.Group, side: number) {
  const { fore, aft, top, bottom, skin } = plate
  const rows = 32,
    cols = 8
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  let height = 0
  const prefix = [0]
  const at = (index: number, z: number): V =>
    hull.point(z, side * T.MathUtils.lerp(top, bottom, index / rows), skin)
  const mid = (fore + aft) * 0.5
  for (let i = 1; i <= rows; i++) {
    const a = at(i - 1, mid),
      b = at(i, mid)
    height += Math.hypot(a[0] - b[0], a[1] - b[1])
    prefix.push(height)
  }
  for (let j = 0; j <= cols; j++) {
    const u = j / cols
    for (let i = 0; i <= rows; i++) {
      xyz.push(...at(i, T.MathUtils.lerp(fore, aft, u)))
      uv.push(side === 1 ? 1 - u : u, 1 - prefix[i] / height)
      const a = j * (rows + 1) + i,
        b = a + rows + 1
      if (i < rows && j < cols) {
        if (side === 1) indices.push(a, b, a + 1, a + 1, b, b + 1)
        else indices.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const panel = new T.Mesh(geo, paintSkin(side, height))
  panel.name = side === 1 ? 'starboard painted shell' : 'port painted shell'
  panel.userData.livery = { legends, side, height }
  panel.castShadow = panel.receiveShadow = true
  labels.add(panel)
}

// Each outlet is seated on the hull, not on a shared rectangular block.
// The elbow starts normal to its own socket and turns tangent to the keel.
export function supplyLines(p: Parts, hull: Shell, s: number) {
  const z = plate.aft + 1.075
  const arc = (
    mat: T.Material,
    half: number,
    start: number,
    end: number,
    rise: number,
  ) => {
    hull.panel(
      mat,
      z - half,
      z + half,
      s > 0 ? start : -end,
      s > 0 ? end : -start,
      rise,
    )
  }
  arc(c.graphite, 0.242, 1.011, 1.371, 0.097)
  arc(c.armor, 0.201, 1.026, 1.363, 0.114)
  p.box(
    c.graphite,
    [s * 4.315, -0.078, 10.86],
    [1.006, 0.746, 0.586],
    [0, 0, 0],
    0.062,
  )
  p.box(c.armor, [s * 4.315, 0.144, 10.569], [0.927, 0.254, 0.076])
  const aft = new T.Vector3(0, 0, 1)
  for (let j = 0; j < 4; j++) {
    const theta = s * (1.316 - j * 0.082)
    const pt = (a: number, at: number) =>
      new T.Vector3(...hull.point(at, a, 0.114))
    const root = pt(theta, z)
    const tangent = pt(theta + 0.001, z).sub(pt(theta - 0.001, z))
    const axis = pt(theta, z + 0.001).sub(pt(theta, z - 0.001))
    const normal = axis.cross(tangent).normalize()
    const point = (h: number, d = 0) =>
      root.clone().addScaledVector(normal, h).addScaledVector(aft, d)
    p.strut(
      c.graphite,
      point(-0.031).toArray(),
      point(0.041).toArray(),
      0.108,
      12,
    )
    p.strut(
      c.titanium,
      point(0.035).toArray(),
      point(0.102).toArray(),
      0.092,
      8,
    )
    p.strut(c.steel, point(0.096).toArray(), point(0.141).toArray(), 0.073, 12)
    const endX = s * (4 + 0.21 * j)
    const saddleX = s * (4.016 + 0.165 * j),
      saddleY = 0.498 + 0.102 * j
    tube(p, c.titanium, endX, 0.146, 10.416, 10.539, 0.095, 0.084, 12)
    const r = 0.225,
      k = 0.55228475 * r,
      start = 0.139
    const exit = point(start + r, r)
    const bend = new T.CubicBezierCurve3(
      point(start),
      point(start + k),
      point(start + r, r - k),
      exit,
    )
    const line = new T.CatmullRomCurve3([
      exit,
      exit.clone().addScaledVector(aft, 0.45),
      new T.Vector3(s * (3.841 + 0.04 * j), 1.122 + 0.189 * j, 2.47),
      new T.Vector3(s * (3.998 + 0.093 * j), 0.794 + 0.158 * j, 3.88),
      new T.Vector3(saddleX, saddleY, 6.34),
      new T.Vector3(endX, 0.146, 10.04),
      new T.Vector3(endX, 0.146, 10.477),
    ])
    // Give the short elbow its own tessellation and join both ends under the sleeve.
    const metal = j === 0 ? c.copper : c.steel
    p.add(new T.TubeGeometry(bend, 10, 0.057, 10), metal, [0, 0, 0])
    p.add(new T.TubeGeometry(line, 30, 0.057, 10), metal, [0, 0, 0])
    tube(
      p,
      c.titanium,
      exit.x,
      exit.y,
      exit.z - 0.022,
      exit.z + 0.029,
      0.064,
      0.064,
      12,
    )
    p.strut(
      c.armor,
      [saddleX, -0.094, 6.34],
      [saddleX, saddleY - 0.034, 6.34],
      0.035,
    )
    tube(p, c.graphite, saddleX, saddleY, 6.29, 6.39, 0.077, 0.077, 12)
  }
}
