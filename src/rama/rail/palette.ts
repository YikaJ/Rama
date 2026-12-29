import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Batch, canvas, mesh, texture } from '../kit'
import { finish } from '../landscape'

export const ivory = 0xecebe2,
  pearl = 0xfaf6e9,
  steel = 0x76858c,
  charcoal = 0x172e39,
  graphite = 0x1b272f,
  ink = 0x071722,
  teal = 0x006763,
  gold = 0xd89a38,
  amber = 0xffbd3c,
  black = 0x101925,
  white = 0xfffae9

export function paint(roughness = 0.37, metalness = 0.32) {
  return new T.MeshStandardMaterial({ roughness, metalness, envMapIntensity: 0.82 })
}
function glazed() {
  const glass = new T.MeshStandardMaterial({
    color: 0x479497,
    transparent: true,
    opacity: 0.34,
    metalness: 0.27,
    roughness: 0.13,
    side: T.DoubleSide,
    envMapIntensity: 1.38,
    depthWrite: false,
  })
  glass.forceSinglePass = true
  glass.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
     float reflectance=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
     diffuseColor.a=clamp(diffuseColor.a+.42*reflectance,.0,.78);
     outgoingLight=outgoingLight*.74+vec3(.016,.047,.068)+.16*reflectance;
     #include <opaque_fragment>`,
    )
  }
  return glass
}
export function materials() {
  return {
    paint: paint(),
    dark: paint(0.54, 0.38),
    metal: finish('metal'),
    stone: finish('limestone'),
    glass: glazed(),
    rubber: paint(0.86, 0.03),
    light: new T.MeshBasicMaterial({ color: new T.Color(2.3, 2.24, 2.13) }),
    soft: new T.MeshBasicMaterial({ color: new T.Color(0.89, 0.89, 0.86) }),
    corner: new RoundedBoxGeometry(1, 1, 1, 1, 0.129),
    pipe: new T.CylinderGeometry(1, 1, 1, 12),
    bar: new T.BoxGeometry(1, 1, 1),
    sheet: new T.PlaneGeometry(),
  }
}
export type Palette = ReturnType<typeof materials>
export function parts(m: Palette) {
  const shell = new Batch(m.bar, m.paint),
    dark = new Batch(m.bar, m.dark),
    metal = new Batch(m.bar, m.metal),
    glass = new Batch(m.sheet, m.glass),
    lit = new Batch(m.bar, m.light),
    round = new Batch(m.corner, m.paint),
    rods = new Batch(m.pipe, m.metal),
    soft = new Batch(m.bar, m.soft)
  const batches = [shell, dark, metal, glass, lit, round, rods, soft]
  function build(parent: T.Group, shadows = true) {
    for (const b of batches) {
      const piece = b.build(parent, shadows && b !== glass && b !== lit && b !== soft)
      if (!piece.count) {
        parent.remove(piece)
        piece.dispose()
      } else if (b === glass) piece.renderOrder = 3
    }
  }
  return { shell, dark, metal, glass, lit, round, rods, soft, build }
}

type Ctx = CanvasRenderingContext2D
export function type(
  c: Ctx,
  message: string,
  x: number,
  y: number,
  fontSize: number,
  weight = 550,
  color = '#f6fbef',
  align: CanvasTextAlign = 'left',
  maxWidth?: number,
) {
  c.font =
    weight + ' ' + fontSize + 'px "PingFang SC","Noto Sans CJK SC","Microsoft YaHei",Arial,sans-serif'
  c.textBaseline = 'middle'
  c.textAlign = align
  c.fillStyle = color
  if (maxWidth) c.fillText(message, x, y, maxWidth)
  else c.fillText(message, x, y)
}

export function emblem(c: Ctx, x: number, y: number, d: number, colour: string) {
  c.save()
  c.translate(x, y)
  c.scale(d / 100, d / 100)
  c.strokeStyle = c.fillStyle = colour
  c.lineWidth = 8
  c.beginPath()
  c.arc(0, 0, 32, 0, 2 * Math.PI)
  c.stroke()
  c.lineWidth = 5
  c.beginPath()
  c.ellipse(0, 0, 50, 12, -0.57, 0, Math.PI * 2)
  c.stroke()
  c.beginPath()
  c.arc(35, -31, 6, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

export function label(w: number, h: number, draw: (c: Ctx) => void, bright = 1) {
  const c = canvas(w, h)
  draw(c)
  const image = texture(c)
  image.anisotropy = 8
  image.wrapS = image.wrapT = T.ClampToEdgeWrapping
  const mat = new T.MeshBasicMaterial({
    map: image,
    color: new T.Color(bright, bright, bright),
    alphaTest: 0.34,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  function refresh(paint: (c: Ctx) => void) {
    c.clearRect(0, 0, w, h)
    paint(c)
    image.needsUpdate = true
  }
  const geometry = new T.PlaneGeometry()
  function install(
    parent: T.Group,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    yaw = 0,
  ) {
    const piece = mesh(parent, geometry, mat, x, y, z)
    piece.scale.set(width, height, 1)
    piece.rotation.y = yaw
    return piece
  }
  return { install, refresh, mat }
}
export function stripe(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}

// Surface swept between authored transverse sections. Continuous section
// normals leave specular ribbons on the porcelain shell and cab glazing.
export function loft(
  root: T.Group,
  material: T.Material,
  color: number,
  rows: number,
  columns: number,
  sample: (u: number, v: number) => [number, number, number],
) {
  const p = [],
    idx = []
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= columns; j++) {
      p.push(...sample(j / columns, i / rows))
      if (j === columns || i === rows) continue
      const a = i * (columns + 1) + j,
        b = a + 1,
        c = a + columns + 1
      idx.push(a, c, b, b, c, c + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mat = material.clone() as T.MeshStandardMaterial
  mat.side = T.DoubleSide
  mat.color.setHex(color)
  const obj = mesh(root, g, mat)
  obj.castShadow = obj.receiveShadow = !mat.transparent
  if (mat.transparent) obj.renderOrder = 4
  return obj
}
