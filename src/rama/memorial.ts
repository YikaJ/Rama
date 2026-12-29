import * as T from 'three'
import { Batch, canvas } from './kit'
import { groundAt } from './grade'
import { memorialGrid, memorials, random, tau } from './plan'
import { parkMaps } from './ground'
import { inscriptions } from './inscriptions'

// Millimetre-scale cuts in the surface use the same normals and incident
// light as the marble. One red-channel atlas holds the whole register.
let relief: T.DataTexture | undefined
function engravings() {
  if (relief) return relief
  const w = 304,
    h = 402
  const c = canvas(w * 10, h * 10)
  c.fillStyle = 'white'
  c.strokeStyle = 'white'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  inscriptions.forEach(({ name, team, line }, i) => {
    c.save()
    c.translate(w * ((i % 10) + 0.5), h * Math.floor(i / 10))
    c.font = '600 34px "Songti SC","STSong",serif'
    c.fillText([...name].join(' '), 0, 142, w * 0.8)
    c.fillRect(-15, 179, 30, 1.25)
    c.font = '500 15px "Songti SC",serif'
    c.fillText([...team].join(' '), 0, 208)
    c.font = '16px "Kaiti SC","Songti SC",serif'
    if (line) c.fillText(line, 0, 272)
    c.font = '13px Georgia,serif'
    c.fillText('R A M A    ·    ' + String(i + 1).padStart(3, '0'), 0, 359)
    c.restore()
  })
  const rgba = c.getImageData(0, 0, c.canvas.width, c.canvas.height).data
  const height = new Uint8Array(w * h * 100)
  for (let i = 0; i < height.length; i++) height[i] = rgba[4 * i + 3]
  relief = new T.DataTexture(height, w * 10, h * 10, T.RedFormat)
  relief.generateMipmaps = true
  relief.minFilter = T.LinearMipmapLinearFilter
  relief.magFilter = T.LinearFilter
  relief.anisotropy = 4
  relief.needsUpdate = true
  c.canvas.width = c.canvas.height = 1
  return relief
}

