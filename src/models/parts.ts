import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import config from '../station.json'
export type Params = typeof config.parameters
export type V = [number, number, number]
export const tau = Math.PI * 2
const hull = (color: number, metalness = 0.38, roughness = 0.47) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
const lamp = (color: number, power: number) =>
  new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) })
export const m = {
  white: hull(0x8d8b83),
  ivory: hull(0xd4d2c8, 0.28),
  grey: hull(0x54575a, 0.48),
  dark: hull(0x282a2c, 0.58),
  black: hull(0x111316, 0.4),
  alloy: hull(0x717374, 0.74, 0.29),
  copper: hull(0x957045, 0.65),
  orange: hull(0xb5451c, 0.32),
  blue: hull(0x273957, 0.39, 0.39),
  glass: hull(0x10171c, 0.55, 0.16),
  ice: lamp(0xb4daf1, 3.5),
  warm: lamp(0xffac50, 5),
  red: lamp(0xff2405, 6),
  lit: lamp(0xeaf7ff, 6),
}
type Mat = T.Material
const unit = new T.BoxGeometry().toNonIndexed()
const y = new T.Vector3(0, 1, 0)
// Bake the rigid pieces of one module together, keeping shared materials alive.
export class Parts {
  private batches = new Map<Mat, T.BufferGeometry[]>()
  private matrix = new T.Matrix4()
  frame(angle: number, fn: () => void) {
    const old = this.matrix
    this.matrix = old.clone().multiply(new T.Matrix4().makeRotationY(angle))
    fn()
    this.matrix = old
  }
  add(
    g: T.BufferGeometry,
    mat: Mat,
    pos: V,
    rotation: V | T.Quaternion = [0, 0, 0],
    scale: V = [1, 1, 1],
  ) {
    const q =
      rotation instanceof T.Quaternion
        ? rotation
        : new T.Quaternion().setFromEuler(new T.Euler(...rotation))
    const tr = new T.Matrix4().compose(
      new T.Vector3(...pos),
      q,
      new T.Vector3(...scale),
    )
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    g.applyMatrix4(tr.premultiply(this.matrix))
    if (!this.batches.has(mat)) this.batches.set(mat, [])
    this.batches.get(mat)!.push(g)
  }
  box(mat: Mat, pos: V, dims: V, rot: V = [0, 0, 0], bevel = 0) {
    if (bevel)
      this.add(new RoundedBoxGeometry(...dims, 1, bevel), mat, pos, rot)
    else this.add(unit.clone(), mat, pos, rot, dims)
  }
  drum(mat: Mat, h: number, r: number, len: number, base = r, n = 48) {
    this.add(new T.CylinderGeometry(r, base, len, n), mat, [0, h, 0])
  }
  torus(mat: Mat, h: number, r: number, t: number, n = 80) {
    this.add(
      new T.TorusGeometry(r, t, 8, n),
      mat,
      [0, h, 0],
      [Math.PI / 2, 0, 0],
    )
  }
  strut(mat: Mat, a: V, b: V, r: number, n = 8) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b)
    const axis = end.clone().sub(start)
    this.add(
      new T.CylinderGeometry(r, r, axis.length(), n),
      mat,
      start.lerp(end, 0.5).toArray(),
      new T.Quaternion().setFromUnitVectors(y, axis.normalize()),
    )
  }
  build(name: string) {
    const group = new T.Group()
    group.name = name
    for (const [mat, list] of this.batches) {
      const g = mergeGeometries(list)
      const mesh = new T.Mesh(g, mat)
      mesh.castShadow = mesh.receiveShadow = !(
        mat instanceof T.MeshBasicMaterial
      )
      group.add(mesh)
    }
    this.batches.clear()
    return group
  }
}

export let hullAtlas: T.Texture | undefined
// Seamless tri-planar surface variation. Coordinates are local to each assembled module.
export function installHullMaps() {
  const size = 1024
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  let state = 8265
  const rand = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  function rect(x: number, y: number, w: number, h: number, v: number) {
    ctx.fillStyle = 'rgb(' + v + ' ' + v + ' ' + v + ')'
    ctx.fillRect(x, y, w, h)
  }
  rect(0, 0, size, size, 75)
  for (let x = 0; x < size; x += 64) {
    for (let y = 0; y < size;) {
      const height = 32 + 32 * Math.floor(rand() * 4)
      const bright = 146 + rand() * 105
      rect(x + 1, y + 1, 63, height - 1, bright)
      rect(x + 1, y + 1, 1, height - 1, 255)
      if (rand() < 0.4) {
        rect(x + 8, y + 4, 28, 9, bright * 0.58)
        for (let k = 0; k < 7; k++) rect(x + 10 + k * 4, y + 5, 1, 7, bright)
      }
      for (let z = 0; z < 6; z++)
        rect(
          x + rand() * 64,
          y + rand() * height,
          rand() * 5,
          rand() * 2,
          bright * 0.38,
        )
      y += height
    }
  }
  const pix = ctx.getImageData(0, 0, size, size)
  for (let k = 0; k < pix.data.length; k += 4) {
    const v = pix.data[k] + (rand() - 0.5) * 48
    pix.data[k] = pix.data[k + 1] = pix.data[k + 2] = v
  }
  ctx.putImageData(pix, 0, 0)
  const atlas = new T.CanvasTexture(c)
  hullAtlas=atlas
  atlas.wrapS = atlas.wrapT = T.RepeatWrapping
  atlas.anisotropy = 4
  for (const mat of Object.values(m)) {
    if (!(mat instanceof T.MeshStandardMaterial) || mat === m.glass) continue
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.plates = { value: atlas }
      const vary = 'varying vec3 localP, localN;\n'
      shader.vertexShader =
        vary +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nlocalP=position;localN=normal;\n#ifdef USE_INSTANCING\nlocalP=(instanceMatrix*vec4(position,1.0)).xyz;localN=mat3(instanceMatrix)*normal;\n#endif\n',
        )
      shader.fragmentShader =
        'uniform sampler2D plates;' +
        vary +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        vec3 blend=pow(abs(normalize(localN)),vec3(5.));
        blend/=max(.001,dot(blend,vec3(1.)));
        vec3 pt=localP*.0075;
        float mask=dot(blend,vec3(texture2D(plates,pt.yz).r,texture2D(plates,pt.zx).r,texture2D(plates,pt.xy).r));
        vec3 p2=pt*11.7;
        float fine=dot(blend,vec3(texture2D(plates,p2.yz).r,texture2D(plates,p2.zx).r,texture2D(plates,p2.xy).r));
        diffuseColor.rgb*=(.22+mask*.95)*(.41+fine*.74);
      `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+.3*(.73-mask),.2,.94);',
          )
    }
  }
}
