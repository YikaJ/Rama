import { benches, plantersByPath, cypress } from './grounds'
import { roses } from './roses'
import * as T from 'three'
import { Batch, canvas, texture, flat, ring, group } from './kit'
import { memorials, fountainZ, random, tau, sideWalk } from './plan'
import { groundAt, pitch, walkBack, walkCount } from './grade'
import { grainMap } from '../opening/fabric'

// Sample in metres, even on the long sides of instanced objects. The same
// noise field keeps adjacent slabs and different island LODs in register.
export function finish(kind: 'limestone' | 'metal' | 'window', color = 0xffffff) {
  const mat = new T.MeshStandardMaterial({
    color,
    metalness: kind === 'window' ? 0.65 : kind === 'metal' ? 0.76 : 0.055,
    roughness: kind === 'window' ? 0.19 : kind === 'metal' ? 0.327 : 0.77,
  })
  mat.customProgramCacheKey = () => kind
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.grainField = { value: grainMap() }
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
    vec4 world=vec4(transformed,1.);
    #ifdef USE_INSTANCING
    world=instanceMatrix*world;
    #endif
    site=(modelMatrix*world).xyz;
    #include <project_vertex>`,
      )
    const variant = {
      limestone: `
     float vein=pow(1.-abs(sin(8.*n(q*.36)+3.*n(q*1.64))),7.);
     float fleck=texture2D(grainField,q*.62).b;
     diffuseColor.rgb*=(.78+fleck*.22+.19*n(q*4.7)-.22*vein);
     diffuseColor.rgb*=.69+.31*smoothstep(0.,.37,site.y+.18);`,
      metal: `
     float v=texture2D(grainField,q*vec2(.04,.41)).r;
     diffuseColor.rgb*=.72+.31*n(q*1.4)+.20*v;`,
      window: `
     float cell=floor(q.x*.49);
     float lit=hash(vec2(cell,floor(site.y*.25)));
     float edge=smoothstep(0.,.12,fract(q.x*.49));
     diffuseColor.rgb*=.46+lit*.41+edge*.17;
     diffuseColor.rgb+=vec3(.18,.091,.035)*step(.81,lit)*edge;
     diffuseColor.rgb*=.65+.35*smoothstep(.03,.5,fract(site.y*.226));`,
    }[kind]
    shader.fragmentShader =
      `varying vec3 site;
     uniform sampler2D grainField;
     float n(vec2 v){vec2 k=floor(v),u=fract(v);return texture2D(grainField,(k+u*u*(3.-2.*u)+.5)/512.).g;}
     float hash(vec2 v){return fract(sin(dot(v,vec2(82.31,235.173)))*4643.4);}
   ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec2 q=site.xz+vec2(.618,1.09)*site.y;
    ${variant}`,
      )
  }
  return mat
}

export function softContacts() {
  const ctx = canvas(128, 128)
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  fade.addColorStop(0, '#0c170bce')
  fade.addColorStop(0.42, '#19231887')
  fade.addColorStop(1, '#071b0900')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 128, 128)
  return new Batch(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: texture(ctx),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
}