// A continuous cut from each slab, with the stone returning over the
// bevels. The surface is honed on the face and split along the side edges.
function limestone() {
  const { marble, stria, pits } = parkMaps()
  const mat = new T.MeshStandardMaterial({ color: 0xfffcf4, roughness: 0.65 })
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      bedrock: { value: marble },
      fissures: { value: stria },
      poreNormal: { value: pits },
      cuts: { value: engravings() },
    })
    const varying = 'varying vec3 slab,face;varying vec2 tablet; varying float slabId;\n'
    s.vertexShader =
      varying +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      slab=position;
      face=normal;
      slabId=float(gl_InstanceID);
      tablet=vec2(mod(slabId,10.),floor(slabId/10.));
    `,
      )
    s.fragmentShader =
      varying +
      `
      uniform sampler2D bedrock,fissures,poreNormal,cuts;
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 p=slab.xy+slab.z*vec2(.72,.31);
      vec2 uvRock=mat2(.79,.613,-.613,.79)*p*.544+fract(slabId*vec2(.692,.417));
      vec3 raw=texture2D(bedrock,uvRock).rgb;
      vec3 broken=texture2D(fissures,uvRock).rgb*2.-1.;
      vec3 pores=texture2D(poreNormal,uvRock*2.8).rgb*2.-1.;
      float damp=1.-smoothstep(.01,.159,slab.y+.132*(raw.g-.32)+pores.x*.018);
      float roughEdge=1.-smoothstep(.92,.999,abs(face.z));
      float pattern=luminance(raw);
      float detail=dot(pores.xy,pores.xy);
      float patina=smoothstep(.015,.51,pattern);
      float stone=.68+pattern*.38+.11*patina-min(.26,detail*.32);
      vec2 page=vec2(slab.x/.498+.5,(.84-slab.y)/.697);
      vec2 uvText=(tablet+clamp(page,.001,.999))*.1;
      float letterFace=step(0.,min(page.y,1.-page.y))*step(.999,face.z);
      float text=texture2D(cuts,uvText).r*letterFace;
      vec2 delta=vec2(.00032,.00025);
      vec2 channel=vec2(texture2D(cuts,uvText+vec2(delta.x,0.)).r-text,text-texture2D(cuts,uvText+vec2(0.,delta.y)).r)*letterFace;
      float groove=length(slab.xy-vec2(0.,.746));
      float band=1.-smoothstep(.0009,.0014+fwidth(groove),abs(groove-.065));
      float rim=1.-smoothstep(.0007,.0015+fwidth(groove),abs(groove-.061));
      float engraving=max(text,(.7*band+.23*rim)*letterFace*min(1.,.0028/max(.00001,fwidth(groove))));
      diffuseColor.rgb*=stone*mix(vec3(1.),vec3(.47,.432,.29),damp)*mix(vec3(1.),vec3(.035,.044,.056),pow(engraving,.715));
      diffuseColor.rgb*=1.-.18*roughEdge-.063*(1.-smoothstep(.08,.52,slab.y));
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 detailNormal=vec3(pores.xy*.186+broken.xy*(.097+.5*roughEdge+.125*damp)+channel*.97,0.);
      normal=normalize(normal+mat3(viewMatrix)*detailNormal);
    `,
        )
  }
  return mat
}
export function memorial(root: T.Group, level = false) {
  const { halfWidth: x, halfDepth: z, height: y } = memorialGrid
  const edge = 0.005,
    w = x - edge
  const profile = new T.Shape()
  profile.moveTo(-w, -0.114)
  profile.lineTo(w, -0.114)
  profile.lineTo(w, y - 0.077)
  profile.quadraticCurveTo(w, y - 0.067, w - 0.009, y - 0.061)
  profile.bezierCurveTo(w * 0.58, y + 0.014, -w * 0.58, y + 0.014, -w + 0.009, y - 0.061)
  profile.quadraticCurveTo(-w, y - 0.067, -w, y - 0.077)
  profile.closePath()
  const geo = new T.ExtrudeGeometry(profile, {
    depth: 2 * (z - edge),
    bevelThickness: edge,
    bevelSize: edge,
    bevelSegments: 2,
    curveSegments: 9,
  })
  geo.translate(0, 0, -z + edge)
  const stones = new Batch(geo, limestone())
  // Four faceted leaves of metal let the axial light catch one edge.
  const vertices: number[] = []
  const xy = (i: number) => {
    const a = (i * tau) / 8
    return [Math.sin(a) * (i % 2 ? 0.012 : 0.043), Math.cos(a) * (i % 2 ? 0.012 : 0.056)]
  }
  for (let i = 0; i < 8; i++) vertices.push(0, 0, 0.011, ...xy(i + 1), -0.0007, ...xy(i), -0.0007)
  const emblem = new T.BufferGeometry()
  emblem.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  emblem.computeVertexNormals()
  const bronze = new T.MeshStandardMaterial({ metalness: 0.71, roughness: 0.397 })
  const stars = new Batch(emblem, bronze)
  const r = random(71)
  const silver = new T.Color()
  for (const marker of memorials) {
    const { x: cx, z: cz } = marker
    const ground = level ? 0 : groundAt(cx, cz)
    const height = 0.992 + 0.017 * r(),
      yaw = (r() - 0.5) * 0.032
    const wear = 0.89 + 0.1 * r()
    silver.setRGB(wear * 1.04, wear * 1.035, wear * (0.979 + r() * 0.094))
    stones.add(cx, ground, cz, 1, height, 1, silver, yaw)
    stars.add(
      cx + z * Math.sin(yaw),
      ground + 0.746 * height,
      cz + z * Math.cos(yaw),
      1,
      height,
      1,
      0xd8ae70,
      yaw,
    )
  }
  stones.build(root, true)
  stars.build(root).receiveShadow = true
}
