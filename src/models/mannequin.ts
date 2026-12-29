import * as T from 'three'
import { footing } from './footing'
import { stairMotion, type DeckTravel } from './stairMotion'
import { quay } from './structure'
import { asset } from '../scene/paths.ts'

// One reusable avatar. Keep the loader, mesh and animation buffers out of the
// workshop until someone actually starts walking. Source in characters/CREDITS.txt.
export function mannequin() {
  const root = new T.Group()
  const stairs = stairMotion()
  root.name = 'player'
  const materials: T.MeshStandardMaterial[] = []
  let loading: Promise<void> | undefined
  let mixer: T.AnimationMixer | undefined
  let soles: ReturnType<typeof footing> | undefined
  let clips:
    | {
        idle: T.AnimationAction
        walk: T.AnimationAction
        run: T.AnimationAction
      }
    | undefined
  let phase = 0,
    moving = 0,
    running = 0
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.05, 1.25),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
    }`,
      fragmentShader: `varying vec2 v;
    #include <logdepthbuf_pars_fragment>
    void main(){
    #include <logdepthbuf_fragment>
    gl_FragColor=vec4(0.,0.,0.,.67*(1.-smoothstep(.0,.5,length(v-.5))));
    }`,
    }),
  )
  shadow.position.y = 0.013
  shadow.rotation.x = -Math.PI / 2
  const load = async () => {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
    const { scene, animations } = await new GLTFLoader().loadAsync(
      asset('/characters/mannequin.glb'),
    )
    scene.scale.setScalar(quay.person / 1.784)
    // The armature was authored facing +Z. The game looks down -Z.
    scene.rotation.y = Math.PI
    scene.traverse((o) => {
      if (o instanceof T.SkinnedMesh) {
        const mat = o.material as T.MeshStandardMaterial
        mat.transparent = true
        mat.forceSinglePass = true
        materials.push(mat)
        o.receiveShadow = true
        o.frustumCulled = false
      }
    })
    soles = footing(scene, root)
    mixer = new T.AnimationMixer(scene)
    const action = (name: string) =>
      mixer!.clipAction(T.AnimationClip.findByName(animations, name)!).play()
    clips = {
      idle: action('Idle_Loop'),
      walk: action('Walk_Loop'),
      run: action('Sprint_Loop'),
    }
    clips.walk.paused = clips.run.paused = true
    root.add(scene, shadow)
    root.traverse((o) => o.layers.enable(1))
    update(0, 0)
  }
  function mount(parent: T.Group) {
    parent.add(root)
    phase = moving = running = 0
    stairs.reset()
    fade(1)
    if (mixer) update(0, 0)
    return (loading ??= load().catch((error) => {
      loading = undefined
      throw error
    }))
  }
  // Both locomotion clips start at left heel strike. Integrate phase from
  // distance travelled after collision resolution to avoid running at a wall.
  function update(dt: number, speed: number, travel?: DeckTravel) {
    if (!mixer || !soles || !clips) return
    const { idle, walk, run } = clips
    soles.reset()
    moving = T.MathUtils.damp(
      moving,
      T.MathUtils.smoothstep(speed, 0, 0.39),
      19,
      dt,
    )
    running = T.MathUtils.damp(
      running,
      T.MathUtils.smoothstep(speed, 1.84, 3.32),
      13,
      dt,
    )
    if (!travel) stairs.reset()
    const gait = travel
      ? stairs.sample(dt, root.position.x, root.position.z, travel)
      : null
    const flatCycle = T.MathUtils.lerp(1.34, 3.58, running)
    // At the fastest slider setting the flat-ground clip would lag the
    // alternating feet. One arm cycle follows two treads at every cadence.
    const length = gait
      ? T.MathUtils.lerp(flatCycle, 2 * gait.stride, gait.weight)
      : flatCycle
    phase = (phase + (dt * speed) / length) % 1
    if (gait) {
      const { index, weight, exterior } = gait
      if (weight > 0) {
        // The upper-body clip starts on the left heel strike. Match it to
        // the leg solver on ascent and descent without wrapping backwards.
        const yaw = root.rotation.y
        const forward = gait.flight && 'bottomX' in gait.flight ? -Math.sin(yaw) :
          exterior ? Math.sin(yaw) : (gait.flight ? -1 : 1)*Math.cos(yaw)
        const direction = forward < 0 ? -1 : 1
        const stepPhase = 0.25 + 0.5 * direction * index
        const sidePhase = 0.25 + 0.5 * gait.crossDirection * gait.crossIndex
        const error = sidePhase - stepPhase
        const delta =
          stepPhase + gait.crossBlend * (error - Math.round(error)) - phase
        phase = T.MathUtils.euclideanModulo(
          phase +
            T.MathUtils.clamp(
              (delta - Math.round(delta)) * weight,
              -dt * 1.8,
              dt * 1.8,
            ),
          1,
        )
      }
    }
    idle.setEffectiveWeight(1 - moving)
    walk.setEffectiveWeight(moving * (1 - running))
    run.setEffectiveWeight(moving * running)
    walk.time = phase * walk.getClip().duration
    run.time = phase * run.getClip().duration
    mixer.update(dt)
    if (gait) soles.plant(moving, gait)
  }
  function dispose() {
    if (!mixer) return
    mixer.stopAllAction()
    mixer.uncacheRoot(mixer.getRoot() as T.Object3D)
    const skeletons = new Set<T.Skeleton>()
    root.traverse((o) => {
      if (o instanceof T.SkinnedMesh) {
        o.geometry.dispose()
        skeletons.add(o.skeleton)
      }
    })
    skeletons.forEach((s) => s.dispose())
    materials.forEach((m) => m.dispose())
    materials.length = 0
    root.clear()
    root.removeFromParent()
    soles = clips = mixer = loading = undefined
  }
  function fade(opacity: number) {
    for (const mat of materials) mat.opacity = opacity
    root.visible = opacity > 0.001
  }
  return { root, shadow, mount, update, fade, dispose, ready: () => !!mixer }
}
export type Protagonist = ReturnType<typeof mannequin>
