import * as T from 'three'
import { parkMaps } from './ground'
import { grove } from './grove'
import { random, tau } from './plan'
import { windGLSL } from './wind'
import type { Quality } from '../quality'

// A gust travels across the entire planting in world metres. The trunk is
// fixed at ground level, then the bending moment increases towards the tip.
const treeGLSL =
  windGLSL +
  `
vec3 bendTree(vec3 p){
 vec3 world=(instanceMatrix*vec4(p,1.)).xyz;
 float h=clamp(p.y,0.,1.);
 float arm=h*h;
 float w=gustAt(world);
 return vec3(.026,.0,.013)*arm*(w+.33*sin(weather*1.64+world.x*.53));
}
`

// The offline GLB stores a progressive set of real leaf sites. The first
// N points cover the entire silhouette, including holes between branches.
// As more sites resolve, each spray narrows. A tier changes draw count only.
const tiers = [180, 624, 2240, 6400, 18432]
export function leafBudget(height: number, distance: number, focal: number, quality: Quality) {
  const coverage = (height * focal) / Math.max(distance, height * 0.36)
  const density = { low: 0.027, medium: 0.041, high: 0.072, veryHigh: 0.072, ultra: 0.083 }[quality]
  const count = T.MathUtils.clamp(coverage * coverage * density, 135, tiers.at(-1)!)
  return { tier: tiers.findIndex((v) => count <= v), count }
}