export function remembrance(root: T.Group) {
  const bronze = finish('metal')
  const brass = new Batch(undefined, bronze),
    cases = new Batch(new T.CylinderGeometry(1, 1, 1, 10), bronze)
  const r = random(801)
  const stem = new Batch(new T.CylinderGeometry(0.0016, 0.0023, 1, 5))
  const bouquet = roses()
  const leaf = new T.PlaneGeometry(1, 1, 4, 5)
  const { position, uv } = leaf.attributes
  for (let i = 0; i < position.count; i++) {
    const u = 2 * uv.getX(i) - 1,
      v = uv.getY(i)
    position.setXYZ(
      i,
      0.059 * v,
      0.028 * Math.sin(v * 2.41) - 0.004 * Math.abs(u),
      u * 0.017 * Math.sin(v * Math.PI),
    )
  }
  leaf.computeVertexNormals()
  const leaves = new Batch(leaf, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.62 }))
  const vase = new Batch(
    new T.LatheGeometry(
      [
        [0, 0],
        [0.037, 0.001],
        [0.037, 0.019],
        [0.034, 0.023],
        [0.031, 0.087],
        [0.042, 0.107],
        [0.043, 0.115],
        [0.039, 0.118],
        [0.034, 0.114],
        [0.031, 0.082],
        [0.027, 0.028],
        [0, 0.027],
      ].map(([x, y]) => new T.Vector2(x, y)),
      24,
    ),
    bronze,
  )
  memorials.forEach(({ x, z }, i) => {
    if (!(i === 50 || i % 13 === 6 || i % 29 === 11)) return
    const tx = x + (x < 0 ? 1 : -1) * 0.273,
      tz = z + 0.145
    const y = groundAt(tx, tz)
    vase.add(tx, y - 0.01, tz, 1, 1, 1, 0x886741)
    cases.add(tx, y + 0.086, tz, 0.032, 0.003, 0.032, 0x283329)
    cases.add(tx, y + 0.101, tz, 0.043, 0.004, 0.043, 0xdaa867)
    const n = 3 + Math.floor(r() * 4)
    for (let j = 0; j < n; j++) {
      const a = 2.4 * j + 0.37
      const h = 0.088 + 0.022 * j + 0.023 * r(),
        d = j ? 0.049 + 0.021 * r() : 0.021
      const dx = Math.cos(a) * d,
        dz = Math.sin(a) * d
      const start = y + 0.081
      stem.add(
        tx + dx * 0.5,
        start + h * 0.5,
        tz + dz * 0.5,
        1,
        Math.hypot(h, d),
        1,
        0x426341,
        0,
        -Math.atan2(dx, h),
        Math.atan2(dz, Math.hypot(dx, h)),
      )
      for (let k = 1; k <= 4; k++) {
        const v = 0.1 + 0.173 * k
        leaves.add(
          tx + dx * v,
          start + h * v,
          tz + dz * v,
          1,
          1,
          1,
          0x59713a,
          a + k * 2.39,
          r() - 0.52,
          r() - 0.52,
        )
      }
      const w = 0.305 + 0.103 * r()
      bouquet.add(
        tx + dx,
        start + h - 0.006,
        tz + dz,
        w,
        w,
        w,
        i % 3 === 2 ? 0xfff7e9 : 0xedb297,
        r() * tau,
        -Math.atan2(dx, h) - 0.38,
        Math.atan2(dz, h) + 0.46,
      )
    }
  })
  cases.build(root, true)
  stem.build(root)
  vase.build(root, true)
  leaves.build(root, true)
  bouquet.build(root, true)
  const guide = new Batch(undefined, flat(0xffdf9f))
  for (const axis of [-sideWalk, sideWalk])
    for (const side of [-1, 1])
      for (let i = 1; i < walkCount; i += 4) {
        const z = walkBack + (i + 0.5) * pitch
        brass.add(axis + side * 1.4, 0.143, z, 0.113, 0.021, 0.29, 0x5c5949)
        guide.add(axis + side * 1.4, 0.155, z, 0.063, 0.008, 0.205, 0xffe2ba)
      }
  brass.build(root)
  guide.build(root)
}

