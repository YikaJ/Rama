import * as T from 'three'
import { m, Parts, tau } from './parts'
import { packetVisibility, repeatPacket, repeatGeometry } from './habitat'
import { lights } from './trafficGeometry'
import { homeRadius } from '../scene/habitatMotion'
import { random, skins } from './structure'
import { orchard } from './orchard'
import type { Visibility } from './rimDetail'

// Build in metres, in a tangent frame. X runs along the avenue, Y runs
// across it and negative Z is headroom. Bending the positions AND normals
// makes every floor, post, lamp and ceiling face the correct local vertical.
const count = 288,
  length = (tau * homeRadius) / count
const finish = (color: number) => new T.MeshStandardMaterial({ color })
const lamp = (r: number, g: number, b: number) =>
  new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })
const porcelain = finish(0xb8c5c4),
  pale = finish(0xe2decb),
  steel = finish(0x435765)
const wood = finish(0xa47147),
  amber = lamp(2.9, 1.36, 0.47),
  chalk = lamp(1.5, 1.86, 2.01)
const sky = lamp(2.4, 3.05, 3.56),
  glass = finish(0x203747),
  brass = finish(0xb58952)
const grass = finish(0x587046)
function pressureSection(p: Parts) {
  // The avenue is bounded by the actual pressure vessel. An illuminated
  // vault sets the day cycle without holes through the outer shielding.
  const pitch = length / 6
  for (let j = 0; j < 6; j++) {
    const x = (j - 2.5) * pitch
    p.box(steel, [x, 0, 1.25], [pitch, 308, 2.5])
    p.box(porcelain, [x, 0, -0.07], [pitch - 0.075, 15, 0.14])
    p.box(m.grey, [x, 0, -111.2], [pitch, 308, 2.4])
    p.box(sky, [x, 0, -109.78], [pitch - 0.55, 55, 0.52])
    for (const side of [-1, 1]) {
      p.box(glass, [x, side * 154, -55], [pitch, 2.6, 110])
      const y = side * 3.28
      p.box(steel, [x, y, -0.173], [pitch - 0.045, 4.2, 0.073])
      for (const a of [-1, 1]) {
        p.box(m.dark, [x, y + a * 0.91, -0.18], [pitch, 0.31, 0.17])
        p.box(brass, [x, y + a * 0.91, -0.25], [pitch, 0.113, 0.081])
      }
      p.box(pale, [x, side * 12, -0.046], [pitch - 0.08, 8.4, 0.092])
      p.box(wood, [x, side * 10.6, -0.109], [pitch - 0.12, 0.37, 0.13])
      p.box(brass, [x, side * 6.68, -0.157], [pitch - 0.1, 0.23, 0.05])
      p.box(steel, [x, side * 7.23, -0.158], [pitch - 0.075, 0.094, 0.044])
      p.box(amber, [x, side * 7.23, -0.19], [pitch * 0.24, 0.115, 0.04])
      p.box(porcelain, [x, side * 61, -108.42], [pitch - 0.28, 55, 3.18])
      p.box(steel, [x, side * 30, -107.9], [pitch, 6.2, 5.1])
      p.box(chalk, [x, side * 30, -105.25], [pitch - 0.45, 0.37, 0.48])
      p.box(m.grey, [x, side * 77, -105.4], [pitch, 3.2, 6.4])
    }
  }
  p.box(porcelain, [0, 0, -107.9], [2.7, 167, 3.9])
  p.box(steel, [0, 0, -105.35], [1.67, 166, 1.42])
  for (const s of [-1, 1]) {
    // Load paths run down the inside curve of the shell.
    const arch = [
      [27, 106],
      [47, 101],
      [71, 87],
      [91, 67],
      [108, 36],
      [113, 0],
    ]
    for (let i = 1; i < arch.length; i++) {
      const [a, b] = arch[i - 1],
        [y, h] = arch[i]
      p.strut(porcelain, [0, s * a, -b], [0, s * y, -h], 3.3, 8)
      p.strut(steel, [0, s * a, -b + 2.7], [0, s * y, -h + 2.7], 1.31, 6)
      p.strut(chalk, [0, s * a, -b + 3.85], [0, s * y, -h + 3.85], 0.28, 5)
    }
    p.box(steel, [0, s * 31, -103.7], [6, 9, 6])
    p.box(brass, [0, s * 31, -100.6], [6.4, 7, 0.6])
  }
}