export function leavesAt(points: T.BufferGeometry, species: number) {
  const root = points.attributes.position,
    normal = points.attributes.normal,
    light = points.attributes.uv
  const vertices = root.count * 4
  const xyz = new Float32Array(vertices * 3),
    n = new Float32Array(vertices * 3)
  const uv = new Float32Array(vertices * 2),
    offset = new Float32Array(vertices * 4),
    shade = new Float32Array(vertices * 2)
  const indices = new Uint32Array(root.count * 6)
  const r = random(731 + species),
    dir = new T.Vector3(),
    tangent = new T.Vector3(),
    up = new T.Vector3(),
    v = new T.Vector3(),
    branch = new T.Vector3()
  for (let i = 0; i < root.count; i++) {
    const x = root.getX(i),
      y = root.getY(i),
      z = root.getZ(i)
    dir.fromBufferAttribute(normal, i)
    if (dir.lengthSq() < 0.01) dir.set(r() - 0.5, r() - 0.2, r() - 0.5)
    dir.normalize()
    if (dir.y < 0) dir.negate()
    dir.x += r() - 0.5
    dir.z += r() - 0.5
    dir.normalize()
    branch.set(x, (y - 0.58) * 0.76, z).normalize()
    tangent.copy(branch).addScaledVector(dir, -branch.dot(dir)).normalize()
    if (tangent.lengthSq() < 0.0001) tangent.set(1, 0, 0)
    tangent.applyAxisAngle(dir, (r() - 0.5) * 2.5)
    up.crossVectors(dir, tangent).normalize()
    // Vertex normals are blended into the outer hemisphere so leaves
    // shade as one airy volume, not as a stack of intersecting planes.
    v.copy(dir).multiplyScalar(0.44).addScaledVector(branch, 0.79)
    v.y += 0.54
    v.normalize()
    const isBroad = species === 1
    const scale = (0.71 + r() * 0.55) * (isBroad ? 2.38 : 3.28)
    const k = i * 4
    for (let corner = 0; corner < 4; corner++) {
      const a = Number(corner === 1 || corner === 2),
        b = Number(corner >= 2),
        j = k + corner
      const dx = (a - 0.5) * scale,
        dz = (b - 0.5) * scale * 0.531
      xyz[j * 3] = x
      xyz[j * 3 + 1] = y
      xyz[j * 3 + 2] = z
      v.toArray(n, j * 3)
      offset[j * 4] = tangent.x * dx + up.x * dz
      offset[j * 4 + 1] = tangent.y * dx + up.y * dz
      offset[j * 4 + 2] = tangent.z * dx + up.z * dz
      offset[j * 4 + 3] = i
      shade[j * 2] = light.getX(i)
      shade[j * 2 + 1] = light.getY(i)
      uv[j * 2] = isBroad ? 0.539 + 0.31 * b : i % 2 ? 0.159 + a * 0.84 : 0.988 - 0.746 * a
      uv[j * 2 + 1] = isBroad ? 0.38 + 0.596 * a : i % 2 ? 0.509 + b * 0.484 : 0.002 + b * 0.408
    }
    indices.set([k, k + 1, k + 2, k + 2, k + 3, k], i * 6)
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(new T.BufferAttribute(indices, 1))
  for (const [key, values, size] of [
    ['position', xyz, 3],
    ['normal', n, 3],
    ['uv', uv, 2],
    ['spray', offset, 4],
    ['irradianceSeed', shade, 2],
  ] as const) {
    geo.setAttribute(key, new T.BufferAttribute(values, size))
  }
  geo.computeBoundingSphere()
  geo.boundingSphere!.radius += 0.26
  return geo
}

function canopyMaterial(species: number, time: { value: number }) {
  const detail = { value: 1 }
  const lightDirection={value:new T.Vector3()}
  const { jacaranda, broad } = parkMaps()
  const pair = species === 1 ? broad : jacaranda
  const mat = new T.MeshLambertMaterial({ ...pair, side: T.DoubleSide, alphaTest: 0.205 })
  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    alphaMap: pair.alphaMap,
    side: T.DoubleSide,
    alphaTest: 0.32,
  })
  const animation = `
   attribute vec4 spray;
   attribute vec2 irradianceSeed;
   attribute float requested;
   uniform float treeDetail;
   varying vec3 treeVariation;
   varying vec2 lightSeed;
   ${treeGLSL}
 `
  const displacement = `
   #include <begin_vertex>
   float sites=max(135.,requested*treeDetail);
   float visible=1.-smoothstep(.69*sites,sites,spray.w);
   vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
   float phase=6.283*irradianceSeed.y;
   float wind=gustAt(p);
   vec3 shift=bendTree(position);
   vec3 flutter=vec3(.32,.65,-.32)*(.6+wind)*sin(phase+weather*3.64+p.z+p.x*.8);
   shift+=.0047*flutter+.009*wind*vec3(.66,-.26,.176);
   vec3 drift=vec3(dot(shift,normalize(instanceMatrix[0].xyz)),shift.y,dot(shift,normalize(instanceMatrix[2].xyz)));
   transformed+=drift+spray.xyz*visible*inversesqrt(sites)*(1.+.039*flutter.y);
   lightSeed=irradianceSeed;
 `
  mat.onBeforeCompile = (s) => {
    s.uniforms.weather = time
    s.uniforms.treeDetail = detail
    s.uniforms.canopySun=lightDirection
    s.vertexShader =
      animation +
      s.vertexShader.replace('#include <begin_vertex>', displacement + '\n treeVariation=instanceColor;')
    s.fragmentShader =
      'varying vec3 treeVariation;varying vec2 lightSeed;uniform vec3 canopySun;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
     float canopyLight=pow(max(.0002,lightSeed.x),.39);
     float ratio=texture2D(alphaMap,vAlphaMapUv).g;
     float shade=(.278+.701*canopyLight)*(.81+.291*lightSeed.y);
     vec3 leaf=diffuseColor.rgb/max(.23,ratio);
     float pollen=smoothstep(.83,.99,lightSeed.y);
     vec3 green=mix(vec3(.31,.76,.54),vec3(.914,1.05,.548),treeVariation.r);
     vec3 natural=leaf*green*(.94+treeVariation.b*.66);
     float flowers=treeVariation.g*smoothstep(.25,.84,lightSeed.y+.34*canopyLight);
     vec3 pink=mix(vec3(.516,.163,.112),vec3(1.22,.675,.596),.7*canopyLight+.3*pollen);
     diffuseColor.rgb=mix(natural,pink*(.65+1.4*leaf.g),flowers)*shade;
   `,
        )
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal*=faceDirection;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
     float backlit=pow(max(.0,dot(normalize(-vViewPosition*mat3(viewMatrix)),canopySun)),3.);
     outgoingLight+=diffuseColor.rgb*vec3(1.34,1.1,.65)*(.103+.56*backlit)*(.21+.94*canopyLight);
     #include <opaque_fragment>`,
        )
  }
  depth.onBeforeCompile = (s) => {
    s.uniforms.weather = time
    s.uniforms.treeDetail = { value: 1 }
    s.vertexShader = animation + s.vertexShader.replace('#include <begin_vertex>', displacement)
  }
  return { mat, depth, detail, lightDirection }
}