export function parkServices(
  root: T.Group,
  sprays: Batch,
  shadeTree: (x: number, z: number, radius: number) => void,
) {
  const shell = new Batch(undefined, finish('limestone'))
  const dark = new Batch(undefined, finish('metal'))
  const pipe = new Batch(new T.CylinderGeometry(0.88, 1, 1, 8))
  const lit = new Batch(undefined, flat(0xffe2a2))
  const shade = softContacts(),
    r = random(1899)
  for (const s of [-1, 1]) {
    for (const { side, x, z, lamp, seat } of benches) {
      if (side !== s) continue
      pipe.add(x, 0.13, z, 0.16, 0.26, 0.16, 0x948161)
      pipe.add(x, lamp ? 1.84 : 0.58, z, 0.064, lamp ? 3.65 : 1.1, 0.064, 0x344447)
      if (lamp) {
        dark.add(x - s * 0.45, 3.71, z, 0.99, 0.094, 0.16, 0x9a7e56, 0, -s * 0.24)
        dark.add(x - s * 0.98, 3.86, z, 0.68, 0.125, 0.45, 0x34484c)
        lit.add(x - s * 0.98, 3.795, z, 0.55, 0.04, 0.34, 0xffffff)
      } else lit.add(x, 1.068, z, 0.161, 0.136, 0.161, 0xfff3dc)
      if (seat) {
        const bx = s * 16.65
        for (const off of [-0.9, 0.9]) shell.add(bx, 0.221, z + off, 0.58, 0.44, 0.135, 0xdad6c1)
        for (let j = 0; j < 5; j++) dark.add(bx + (j - 2) * 0.122, 0.46, z, 0.11, 0.068, 2.42, 0x906540)
        dark.add(bx + s * 0.31, 0.674, z, 0.089, 0.38, 2.37, 0x845836, 0, -0.12 * s)
        shade.add(bx, 0.014, z, 1.95, 1, 3.1, 0xffffff)
      }
    }
    // Trickle irrigation runs on the outboard side of each path.
    for (const { x, z } of plantersByPath) {
      if (Math.sign(x) !== s) continue
      shell.add(x, 0.117, z, 0.46, 0.231, 2.24, 0xa2aa9a)
      pipe.add(x, 0.25, z, 0.068, 0.16, 0.068, 0x9a8865)
      for (let j = 0; j < 8; j++) {
        const height = 0.43 + r() * 0.28
        const px = x + r() * 0.26 - 0.13,
          pz = z + 1 - j * 0.276
        sprays.add(
          px,
          0.392,
          pz,
          0.81,
          height,
          1,
          Math.round(z) % 5 ? 0x56824f : 0x739445,
          j * 2.4,
          0.16,
          0.23,
        )
        sprays.add(px, 0.407, pz, 0.75, height, 1, 0x739d56, j * 2.4 + 1.55, 0.31, 0.37)
      }
    }
    for (const { x, z, h } of cypress) {
      if (Math.sign(x) !== s) continue
      const y = groundAt(x, z)
      pipe.add(x, y + h * 0.34, z, 0.16, h * 0.68, 0.18, 0x543830)
      for (let j = 0; j < 46; j++) {
        const f = j / 46,
          a = 2.4 * j + 1.46 * r()
        const d = (0.77 + 0.31 * r()) * Math.sqrt(1 - f) * 0.53
        sprays.add(
          x + Math.cos(a) * d,
          y + h * (0.149 + f * 0.8),
          z + Math.sin(a) * d,
          0.33 + d * 3.83,
          1.25 + r() * 0.74,
          1,
          j % 5 ? 0x3e754a : 0x759d65,
          a,
          0.52 * (r() - 0.5),
          0.59 * (r() - 0.5),
        )
      }
      shadeTree(x, z, 2.1)
    }
  }
  // The first passenger train crossing the park is timed to the fountain.
  const trackZ = -304
  for (let k = -15; k <= 15; k++) {
    const x = k * 28
    shell.add(x, 12, trackZ, 27.96, 0.8, 5.72, 0xdedacc)
    dark.add(x, 12.57, trackZ, 27.99, 0.49, 4.8, 0x27454a)
    for (const s of [-1, 1]) {
      dark.add(x, 13, trackZ + s * 1.23, 28, 0.4, 0.44, 0xb6bcb2)
      lit.add(x, 12.08, trackZ + s * 2.88, 26, 0.048, 0.065, 0xd3edff)
    }
    if (k % 2) {
      pipe.add(x, 3.69, trackZ, 1.18, 11.46, 1.18, 0xc9c6b4)
      for (const s of [-1, 1])
        shell.add(x + 2.08 * s, 9.65, trackZ, 1.24, 6.18, 2.6, 0xd1cdbc, 0, -s * 0.81)
    }
  }
  // The loop resets while the full train is inside a station shed.
  for (const side of [-1, 1]) {
    const x = side * 383
    shell.add(x, 5.65, trackZ, 113, 11.48, 22, 0xb6b7aa)
    dark.add(x, 12, trackZ, 115, 1, 24, 0x304958)
    shell.add(x, 19.74, trackZ, 116, 0.94, 25, 0xe9eee8)
    for (const sign of [-1, 1]) {
      dark.add(x, 15.95, trackZ + sign * 8.65, 114, 6.72, 2.2, 0x254856)
      lit.add(x, 18.75, trackZ + sign * 9.89, 114, 0.18, 0.21, 0xaff9ff)
      shell.add(x, 13, trackZ + sign * 6.8, 114, 0.7, 7.7, 0xb6b8b5)
      for (let k = -6; k <= 6; k++)
        shell.add(x + k * 9, 9.86, trackZ + sign * 11.38, 0.61, 19.72, 1.3, 0xe1e4e1)
    }
    for (let k = -4; k <= 4; k++) dark.add(x + k * 12.15, 20.34, trackZ, 10.5, 0.49, 20, 0x41606d)
    // The promenade and its shore-side platform
    shell.add(346 * side, 0.059, trackZ + 33, 64, 0.13, 8, 0x8a9288)
    for (let j = 0; j < 12; j++) {
      const px = side * (312 + 6 * j)
      shell.add(px, 0.18, trackZ + 26, 4.8, 0.41, 2.1, 0xa8b2a5)
      for (let n = 0; n < 4; n++)
        for (let j = 0; j < 3; j++)
          sprays.add(
            px - 1.8 + n * 1.14,
            1.03,
            trackZ + 26,
            2.5,
            2.18,
            1,
            0x367452,
            n + j * 1.05,
            0,
            0.25,
          )
    }
  }
  const train = group(root, 0, 14.62, trackZ)
  shell.build(root, true)
  dark.build(root, true)
  lit.build(root)
  pipe.build(root, true)
  shade.build(root)
  for (let j = -2; j <= 2; j++) {
    const x = j * 13.58
    shell.add(x, 0, 0, 13.42, 2.86, 3.4, 0xe5e3d6)
    dark.add(x, 0.18, 0, 13.51, 1.61, 3.43, 0x1e3443)
    for (let i = -5; i <= 5; i++) {
      shell.add(x + i * 1.15, 0.1, 1.73, 0.1, 1.62, 0.14, 0x989d8e)
      lit.add(x + i * 1.15 + 0.55, 0.57, 1.73, 0.86, 0.111, 0.05, 0xffecbd)
    }
    dark.add(x, -1.13, 0, 13.34, 0.21, 3.47, 0x9b4a2b)
  }
  for (const s of [-1, 1]) {
    shell.add(34.58 * s, -0.23, 0, 1.87, 2.28, 3.29, 0xf1f1df, 0, -s * 0.46)
    lit.add(35.49 * s, -0.72, 0, 0.14, 0.21, 2.68, 0xffffff)
  }
  shell.build(train)
  dark.build(train)
  lit.build(train)
  return (time: number) => {
    train.position.x = ((time * 17 + 357) % 766) - 383
  }
}

export function basinRim(root: T.Group) {
  const z = fountainZ
  const bronze = new Batch(undefined, finish('metal'))
  const line = flat(0xffdf9a)
  ring(root, 9.38, 0.047, 0.481, line, z)
  ring(root, 8.5, 0.092, 0.496, finish('metal', 0xcfad61), z)
  for (let i = 0; i < 120; i++) {
    const a = (i * tau) / 120
    const major = i % 5 === 0
    bronze.add(
      Math.sin(a) * 8.79,
      0.494,
      z + Math.cos(a) * 8.79,
      major ? 0.074 : 0.032,
      0.033,
      major ? 0.48 : 0.21,
      0xb3874f,
      a,
    )
    bronze.add(Math.sin(a) * 9.48, 0.254, z + Math.cos(a) * 9.48, 0.066, 0.294, 0.041, 0x7e745c, a)
  }
  bronze.build(root, true)
}