function terraces(p: Parts) {
  const rand = random(948)
  const panes = [
    lamp(1.3, 0.82, 0.46),
    lamp(0.39, 0.68, 0.9),
    lamp(0.19, 0.35, 0.49),
    lamp(0.79, 0.51, 0.31),
    lamp(0.19, 0.25, 0.29),
  ]
  for (const s of [-1, 1]) {
    // Facing pairs of terraced apartments, each sitting on a continuous
    // slab. Garden parapets and access balconies mark the occupied floors.
    for (let row = 0; row < 4; row++) {
      const face = 38 + row * 12,
        base = row * 11.4
      const high = row === 3 ? 14 : 11.4
      p.box(
        steel,
        [0, s * (face + 33), -(base + high / 2)],
        [length - 1.3, 66, high],
      )
      p.box(
        pale,
        [0, s * (face - 0.4), -(base + high - 0.3)],
        [length - 0.32, 4.9, 0.84],
      )
      p.box(
        brass,
        [0, s * (face - 2.75), -(base + high - 0.8)],
        [length - 0.36, 0.35, 0.22],
      )
      p.box(
        amber,
        [0, s * (face - 1.86), -(base + high - 0.79)],
        [length - 0.7, 0.14, 0.12],
      )
      p.box(
        grass,
        [0, s * (face + 2), -(base + high + 0.18)],
        [length - 2.3, 6, 0.54],
      )
      p.box(
        porcelain,
        [0, s * (face - 1), -(base + high + 0.39)],
        [length - 1, 0.35, 1],
      )
      for (let level = 0; level < 3; level++) {
        const z = -(base + level * 3.45 + 1.88)
        p.box(glass, [0, s * (face - 0.28), z], [length - 1, 0.7, 2.92])
        p.box(
          porcelain,
          [0, s * (face - 0.48), z - 1.51],
          [length - 0.86, 1.63, 0.32],
        )
        for (let i = 0; i < 17; i++) {
          if (rand() < 0.19) continue
          const x = (i - 8) * 5.67
          const turn: [number, number, number] = [s * Math.PI * 0.5, 0, 0]
          p.add(
            new T.PlaneGeometry(4.86, 1.93),
            panes[Math.floor(rand() * panes.length)],
            [x, s * (face - 0.7), z],
            turn,
          )
          p.add(
            new T.PlaneGeometry(0.114, 2.2),
            steel,
            [x + 0.73, s * (face - 0.758), z],
            turn,
          )
        }
      }
      for (let i = -3; i <= 3; i++)
        p.box(
          porcelain,
          [i * 17.02, s * (face - 0.94), -(base + high / 2)],
          [0.95, 1.52, high],
        )
    }
    // Raised transit gallery, with a clear pedestrian passage below.
    const y = 29 * s
    p.box(steel, [0, y, -7.83], [length, 8, 1.35])
    p.box(porcelain, [0, y, -8.75], [length, 8.4, 0.88])
    p.box(glass, [0, y, -10.98], [length, 7.65, 3.65])
    p.box(pale, [0, y, -13.18], [length, 8.46, 0.8])
    p.box(chalk, [0, y - s * 3.94, -12.5], [length - 0.08, 0.29, 0.16])
    p.box(amber, [0, y - s * 4.24, -8.77], [length * 0.67, 0.19, 0.08])
    for (let j = -2; j <= 2; j++) {
      const x = (j * length) / 5
      p.box(m.grey, [x, y, -3.76], [1.34, 3.4, 7.56])
      for (const a of [-1, 1]) {
        p.strut(porcelain, [x, y, -2.1], [x + 3.6 * a, y, -7.6], 0.43, 6)
        p.box(porcelain, [x + 5 * a, y, -10.96], [0.48, 8, 4.4])
        p.box(amber, [x + 4.48 * a, y - s * 3.88, -11.55], [6.63, 0.18, 0.24])
      }
    }
  }
}

function gardens(p: Parts, tree: ReturnType<typeof orchard>['tree']) {
  const rand = random(1304)
  for (const s of [-1, 1]) {
    const y = 20.28 * s
    for (let i = -2; i <= 2; i++) {
      const x = (i * length) / 5
      p.box(steel, [x, y, -0.47], [16.5, 6.9, 0.94])
      p.box(grass, [x, y, -0.98], [16.28, 6.44, 0.38])
      p.box(wood, [x, y - 3.54 * s, -0.59], [16.66, 0.69, 0.36])
      p.box(amber, [x, y - s * 3.47, -0.37], [16.24, 0.08, 0.08])
      for (const sign of [-1, 1]) {
        const a = x + sign * (3.8 + rand()),
          b = y + rand() * 2 - 1
        const height = 4.8 + rand() * 3.1
        tree(p, a, b, height)
      }
      const ly = s * 15.7
      p.box(steel, [x, ly, -2.2], [0.24, 0.24, 4.39])
      p.box(brass, [x, ly, -0.5], [0.37, 0.36, 1])
      p.box(steel, [x, ly - s * 0.52, -4.38], [0.41, 1.59, 0.32])
      p.box(chalk, [x, ly - s * 0.57, -4.2], [0.26, 1.12, 0.096])
    }
  }
}

