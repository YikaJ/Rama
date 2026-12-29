import * as T from 'three'
import { Batch } from './kit'
import { parkMaps } from './ground'
import { random, tau } from './plan'
import type { grove } from './grove'

type Tree = ReturnType<typeof grove>['trees'][number]

// The foreground trees fork twice before the compound leaf. Texture
// coordinates inside the atlas match the stem at the start of each twig.
export function canopy(root: T.Group, trunk: T.Material) {
  const { foliage, coverage } = parkMaps()
  const r = random(4008)
  const small = new Batch(new T.CylinderGeometry(0.46, 1, 1, 6, 1, true), trunk)
  const leaf = new T.PlaneGeometry(1, 1, 2, 1)
  const { uv, position, normal } = leaf.attributes
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    position.setXYZ(i, u, 0.17 * Math.sin(u * Math.PI) - 0.056 * u, (v - 0.5) * 0.57)
    normal.setXYZ(i, -0.16 + 0.48 * u, 0.92, (v - 0.5) * 0.45)
    uv.setXY(i, 0.146 + u * 0.854, 0.505 + v * 0.48)
  }
  const mat = new T.MeshLambertMaterial({
    map: foliage,
    alphaMap: coverage,
    alphaTest: 0.356,
    side: T.DoubleSide,
  })
  mat.forceSinglePass = true
  const time = { value: 0 }
  mat.onBeforeCompile = (s) => {
    s.uniforms.wind = time
    s.vertexShader =
      'uniform float wind;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 base=instanceMatrix[3].xyz;
      float d=dot(base,vec3(.65,1.37,.56));
      transformed.y+=position.x*.036*(sin(wind*1.68+d)+.49*cos(wind*3.31+2.*d));
    `,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
       #include <map_fragment>
       diffuseColor.rgb*=1.43/max(.31,texture2D(alphaMap,vAlphaMapUv).g);
    `,
      )
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal*=faceDirection;',
      )
      .replace(
        '#include <opaque_fragment>',
        `
       vec3 sunward=normalize(vec3(-.326,.517,-1.));
       float through=max(.0,dot(sunward,normalize(vViewPosition*mat3(viewMatrix))));
       outgoingLight+=diffuseColor.rgb*(.115+.76*pow(through,4.))*vec3(1.,1.,.55);
       #include <opaque_fragment>
    `,
      )
  }
  const leafGroup = new Batch(leaf, mat)
  const color = new T.Color()
  // Orient each tapered segment along its chord, including the middle fork.
  function limb(x: number, y: number, z: number, ex: number, ey: number, ez: number, thickness: number) {
    const dx = ex - x,
      dy = ey - y,
      dz = ez - z
    const d = Math.hypot(dx, dy, dz)
    small.add(
      (x + ex) * 0.5,
      (y + ey) * 0.5,
      (z + ez) * 0.5,
      thickness,
      d + 0.5 * thickness,
      thickness,
      0xd5cabf,
      0,
      -Math.atan2(dx, dy),
      Math.atan2(dz, Math.hypot(dx, dy)),
    )
  }
  function branch(tree: Tree) {
    const { x, z, h, f, bed, branches } = tree
    const summer = tree.color === 0xeaa5a0
    for (const { cx, cz, cy, a } of branches) {
      for (let j = 0; j < 6; j++) {
        const b = a + (j - 0.5) * 2.4 + r() * 0.59
        const span = f * (0.092 + 0.107 * r())
        const X = cx + Math.cos(b) * span,
          Y = bed + cy + h * (0.14 * r() + 0.025),
          Z = cz + Math.sin(b) * span
        const y0 = bed + cy - h * (0.047 + 0.128 * r())
        limb(cx - (cx - x) * 0.22, y0, cz - (cz - z) * 0.22, X, Y, Z, 0.0055 * f)
        for (let i = 0; i < 5; i++) {
          const yaw = b + (i - 2) * 0.95 + r() * 0.38
          const d = f * (0.053 + 0.093 * r()),
            height = f * (r() - 0.34) * 0.168
          const u = X + Math.cos(yaw) * d,
            v = Y + height,
            w = Z + Math.sin(yaw) * d
          limb(X, Y, Z, u, v, w, 0.00217 * f)
          for (let l = 0; l < 7; l++) {
            const scale = f * (0.083 + r() * 0.096)
            const gravity = -0.36 + 0.94 * r()
            const s = (0.49 + 0.51 * r()) * (0.62 + Math.min(1, (v - bed) / h) * 0.48)
            if (summer && r() < 0.46) color.setRGB(2.78, 0.81, 2.26)
            else color.setRGB(0.42 + 0.27 * r(), 0.82 + 0.38 * r(), 0.39 + 0.53 * r())
            color.multiplyScalar(s)
            leafGroup.add(
              u,
              v,
              w,
              scale,
              scale,
              scale,
              l === 1 && summer ? 0xffeac4 : color,
              -yaw + (l - 3) * 0.76,
              gravity - 0.1,
              r() * 1.73 - 0.84,
            )
          }
        }
      }
    }
  }
  function finish() {
    small.buildTiles(root, 34, true)
    leafGroup.buildTiles(root, 34, true)
    return (t: number) => (time.value = t)
  }
  return { branch, finish }
}