function wood(species: number, limb: boolean, time: { value: number }) {
  const { bark, barkN, ashBark, ashNormal } = parkMaps()
  const shot = species === 0 && !limb
  const mat = new T.MeshStandardMaterial({
    map: shot ? ashBark : bark,
    normalMap: shot ? ashNormal : barkN,
    normalScale: new T.Vector2(0.64, 0.64),
    roughness: 0.918,
    side: T.DoubleSide,
  })
  mat.customProgramCacheKey = () => 'branch-' + shot
  mat.onBeforeCompile = (s) => {
    s.uniforms.weather = time
    s.vertexShader =
      treeGLSL +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       vec3 shift=bendTree(position);
       transformed+=vec3(dot(shift,normalize(instanceMatrix[0].xyz)),shift.y,dot(shift,normalize(instanceMatrix[2].xyz)));
       ${shot ? '' : 'vMapUv=vNormalMapUv=vec2(position.x*3.72+position.z*3.06,position.y*4.7);'}
    `,
      )
  }
  return mat
}

function part(root: T.Group, g: T.BufferGeometry, m: T.Material, count: number) {
  const mesh = new T.InstancedMesh(g, m, count)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.count = 0
  // CPU culling is performed per tree, not on a stale bound of the pack.
  mesh.frustumCulled = false
  root.add(mesh)
  return mesh
}

export function canopy(root: T.Group, quality: Quality) {
  const { plants } = parkMaps()
  const time = { value: 0 }
  let primary: T.Camera, visibleHeight = 0
  const randomPose = random(403)
  const objects = grove().trees.map((t) => {
    const tree = new T.Object3D()
    tree.position.set(t.x, t.bed - 0.014 * t.h, t.z)
    tree.rotation.y = t.heading
    tree.scale.set(t.f, t.h, t.f * (0.84 + 0.29 * randomPose()))
    tree.updateMatrix()
    return {
      tree: t,
      matrix: tree.matrix,
      center: new T.Vector3(t.x, t.bed + t.h * 0.53, t.z),
      tone: new T.Color(t.tint, t.blossom, randomPose()),
    }
  })
  const keys: T.Vector3[]=[]
  const groups = [0, 1, 2].map((species) => {
    const { mat, depth, detail,lightDirection } = canopyMaterial(species, time)
    keys.push(lightDirection.value)
    const trunk = wood(species, false, time),
      twig = wood(species, true, time)
    const geometry = leavesAt(plants['leaves' + species], species)
    const capacity = objects.filter((o) => o.tree.species === species).length
    return tiers.map((limit, i) => {
      const id = species + '_' + (i < 2 ? 2 : i === 2 ? 1 : 0)
      const bark = part(root, plants['trunk' + id], trunk, capacity)
      const twigs = part(root, plants['limb' + id], twig, capacity)
      const g = new T.BufferGeometry()
      g.setIndex(geometry.index)
      for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a)
      const requested = new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(
        T.DynamicDrawUsage,
      )
      g.setAttribute('requested', requested)
      g.setDrawRange(0, limit * 6)
      const leaves = part(root, g, mat, capacity)
      leaves.customDepthMaterial = depth
      const batch = { bark, twigs, leaves, requested, coverage: 0 }
      // A secondary view (e.g. the lake reflection) covers fewer pixels.
      // Draw a prefix of the same sites, widening sprays by the same ratio.
      leaves.onBeforeRender = (renderer, _scene, camera) => {
        const h = renderer.getRenderTarget()?.height ?? visibleHeight
        detail.value = camera === primary ? 1 : Math.min(1, h / Math.max(1, visibleHeight)) ** 2
        const sites = Math.max(135, Math.ceil(batch.coverage * detail.value))
        g.setDrawRange(0, sites * 6)
      }
      leaves.onAfterRender = () => {
        g.setDrawRange(0, Math.ceil(batch.coverage) * 6)
      }
      return batch
    })
  })
  const all = groups.flat()
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    bounds = new T.Sphere()
  const timber = new T.Color()
  const previous = new T.Matrix4()
  return (elapsed: number, camera: T.PerspectiveCamera, height: number, resetShade: boolean,direction:T.Vector3) => {
    for(const key of keys)key.copy(direction)
    primary = camera
    time.value = elapsed
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (!resetShade && visibleHeight === height && previous.equals(vp)) return
    previous.copy(vp)
    visibleHeight = height
    frustum.setFromProjectionMatrix(vp)
    all.forEach((o) => {
      o.coverage = o.bark.count = o.twigs.count = o.leaves.count = 0
    })
    const focal = height * camera.projectionMatrix.elements[5] * 0.5
    for (const { tree: t, center, tone, matrix } of objects) {
      bounds.center.copy(center)
      bounds.radius = Math.max(t.h, t.f) * 1.05
      const d = center.distanceTo(camera.position)
      // Include nearby off-screen casters, as well as all silhouettes in
      // the water. Low tiers keep the same anchor placement as the close set.
      const direct = frustum.intersectsSphere(bounds)
      if (!direct && d > 83 && !t.onIsland && t.x < 20) continue
      const visible = leafBudget(t.h, d, direct ? focal : Math.min(318, focal), quality)
      const pack = groups[t.species][visible.tier]
      const i = pack.bark.count
      pack.leaves.setMatrixAt(i, matrix)
      pack.bark.setMatrixAt(i, matrix)
      pack.twigs.setMatrixAt(i, matrix)
      pack.leaves.setColorAt(i, tone)
      timber.setRGB(0.731 + 0.25 * t.tint, 0.645 + 0.2 * t.tint, 0.515 + 0.29 * t.tint)
      pack.bark.setColorAt(i, timber)
      pack.twigs.setColorAt(i, timber)
      pack.requested.setX(i, visible.count)
      pack.coverage = Math.max(pack.coverage, visible.count)
      pack.leaves.count = pack.bark.count = pack.twigs.count = i + 1
    }
    for (const { leaves, bark, twigs, requested, coverage } of all) {
      // Don't ask the vertex shader to process sprays that are invisible
      // on every tree in the batch, even for the most detailed instance.
      leaves.geometry.setDrawRange(0, Math.ceil(coverage) * 6)
      requested.needsUpdate = true
      for (const mesh of [leaves, bark, twigs]) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    }
  }
}
