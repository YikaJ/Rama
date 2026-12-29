import * as T from 'three'
import { asset as resource } from '../scene/paths'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { vec, grainMap } from './fabric'

// Bind both performers to one immutable suit mesh. The source is a CC0
// 24-joint skin. Work in metres, centred between the hip sockets, facing -Z.
export async function loadSuit() {
  const asset = await new GLTFLoader().loadAsync(resource('/characters/maintenance-eva.glb'))
  asset.scene.updateMatrixWorld(true)
  const original = asset.scene.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh<
    T.BufferGeometry,
    T.MeshStandardMaterial
  >
  const wide = asset.parser.json.asset.extras?.wideIndices
  return prepareRig(
    original,
    wide === undefined ? undefined : await asset.parser.getDependency('accessor', wide),
  )
}
export function prepareRig(
  original: T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>,
  wide?: T.BufferAttribute,
) {
  const names = original.skeleton.bones.map((b) => b.name)
  const parent = original.skeleton.bones.map((b) => names.indexOf(b.parent!.name))
  const rest = original.skeleton.bones.map((b) =>
    b
      .getWorldPosition(vec())
      .sub(vec(0, 0.946, 0))
      .multiply(vec(-1, 1, -1)),
  )
  const geometry = original.geometry.clone()
  geometry.rotateY(Math.PI).translate(0.000756, -0.946, 0.098899)
  const { position: P, skinWeight: weights, skinIndex: ids } = geometry.attributes
  const src = geometry.index!
  // The supplied scan has fixed mittens and very short upper arms.
  // Take the sleeves off at the shoulder seam. The rest of the shell,
  // helmet and boot soles keep the original skin, textures and skeleton.
  const cut = new Uint8Array(P.count)
  const chest = names.indexOf('Spine01')
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      ax = Math.abs(x),
      y = P.getY(i),
      z = P.getZ(i)
    const arm = (ax > 0.301 && y > -0.11) || (ax > 0.221 && y > 0.11 && y < 0.606 && z < 0.22)
    if (arm) {
      const boundary = y < 0.33 ? 0.255 + 0.72 * (0.33 - y) : 0.255
      if (ax > boundary || ax > 0.32) cut[i] = 1
      if (y >= 0.25 && ax > 0.222) {
        const blend = T.MathUtils.smoothstep(ax, 0.222, boundary)
        P.setXYZ(
          i,
          x * (1 - 0.26 * blend),
          y * (1 - blend) + 0.433 * blend,
          z * (1 - blend) + 0.036 * blend,
        )
      }
    }
    if (z > 0.24 && y > 0.127 && y < 0.709 && ax < 0.226) {
      ids.setXYZW(i, chest, 0, 0, 0)
      weights.setXYZW(i, 1, 0, 0, 0)
    }
    for (let j = 0; j < 4; j++) {
      const b = ids.getComponent(i, j)
      if (/Arm|Hand/.test(names[b])) ids.setComponent(i, j, chest)
    }
  }
  const trim = (src: T.BufferAttribute) => {
    const suit: number[] = []
    for (let i = 0; i < src.count; i += 3) {
      const a = src.getX(i),
        b = src.getX(i + 1),
        c = src.getX(i + 2)
      if (cut[a] || cut[b] || cut[c]) continue
      suit.push(a, b, c)
    }
    return suit
  }
  geometry.setIndex(trim(src))
  geometry.computeBoundingSphere()
  const distant = new T.BufferGeometry()
  for (const [key, attr] of Object.entries(geometry.attributes)) distant.setAttribute(key, attr)
  distant.setIndex(wide ? trim(wide) : geometry.index)
  distant.boundingSphere = geometry.boundingSphere
  const base = original.material
  for (const t of [base.map, base.roughnessMap, base.normalMap]) if (t) t.anisotropy = 4
  function makeMaterial(white: boolean) {
    const material = base.clone()
    material.side = T.FrontSide
    material.normalScale.setScalar(1.12)
    material.onBeforeCompile = (shader) => {
      shader.uniforms.grime = { value: grainMap() }
      const varying = 'varying vec3 workPoint;\n'
      shader.vertexShader =
        varying +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nworkPoint=position;',
        )
      shader.fragmentShader =
        varying +
        'uniform sampler2D grime;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        vec3 w=workPoint;
        float baseValue=dot(diffuseColor.rgb,vec3(.30,.52,.18));
        float orange=smoothstep(.089,.29,diffuseColor.r-diffuseColor.g);
        float pack=smoothstep(.191,.254,w.z)*(1.-smoothstep(.218,.261,abs(w.x)))*smoothstep(.084,.169,w.y)*(1.-smoothstep(.64,.718,w.y));
        float visor=smoothstep(.59,.68,w.y)*smoothstep(.034,.115,-w.z)*smoothstep(.048,.14,diffuseColor.r-diffuseColor.b);
        float cloth=smoothstep(.095,.51,baseValue);
        vec2 tc=vec2(w.x+.29*w.z,w.y-.48*w.z);
        vec3 pore=texture2D(grime,tc*1.95).rgb;
        vec3 soil=texture2D(grime,tc*.059).rgb;
        float abrasion=smoothstep(.69,.85,.21*pore.r+.79*soil.x);
        vec3 dye=${white ? 'vec3(.89,.893,.875)' : 'vec3(.052,.137,.158)'};
        vec3 topcoat=${white ? 'vec3(.64,.62,.563)' : 'vec3(.756,.213,.036)'};
        vec3 textile=vec3(baseValue)*mix(vec3(.74,.776,.78),dye,cloth);
        vec3 paint=mix(textile,topcoat*baseValue,pack*cloth);
        paint=mix(paint,vec3(.19,.157,.091)*(.78+soil.r*.29),orange*.88);
        paint=mix(paint,vec3(.111,.063,.016),visor);
        diffuseColor.rgb=paint*(.86+.19*pore.b-.25*abrasion);
      `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(clamp(roughnessFactor*.73+.165+(pore.g-.5)*.17,.2,.94),.105,visor);
      `,
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `
        #include <metalnessmap_fragment>
        metalnessFactor=mix(clamp(metalnessFactor+.13*pack,.02,.89),.92,visor);
      `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        if(visor>.002){
          vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float limb=dot(ray,normalize(vec3(.259,.402,-.81)))-.017;
          vec3 shade=vec3(.009,.028,.066)*smoothstep(.001,.226,limb)*(.46+.58*soil.r);
          shade+=vec3(.053,.206,.411)*exp(-abs(limb)*56.);
          float reflection=dot(ray,normalize(vec3(-.26,.443,-.84)));
          shade+=vec3(.33,.158,.036)*smoothstep(.773,.98,reflection);
          outgoingLight+=shade*visor;
        }
        #include <opaque_fragment>
      `,
          )
    }
    material.customProgramCacheKey = () => (white ? 'eva-zhu' : 'eva-partner')
    return material
  }
  return { rest, names, parent, geometry, distant, makeMaterial }
}
export type SuitSource = ReturnType<typeof prepareRig>

export function rigSuit(source: SuitSource, white: boolean) {
  const { rest, names, parent } = source
  const mesh = new T.SkinnedMesh(source.geometry, source.makeMaterial(white))
  mesh.name = white ? '祝影 · 压力服' : '搭档 · 压力服'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  const bones = names.map((name, i) => {
    const b = new T.Bone()
    b.name = name
    b.position.copy(rest[i])
    if (parent[i] >= 0) b.position.sub(rest[parent[i]])
    return b
  })
  for (const [i, id] of parent.entries()) (id < 0 ? mesh : bones[id]).add(bones[i])
  mesh.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  const bone = (name: string) => bones[names.indexOf(name)]
  const head = bone('Head')
  // Calibrate the skinned source once, not per animation frame. The compact
  // auto-rig has short upper arms; tailor its bind lengths to the EVA cuffs.
  function chain(side: string, leg: boolean) {
    const first = bone(side + (leg ? 'UpLeg' : 'Arm'))
    const second = bone(side + (leg ? 'Leg' : 'ForeArm'))
    const end = bone(side + (leg ? 'Foot' : 'Hand'))
    const sign = side === 'Left' ? -1 : 1
    const upper = leg ? 0.438 : 0.335,
      lower = leg ? 0.438 : 0.317
    const origin = leg ? vec(sign * 0.123, -0.021, 0.015) : vec(sign * 0.239, 0.459, 0)
    first.position.copy(origin).sub(rest[names.indexOf(first.parent!.name)])
    const ab = second.position.clone().normalize(),
      bc = end.position.clone().normalize()
    second.position.setLength(upper)
    end.position.setLength(lower)
    const dir = vec(),
      a = new T.Quaternion(),
      b = new T.Quaternion(),
      c = new T.Quaternion()
    function apply(joint: T.Vector3, tip: T.Vector3, rotation: T.Quaternion, pivot = origin) {
      if (!leg) first.position.copy(pivot).sub(rest[parent[names.indexOf(first.name)]])
      a.setFromUnitVectors(ab, dir.subVectors(joint, pivot).normalize())
      b.setFromUnitVectors(bc, dir.subVectors(tip, joint).normalize())
      first.quaternion.copy(a)
      second.quaternion.copy(c.copy(a).invert()).multiply(b)
      end.quaternion.copy(c.copy(b).invert()).multiply(rotation)
    }
    return apply
  }
  const arms = ['Left', 'Right'].map((s) => chain(s, false)),
    legs = ['Left', 'Right'].map((s) => chain(s, true))
  return {
    mesh,
    head,
    arms,
    legs,
    setBody(visible: boolean, wide: boolean) {
      mesh.geometry = wide ? source.distant : source.geometry
      mesh.visible = visible
    },
  }
}