function crossing(p: Parts) {
  p.box(steel, [0, 0, -33.27], [7.16, 132, 1.7])
  p.box(pale, [0, 0, -34.12], [7.6, 132, 0.51])
  p.box(glass, [0, 0, -36.07], [6.73, 132, 3.52])
  p.box(porcelain, [0, 0, -37.89], [7.51, 132, 0.45])
  for (const s of [-1, 1]) {
    p.box(amber, [s * 3.62, 0, -33.34], [0.26, 95, 0.18])
    for (let j = -8; j <= 8; j++) {
      p.box(chalk, [s * 3.41, j * 5.45, -37.13], [0.21, 5.4, 0.21])
      p.box(steel, [s * 3.54, j * 5.45, -35.89], [0.47, 0.34, 3.8])
    }
  }
}

function tram(side: number) {
  const root = new T.Group(),
    p = new Parts()
  const y = side * 3.28
  const running = lamp(0.37, 1.98, 2.87)
  const seating = lamp(0.8, 0.58, 0.34)
  const tail = lamp(2.89, 0.21, 0.056)
  // Three articulated cars. Each segment spans less than a centimetre
  // of chord error at this radius. Both lines have separate guideways.
  for (let j = -1; j <= 1; j++) {
    const x = j * 10.8
    p.box(glass, [x, y, -1.87], [10.66, 3.22, 2.82], [0, 0, 0], 0.58)
    p.box(pale, [x, y, -0.998], [10.57, 3.32, 0.87], [0, 0, 0], 0.28)
    p.box(porcelain, [x, y, -3.04], [10.47, 3.26, 0.69], [0, 0, 0], 0.29)
    p.box(steel, [x, y, -3.39], [7.4, 2.1, 0.23])
    p.box(glass, [x, y, -0.46], [10.4, 2.62, 0.41])
    for (const s of [-1, 1]) {
      p.box(
        side === s ? chalk : tail,
        [x + s * 5.22, y, -1.41],
        [0.24, 2.64, 0.126],
      )
      p.box(running, [x, y + s * 1.65, -1.29], [9.74, 0.061, 0.091])
      p.box(brass, [x, y + s * 1.65, -0.796], [9.34, 0.052, 0.163])
      for (let k = -3; k <= 3; k++) {
        p.box(seating, [x + k * 1.28, y + s * 1.61, -2.03], [1.13, 0.036, 0.97])
        p.box(m.dark, [x + k * 1.28, y + s * 1.63, -1.89], [1.15, 0.034, 0.042])
      }
      for (let k = -3; k <= 3; k++)
        p.box(m.grey, [x + k * 0.985, y, -3.51], [0.78, 1.87, 0.04])
    }
    if (j < 1) p.box(steel, [x + 5.4, y, -1.78], [0.75, 2.91, 2.5])
  }
  repeatPacket(root, p, 54, side < 0 ? 'reverse tram' : 'forward tram')
  return root
}

