import * as T from 'three'
import { m, Parts, tau, type Params } from './parts'
import { band, windows, random, Yard } from './structure'
import { cityDrive } from './cityDrive'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const sections=256
// Both the pressure shell and the windows share the same angular grid. Merge
// by finish once, keeping the original flat bevels and continuous window UVs.
function mountBands(hub:T.Group,source:T.Group){
  const batches=new Map<T.Material,T.BufferGeometry[]>()
  for(const obj of source.children) {
    const mesh=obj as T.Mesh<T.BufferGeometry,T.Material>
    mesh.updateMatrix()
    mesh.geometry.applyMatrix4(mesh.matrix)
    const list=batches.get(mesh.material)??[]
    list.push(mesh.geometry)
    batches.set(mesh.material,list)
  }
  for(const [mat,list] of batches){
    const geo=mergeGeometries(list)
    geo.userData.hubBand=geo.hasAttribute('uv')?'windows':'shell'
    const mesh=new T.Mesh(geo,mat)
    mesh.name='hub '+geo.userData.hubBand
    mesh.castShadow=mesh.receiveShadow=geo.userData.hubBand==='shell'
    hub.add(mesh)
  }
}

// Keep every vertex, normal, UV and material. Only the element buffer
// changes. The start and end of every quad strip are shared at every level.
const levels=[32,64,128,sections]
const cache=new WeakMap<T.BufferGeometry,T.BufferGeometry[]>()
function circularIndices(geo:T.BufferGeometry){
  const saved=cache.get(geo)
  if(saved)return saved
  const windows=geo.userData.hubBand==='windows'
  const full=geo.getIndex()!.array
  const variants=levels.map(n=>{
    if(n===sections)return geo
    const step=sections/n
    const indices:number[]=[]
    for(let i=0;i<full.length;i+=6*step){
      const end=i+6*(step-1)
      if(windows)indices.push(full[i],full[i+1],full[end+2],full[i+1],full[end+4],full[end+2])
      else indices.push(full[i],full[end+1],full[i+2],full[i+2],full[end+1],full[end+5])
    }
    const reduced=new T.BufferGeometry()
    for(const key of Object.keys(geo.attributes))reduced.setAttribute(key,geo.getAttribute(key))
    reduced.setIndex(indices)
    reduced.userData.hubBand=geo.userData.hubBand
    return reduced
  })
  cache.set(geo,variants)
  geo.addEventListener('dispose',()=>{
    for(const v of variants)if(v!==geo)v.dispose()
  })
  return variants
}

export function hubDetail(hub:T.Object3D) {
  const rings=hub.children.flatMap(mesh=>mesh instanceof T.Mesh&&mesh.geometry.userData.hubBand
    ? [{mesh,variants:circularIndices(mesh.geometry)}]:[])
  const sag=levels.map(n=>1-Math.cos(Math.PI/n))
  let level=levels.length-1
  return (projectedRadius:number)=>{
    let next=level
    while(next<levels.length-1&&sag[next]*projectedRadius>.20)next++
    while(next>0&&sag[next-1]*projectedRadius<.155)next--
    if(level!==next){
      level=next
      for(const {mesh,variants}of rings)mesh.geometry=variants[level]
    }
    return levels[level]
  }
}

export function hub({ height }: Params) {
  const b = new Yard(),
    p = new Parts(),
    rand = random(731)
  p.drum(m.dark, 40, 292, 4740, 337, 80)
  p.drum(m.alloy, 2610, 97, 420, 292)
  p.drum(m.black, -2500, 376, 444, 173)
  for (let i = 0; i < 24; i++)
    p.frame((i * tau) / 24, () => {
      const r = 344 + rand() * 32
      p.strut(
        i % 3 ? m.grey : m.white,
        [0, -2200, r],
        [0, 2030 + rand() * 245, r],
        i % 2 ? 20 : 31,
      )
      for (let j = 0; j < 3; j++) {
        const h = 1880 + rand() * 1340
        p.strut(m.alloy, [0, 1560, 268 + j * 43], [0, h, 268 + j * 43], 7)
        p.box(m.red, [0, h, 268 + j * 43], [5, 6, 5])
      }
      p.strut(m.copper, [0, -2500, 320], [0, -2960 - rand() * 140, 320], 6)
    })
  p.drum(m.grey, -3030, 164, 800, 107)
  const g = p.build('hub')
  g.add(cityDrive())
  const bands=new T.Group()
  for (const [y, r, h] of [
    [-2370, 429, 135],
    [-1525, 542, 280],
    [-885, 790, 148],
    [-455, 740, 245],
    [0, 865, 361],
    [730, 579, 226],
    [1530, 443, 479],
    [2220, 394, 210],
  ]) {
    band(bands, m.dark, r * 0.66, y, r * 0.8, h, 28, sections)
    for (const s of [-1, 1]) {
      band(bands, m.white, r * 0.68, y + s * h * 0.44, r * 0.85, 25, 7, sections)
      windows(bands, r * 1.06 + 1, y + s * h * 0.21, 42, 10, sections)
    }
    band(bands, m.alloy, r * 0.71, y, r * 0.81, 30, 7, sections)
    for (let i = 0; i < 64; i++) {
      b.at((tau * i) / 64)
      const w = rand() ** 3 * 58 + 5
      b.box(i % 6 ? m.grey : m.white, [0, y, r * 1.09], [w, h * 1.14, 64])
      b.box(
        m.alloy,
        [0, y + h * 0.55, r * 0.79],
        [r * 0.075, 24 + rand() * 92, r * 0.41],
      )
      if (i % 4 === 0) b.box(m.warm, [0, y, r * 1.09 + 33], [6, h * 0.58, 4])
    }
  }
  for (let i = 0; i < 22; i++) {
    b.at((tau * i) / 22)
    const reach = 1460 + rand() * 940
    b.box(m.dark, [0, -reach, 428], [50, 1060, 141])
    for (let j = 0; j < 19; j++)
      b.box(m.grey, [0, -reach - 480 + j * 53, 442], [57, 46, 149])
    b.box(m.ice, [0, -reach - 534, 449], [42, 7, 104])
  }
  mountBands(g,bands)
  b.finish(g)
  g.scale.y = height
  return g
}
