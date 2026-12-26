import * as T from 'three'
import { random, skins } from '../structure'
import type { V } from '../parts'

// Packed linear data: reflectance variation, roughness, relief. A large tile
// covers 8 m. The second projection breaks up the panel repeat at grazing angles.
function plating() {
  const N = 2048,
    canvas = document.createElement('canvas'),
    rand = random(407)
  canvas.width = canvas.height = N
  const ctx = canvas.getContext('2d')!
  function rect(color: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  rect('#425936', 0, 0, N, N)
  for (let y = 0; y < N;) {
    const h = Math.min(N - y, 48 * (2 + Math.floor(rand() * 4)))
    for (let x = 0; x < N;) {
      const w = Math.min(N - x, 48 * (2 + Math.floor(rand() * 6)))
      const lum = 179 + rand() * 67
      rect(
        'rgb(' + lum + ',' + (80 + rand() * 75) + ',148)',
        x + 1.8,
        y + 1.8,
        w - 3.6,
        h - 3.6,
      )
      rect('#ff66cc', x + 2, y + 2, w - 4, 1.5)
      rect('#ff82bc', x + 2, y + 3, 1, h - 7)
      for (const v of [x + 7, x + w - 9]) {
        for (let k = y + 10; k < y + h - 6; k += 32) {
          rect('#3a6330', v, k, 2.7, 2.7)
          rect('#d088aa', v + 0.4, k + 0.6, 1.5, 1.8)
        }
      }
      if (rand() < 0.27) {
        rect('#89745c', x + 18, y + 12, 26, 12)
        rect('#ae9589', x + 20, y + 14, 22, 8)
        for (let k = 0; k < 4; k++)
          rect('#3b6032', x + 22 + k * 5, y + 15, 2, 6)
      }
      for (let j = 0; j < 6; j++) {
        const u = x + rand() * w
        const grad = ctx.createLinearGradient(u, y, u, y + h * 0.55)
        grad.addColorStop(0, '#30220e51')
        grad.addColorStop(1, '#54451100')
        ctx.fillStyle = grad
        ctx.fillRect(u, y + 2, rand() * 15, h * 0.55)
      }
      if (w > 120 && rand() < 0.32) {
        const X = x + w - 69,
          Y = y + h - 30
        rect('#495657', X, Y, 44, 17)
        rect('#bb957e', X + 2, Y + 2, 40, 13)
        rect('#675858', X + 6, Y + 4, 31, 3)
        for (let i = 0; i < 5; i++) rect('#6b6a62', X + 6 + 6 * i, Y + 9, 4, 3)
      }
      x += w
    }
    y += h
  }
  for (let j = 0; j < 5000; j++) {
    const x = rand() * N,
      y = rand() * N
    ctx.strokeStyle = rand() < 0.6 ? '#221f1955' : '#ff9999a3'
    ctx.lineWidth = rand() * 1.3
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + rand() ** 4 * 86, y + rand() * 9 - 4)
    ctx.stroke()
  }
  const img = ctx.getImageData(0, 0, N, N)
  for (let k = 0; k < img.data.length; k += 4) {
    const a = (rand() - 0.5) * 39
    img.data[k] += a
    img.data[k + 1] += a * 1.6
    img.data[k + 2] += a * 0.39
  }
  ctx.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  return tex
}
let pattern: T.Texture
function surface(
  color: number,
  metalness: number,
  roughness: number,
  density = 1,
  wear = 1,
) {
  const mat = new T.MeshStandardMaterial({ color, metalness, roughness })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.plating = { value: (pattern ??= plating()) }
    shader.uniforms.density = { value: density }
    shader.uniforms.wear = { value: wear }
    const varying = 'varying vec3 vPlate, vFace;\n'
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPlate=position;vFace=normal;',
      )
    shader.fragmentShader =
      varying +
      `
     uniform sampler2D plating;
     uniform float density,wear;
     vec3 metalTile(vec3 p, vec3 a){
       return texture2D(plating,p.zy).rgb*a.x+texture2D(plating,p.xz).rgb*a.y+texture2D(plating,p.xy).rgb*a.z;
     }
   ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
     #include <color_fragment>
     vec3 a=pow(abs(normalize(vFace)),vec3(7.0));
     a/=max(0.001,dot(a,vec3(1.)));
     vec3 uv3=vPlate*.125*density+vec3(.27,.11,.38);
     vec3 tile=metalTile(uv3,a);
     vec3 detail=metalTile(uv3*3.75+.16,a);
     vec3 stain=metalTile(vPlate*.016+.07,a);
     float val=(tile.r-.81)*1.2+(detail.r-.81)*.29+(stain.r-.8)*.24;
     float edges=(1.-smoothstep(.19,.49,tile.b))*wear;
     float chip=smoothstep(.71,.82,tile.b);
     float heat=smoothstep(12.,20.,vPlate.z);
     float soot=smoothstep(.55,.91,-vFace.y)*.21+heat*.24;
     diffuseColor.rgb*=clamp(.94+val*wear-edges*.59-soot,.09,1.34);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35,.31,.27),chip*.68);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(roughnessFactor+wear*((tile.g-.45)*.39+(detail.g-.46)*.19)+soot*.42-chip*.21,.13,.94);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
     #include <normal_fragment_maps>
     vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
     vec3 rx=cross(dy,normal),ry=cross(normal,dx);
     float det=dot(rx,dx);
     float height=(tile.b+.096*detail.b)*.009*wear;
     vec3 grad=dFdx(height)*rx+dFdy(height)*ry;
     normal=normalize(normal-sign(det)*grad/max(abs(det),.0000001));
   `,
        )
  }
  skins.add(mat)
  return mat
}
function light(color: number, intensity: number) {
  const mat = new T.MeshBasicMaterial({
    color: new T.Color(color).multiplyScalar(intensity),
  })
  skins.add(mat)
  return mat
}
export const paint = {
  door: new T.MeshStandardMaterial({
    color: 0xb3b4ad,
    roughness: 0.5,
    metalness: 0.34,
  }),
  bone: surface(0xd7d6c9, 0.34, 0.42, 0.81, 1.13),
  cream: surface(0xb9b7ab, 0.43, 0.49, 0.9),
  armor: surface(0x52606a, 0.65, 0.38, 1.65),
  graphite: surface(0x222c35, 0.5, 0.39, 1.29),
  tile: surface(0x171b20, 0.28, 0.67, 3.7),
  cavity: surface(0x080c0f, 0.24, 0.7, 1.48),
  red: surface(0xc0421a, 0.37, 0.42, 1, 1.26),
  gold: surface(0xe99a29, 0.48, 0.41, 1.2),
  steel: surface(0x898d8e, 0.83, 0.32, 1.1, 0.74),
  titanium: surface(0x625951, 0.8, 0.36, 1.7),
  copper: surface(0xbc7340, 0.83, 0.38, 1.9),
  chrome: surface(0xaaaeb2, 0.92, 0.19, 1.6, 0.5),
  glass: new T.MeshPhysicalMaterial({
    color: 0x061525,
    metalness: 0.64,
    roughness: 0.13,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.65,
  }),
  cabin: new T.MeshPhysicalMaterial({
    color: 0x10232c,
    roughness: 0.16,
    metalness: 0.53,
    clearcoat: 1,
    emissive: 0x102832,
  }),
  phosphor: light(0x82cef9, 3.2),
  white: light(0xdbf5ff, 6),
  warm: light(0xffb555, 3.4),
  signal: light(0xff2509, 7),
  green: light(0x35ffd7, 5),
}
skins.add(paint.door)
skins.add(paint.glass)
skins.add(paint.cabin)

// Stencils inherit directional light and shadow on the hull.
export function stencil(
  group: T.Group,
  text: string,
  width: number,
  height: number,
  pos: V,
  rotation: V,
  color = '#171f23',
) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = color
  ctx.font = '900 216px "Helvetica Neue",Arial,"PingFang SC",sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.scale(980 / ctx.measureText(text).width, 1)
  ctx.fillText(text, (512 * ctx.measureText(text).width) / 980, 138)
  ctx.globalCompositeOperation = 'destination-out'
  const rng = random(text.charCodeAt(0))
  for (let i = 0; i < 1200; i++)
    ctx.fillRect(rng() * 2048, rng() * 256, rng() * 8, 1 + rng() * 2)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  const material = new T.MeshStandardMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    roughness: 0.62,
    metalness: 0.21,
  })
  material.userData.ownedMap = true
  skins.add(material)
  const decal = new T.Mesh(new T.PlaneGeometry(width, height), material)
  decal.userData.inscription = text
  decal.position.set(...pos)
  decal.rotation.set(...rotation)
  decal.receiveShadow = true
  group.add(decal)
  return decal
}