function bentMaterial(map: T.Texture | null = null) {
  const mat = new T.MeshBasicMaterial({
    vertexColors: true,
    map,
    alphaTest: map ? 0.35 : 0,
    side: map ? T.DoubleSide : T.FrontSide,
  })
  // All shading is fixed in the rotating frame. The deck receives a
  // continuous wash from the lightwell, contact under the planters and
  // low-frequency shadows from the bridge and the arch lattice.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float passageDepth; attribute vec4 surface; varying vec4 local;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n passageDepth=-mvPosition.z;local=surface;',
      )
    shader.fragmentShader =
      `
    varying float passageDepth;
    varying vec4 local;
    float lineGrid(float d,float pitch,float width){
      float edge=abs(fract(d/pitch+.5)-.5)*pitch;
      float aa=max(.001,fwidth(d));
      return (1.-smoothstep(width,width+aa,edge))*min(1.,width*2./aa);
    }
    float spot(vec2 p){
      return exp(-dot(p,p));
    }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        #ifndef USE_MAP
          float x=local.x,y=abs(local.y),h=local.z;
          float p=mod(x+9.948,19.897)-9.948;
          float plate=lineGrid(x,2.487,.014)+lineGrid(y,1.5,.016);
          float ribs=lineGrid(x,9.948,.08);
          if(local.w<.5){
            if(h<1.24) {
              float area=smoothstep(0.,7.,y)*(1.-smoothstep(9.,23.,y));
              float shadow=1.-.61*spot(vec2(p,y-15.7)*vec2(1.98,1.7))
                            -.48*spot(vec2(max(0.,abs(p)-8.3)*.6,(y-17.)*.59))
                            -.48*spot(vec2((abs(p)-4.28)*.24,(y-20.2)*.24));
              float rail=1.-.34*spot(vec2(0.,(y-6.7)*3.9));
              float shine=pow(max(0.,1.-y*.065),3.);
              float light=.36+.29*area+.062*cos(x*.62)+.03*cos(x*1.27);
              outgoingLight*=max(.14,shadow)*light*rail*(1.-.29*plate);
              outgoingLight+=vec3(.06,.1,.12)*shine;
              outgoingLight+=vec3(.2,.073,.014)*spot(vec2(max(0.,abs(p)-7.75),(y-16.57)*1.19));
            }else if(h>94.){
              outgoingLight*=.34+.42*exp(-max(0.,y-25.)*.074);
              outgoingLight*=1.-.18*ribs;
            }else{
              float shade=.66-.28*exp(-max(0.,h-1.)*.17);
              float highlight=.64+.36*smoothstep(1.,17.,h);
              outgoingLight*=vec3(.89,1.,1.16)*shade*highlight*(1.-.22*ribs);
              outgoingLight+=vec3(.02,.031,.048)*smoothstep(0.,19.,h);
            }
          }else if(h>100. && y<28.) {
            outgoingLight*=vec3(.42,.56,.64)*(1.-.34*ribs)*(1.-.29*smoothstep(18.,28.,y));
          }
        #endif
        float fog=1.-exp(-.00185*max(0.,passageDepth-24.));
        outgoingLight=mix(outgoingLight,vec3(.18,.27,.335),fog);
        #include <opaque_fragment>
        `,
      )
  }
  return mat
}
export function residentialDeck() {
  const root = new T.Group(),
    group = new T.Group()
  root.name = 'residential avenue'
  const trees = orchard()
  const mat = bentMaterial()
  function add(
    name: string,
    construct: (p: Parts) => void,
    every = 1,
    range = Infinity,
    offset = 0,
  ) {
    const p = new Parts()
    construct(p)
    repeatPacket(group, p, count / every, name, range, offset)
  }
  add('pressure vault', pressureSection)
  add('terraces', terraces)
  add('orchard', (p) => gardens(p, trees.tree), 1, 2.65)
  add('crossing', crossing, 3, Infinity, 0.197)
  const { geo, map } = trees.bake()
  const foliage = bentMaterial(map)
  skins.add(foliage)
  skins.add(mat)
  repeatGeometry(group, geo, foliage, count, 'canopy', 2.65)
  const forward = tram(1),
    reverse = tram(-1)
  root.add(group, forward, reverse)
  root.traverse((o) => {
    if (!(o instanceof T.InstancedMesh)) return
    const glow = o.material === lights
    if (o.material !== foliage) o.material = mat
    const { position, normal, color } = o.geometry.attributes
    const surface = new T.Float32BufferAttribute(
      new Float32Array(position.count * 4),
      4,
    )
    o.geometry.setAttribute('surface', surface)
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      const a = x / homeRadius,
        c = Math.cos(a),
        s = Math.sin(a)
      const nx = normal.getX(i),
        ny = normal.getY(i),
        nz = normal.getZ(i)
      surface.setXYZW(i, x, y, -z, Number(glow))
      position.setXYZ(i, (homeRadius + z) * s, y, (homeRadius + z) * c)
      normal.setXYZ(i, nx * c + nz * s, ny, nz * c - nx * s)
      if (!glow) {
        const top = Math.max(0, -nz)
        const wall = Math.max(0, -ny * Math.sign(y))
        const v =
          (0.37 + 0.65 * top + 0.52 * wall + 0.11 * nx) *
          (1 - 0.29 * Math.min(1, Math.abs(y) / 88))
        color.setXYZ(
          i,
          color.getX(i) * v,
          color.getY(i) * v * 1.04,
          color.getZ(i) * v * 1.12,
        )
      }
    }
  })
  // Longest possible view grazing the ceiling, including the full axial
  // width and a 5 m shell allowance. Rear cells beyond it are occluded.
  const horizon = Math.hypot(
    2 * Math.sqrt((homeRadius + 5) ** 2 - 4445 ** 2),
    310,
  )
  const layers = [group, forward, reverse].map((frame) => ({
    frame,
    show: packetVisibility(frame, horizon),
  }))
  return {
    group: root,
    update(view: Visibility, vp: T.Matrix4, angle: number, time: number) {
      group.rotation.y = angle
      forward.rotation.y = angle + (38 + 13 * time) / homeRadius
      reverse.rotation.y = angle + (157 - 13 * time) / homeRadius
      for (const layer of layers) layer.show(view, vp)
    },
    dispose() {
      root.removeFromParent()
      for (const material of [mat, foliage]) {
        skins.delete(material)
        material.dispose()
      }
      map.dispose()
      root.traverse((o) => {
        if (o instanceof T.InstancedMesh) {
          o.geometry.dispose()
          o.dispose()
        }
      })
    },
  }
}
