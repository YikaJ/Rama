import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { grainMap } from './grain'
import { filmAmount, filmColor, lensLight } from '../lighting/filmColor'
import { createEngine, type TargetLayout } from './engine'
import { resolveGLSL } from './resolve'
import { preparePrograms, warmupPass, waitForUploads } from './passes'
import { frameSlice } from '../scene/residency'

export function createSceneRenderer(canvas: HTMLCanvasElement) {
  const engine = createEngine(canvas)
  const post = film(engine.renderer)
  engine.attach(post.resize)
  return {
    engine,
    renderer: engine.renderer,
    post,
    dispose() {
      post.dispose()
      engine.dispose()
    },
  }
}

export function reflections(renderer: T.WebGLRenderer) {
  const room = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  room.background = new T.Color(0x050c12)
  const a = new T.MeshBasicMaterial({ color: new T.Color(7.2, 5.1, 2.8) })
  const b = new T.MeshBasicMaterial({ color: new T.Color(0.8, 2.4, 5.8) })
  const c = new T.BoxGeometry()
  for (let i = 0; i < 24; i++) {
    const o = new T.Mesh(c, i < 7 ? a : b)
    const yaw = i * 0.12 - 0.38
    o.position.set(4 * Math.sin(yaw), 0.92 + 0.48 * Math.sin(yaw), -4 * Math.cos(yaw))
    o.scale.set(0.18, i % 3 ? 0.25 : 1.53, 0.08)
    o.rotation.y = -yaw
    room.add(o)
  }
  const texture = pmrem.fromScene(room, 0.027).texture
  pmrem.dispose()
  room.dispose()
  return texture
}
export type Optics = {
  daylight: number
  focus: number
  dof: number
  mask: number
  black: number
  flash: number
  blur: number
  exposure: number
  scan: number
  lampPower: number
  lampX: number
  lampY: number
  streak: number
}
export type DepthLayers = {
  distant: T.Object3D
  foreground: T.Object3D
  sky: T.Object3D
  near: number
  far: number
}

export type Develop = (
  hdr: T.WebGLRenderTarget,
  highlights: T.Texture,
  camera: T.PerspectiveCamera,
  time: number,
) => void
export function film(renderer: T.WebGLRenderer, develop?: Develop) {
  const float = renderer.extensions.has('EXT_color_buffer_float')
  const target = new T.WebGLRenderTarget(1, 1, {
    type: float ? T.HalfFloatType : T.UnsignedByteType,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const spread = new T.WebGLRenderTarget(1, 1, {
    type: target.texture.type,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  })
  const lens: Optics = {
    daylight: 0,
    focus: 1,
    dof: 0,
    mask: 0,
    black: 0,
    flash: 0,
    blur: 0,
    exposure: 1,
    scan: 0,
    lampPower: 0,
    lampX: 0,
    lampY: 0,
    streak: 0,
  }
  const u = {
    filmAmount: filmAmount(),
    gmUpscale: { value: false },
    coverageAA: { value: false },
    daylight: { value: 0 },
    sunView: { value: new T.Vector3() },
    scan: { value: 0 },
    lamp: { value: new T.Vector4() },
    src: { value: target.texture },
    light: { value: spread.texture },
    z: { value: target.depthTexture },
    grain: { value: grainMap() },
    texel: { value: new T.Vector2() },
    aspect: { value: 2.2 },
    planes: { value: new T.Vector2() },
    t: { value: 0 },
    focus: { value: 1 },
    dof: { value: 0 },
    helmet: { value: 0 },
    black: { value: 0 },
    flash: { value: 0 },
    blur: { value: 0 },
    exposure: { value: 1 },
  }
  const vertexShader = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
  const pre = new T.ShaderMaterial({
    uniforms: u,
    vertexShader,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
  uniform sampler2D src;uniform vec2 texel; varying vec2 v;
  vec4 extract(vec2 d){
    vec3 c=texture2D(src,v+d*texel).rgb;
    vec3 glow=smoothstep(.78,1.87,dot(c,vec3(.26,.55,.19)))*min(vec3(9.),c);
    return vec4(glow,luminance(c));
  }
  void main(){gl_FragColor=.25*(extract(vec2(-1.,1.))+extract(vec2(1.,-1.))+extract(vec2(-1.,-1.))+extract(vec2(1.,1.)));}`,
  })
  const post = new T.ShaderMaterial({
    uniforms: u,
    vertexShader,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
   uniform sampler2D src,light,z,grain;
   ${resolveGLSL}
   uniform bool coverageAA;
   uniform float daylight;
   uniform vec3 sunView;
   ${filmColor}
   ${lensLight}
   uniform vec2 planes;
   uniform vec4 lamp;
   uniform float scan,t,aspect,focus,dof,helmet,black,flash,blur,exposure;
   uniform vec2 texel;
   varying vec2 v;
   float luma(vec3 c){return dot(c,vec3(.26,.59,.15));}
   float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
   float fall(float d,float r){return exp(-d*d*r);}
   float localZ(vec2 xy){
     float d=texture2D(z,xy).x;
     return planes.x*planes.y/mix(planes.y,planes.x,d);
   }
   float recess(vec2 delta,float mid,float span){
     float h1=mid-localZ(v+delta),h2=mid-localZ(v-delta);
     float both=abs(h1+h2);
     float grad=abs(h1-h2);
     float h=max(h1,h2);
     return smoothstep(span*.03,span*.47,h)*(1.-smoothstep(span,span*3.4,h))*smoothstep(.01,.51,both/(grad+.0001));
   }
   void main(){
    vec2 q=v-.5;
    vec2 xy=q*vec2(1.94,1.47);
    float radius=length(xy);
    vec2 uv=v+helmet*q*.009*dot(xy,xy);
    float depth=localZ(uv);
    float coc=clamp(abs(1.-focus/max(.04,depth))*.98,0.,1.);
    float aperture=min(18.,(dof*coc+blur+helmet*pow(radius,6.)*.42)*clamp(.00169/texel.y,.56,1.91));
    float hash=noise(gl_FragCoord.xy);
    vec3 c=gmResolve(src,uv,texel).rgb;
    if(aperture>.79){
      // A soft disc of confusion. Explicit mip selection keeps the specular
      // bokeh stable on a pan. Foreground taps cannot wash over a sharp rim.
      vec2 dir=vec2(.9397,.34202);
      vec3 disc=vec3(0.);
      float weight=.0;
      float mip=clamp(log2(max(1.,aperture*.53)),0.,3.9);
      for(int i=0;i<9;i++){
        dir=mat2(-.737,.676,-.676,-.737)*dir;
        vec2 tap=uv+dir*texel*(sqrt((float(i)+.625)/9.)*aperture);
        vec3 radiance=textureLod(src,tap,mip).rgb;
        float local=localZ(tap);
        float w=(.18+.82*smoothstep(.0,.21,abs(1.-focus/max(.05,local))))*(.95+.05*min(4.,luma(radiance)));
        weight+=w;disc+=w*radiance;
      }
      c=mix(c,disc/max(.001,weight),smoothstep(.62,1.46,aperture));
    }else if(!coverageAA){
      vec3 l=texture2D(src,uv-vec2(texel.x,0.)*.68).rgb;
      vec3 r=texture2D(src,uv+vec2(texel.x,0.)*.68).rgb;
      vec3 a=texture2D(src,uv-vec2(0.,texel.y)*.68).rgb;
      vec3 b=texture2D(src,uv+vec2(0.,texel.y)*.68).rgb;
      float x=abs(luma(l)-luma(r)),y=abs(luma(a)-luma(b));
      vec3 residual=c-.25*(l+r+a+b);
      float edge=smoothstep(.045,.47,(x+y)/(luma(c)+.19));
      c=mix(c,mix((l+r)*.5,(a+b)*.5,(x+.001)/(x+y+.002)),edge*.31);
      // Restore fine texture away from silhouettes, bounded in linear light.
      vec3 detail=clamp(residual,-.26*c,min(.34*c,vec3(.085)));
      c+=detail*(.31-.24*edge);
    }
    vec3 shine=textureLod(light,uv,0.).rgb*.116+textureLod(light,uv,2.).rgb*.114+textureLod(light,uv,4.).rgb*.116;
    vec2 dist=vec2(.012,0.);
    vec3 glare=textureLod(light,uv-dist,1.).rgb+textureLod(light,uv+dist,1.).rgb;
    if(depth<planes.y*.995){
      float span=clamp(depth*.044,.023,128.);
      float ao=0.;
      vec2 wh=vec2(1./aspect,1.)*clamp(span/depth,.015,.103);
      ao+=recess(wh*vec2(.37,.014),depth,span);
      ao+=recess(wh*vec2(.014,.37),depth,span);
      ao+=recess(wh*vec2(.64,.54),depth,span);
      ao+=recess(wh*vec2(-.64,.54),depth,span);
      ao+=recess(wh*vec2(.156,-.129),depth,span*.42);
      ao+=recess(wh*vec2(.136,.147),depth,span*.42);
      c*=max(.21,1.-ao*.142);
    }
    c+=(shine+glare*vec3(.016,.019,.025))*(1.-.54*daylight*filmAmount)*.76;
    if(filmAmount>0.){
      vec3 halo=textureLod(light,uv,4.72).rgb;
      c=gmDiffusion(c,halo,daylight);
      if(daylight>.0){
        float facing=dot(normalize(vec3(q.x*aspect,q.y,-1.)),sunView);
        c=gmDayAir(c,depth,planes.y,facing,daylight);
      }
    }
    if(lamp.z>.001){
       vec2 delta=(v-lamp.xy)*vec2(aspect,1.);
       float rr=length(delta);
       float bar=fall(delta.y,20960.)*exp(-abs(delta.x)*4.6);
       float glint=fall(rr,225.)*.64+fall(rr,28.)*.131+fall(rr,4.18)*.045;
       c+=vec3(.417,.746,1.22)*(bar*.42+glint)*lamp.z;
    }
    if(abs(lamp.w)>.02){
       vec2 trail=texel*vec2(-1.,.42)*lamp.w;
       c=.68*c+.105*textureLod(src,uv+trail,1.61).rgb+.13*textureLod(src,uv-2.*trail,1.83).rgb+.085*textureLod(src,uv-3.*trail,2.2).rgb;
    }
    float vignette=1.-.32*smoothstep(.28,1.35,radius);
    c*=vignette;
    if(helmet>.001){
      float rim=length(q*vec2(1.91,1.44));
      float value=smoothstep(.67,1.094,rim);
      vec3 glass=(.001+.013*texture2D(grain,uv*.32).r)*vec3(.32,.71,1.);
      c+=helmet*value*(glass+textureLod(light,vec2(1.)-uv,3.).rgb*.118);
      float reflection=fall(rim-1.038,7000.)*.3+fall(rim-1.077,1500.)*.128;
      c=mix(c,vec3(.001,.002,.004),helmet*smoothstep(1.044,1.131,rim));
      c+=vec3(.18,.31,.53)*reflection*helmet*(.3+hash)*(.62+.3*sin(uv.y*11.+t));
    }
    if(scan>.001){
       float hot=smoothstep(.18,.77,c.r-c.b)*smoothstep(.25,.67,c.r);
       vec3 slow=vec3(.308,.535,.746)*luma(c)*(.64+.18*v.y);
       c=mix(c,mix(slow,c*1.39,hot),scan);
    }
    float grey=luma(c);
    c=mix(vec3(grey),c,.904);
    c=max(c*mix(vec3(.81,.937,1.09),vec3(1.064,1.02,.957),smoothstep(.045,.65,grey)),0.);
    c+=flash*vec3(.64,.77,1.);
    gl_FragColor=vec4(c*exposure,1.);
    #include <tonemapping_fragment>
    gl_FragColor.rgb=gmPrint(gl_FragColor.rgb,daylight,scan);
    #include <colorspace_fragment>
    gl_FragColor.rgb=smoothstep(vec3(-.038,-.039,-.05),vec3(1.08,1.098,1.132),gl_FragColor.rgb)*.28+gl_FragColor.rgb*.72;
    gl_FragColor.rgb+=mix(.026,.012,filmAmount)*(noise(gl_FragCoord.xy+floor(t*24.)*vec2(3.124,6.321))-.5);
    gl_FragColor.rgb*=1.-black;
   }`,
  })
  const quad = new FullScreenQuad(pre)
  const sun = new T.Vector3(-0.326, 0.517, -1)
  function resize({ scene: [w, h], samples, upscale }: TargetLayout) {
    if (target.samples !== samples) {
      if (target.width === w && target.height === h) target.dispose()
      target.samples = samples
    }
    u.coverageAA.value = samples > 0
    u.gmUpscale.value = upscale
    target.setSize(w, h)
    spread.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    u.texel.value.set(1 / w, 1 / h)
    u.aspect.value = w / h
  }
  function draw(scene: T.Scene, camera: T.PerspectiveCamera, time: number, layers?: DepthLayers) {
    u.lamp.value.set(lens.lampX, lens.lampY, lens.lampPower, lens.streak)
    u.scan.value = lens.scan
    u.t.value = time
    u.black.value = lens.black
    u.helmet.value = lens.mask
    u.flash.value = lens.flash
    u.focus.value = lens.focus
    u.dof.value = lens.dof
    u.blur.value = lens.blur
    u.exposure.value = lens.exposure
    u.daylight.value = lens.daylight
    if (lens.daylight) {
      camera.updateMatrixWorld()
      u.sunView.value.copy(sun).transformDirection(camera.matrixWorldInverse)
    }
    u.planes.value.set(camera.near, camera.far)
    if (lens.black >= 1) {
      renderer.setRenderTarget(null)
      renderer.clear()
      return
    }
    // A story beat may select a different output more than once before
    // drawing. Choose storage only for the pipeline that actually runs.
    const mipmaps = !develop
    if (target.texture.generateMipmaps !== mipmaps) {
      target.dispose()
      target.texture.generateMipmaps = mipmaps
      target.texture.minFilter = mipmaps ? T.LinearMipmapLinearFilter : T.LinearFilter
    }
    renderer.setRenderTarget(target)
    if (layers?.distant.visible && layers.foreground.visible) {
      // The scene supplies its own optical distances. The same frame may
      // contain both a distant world and an object centimetres from the eye.
      const { distant, foreground, sky } = layers
      const { near, far } = camera
      const skyVisible = sky.visible,
        clear = renderer.autoClear
      const requested = renderer.shadowMap.needsUpdate
      try {
        foreground.visible = false
        camera.near = layers.near
        camera.far = layers.far
        camera.updateProjectionMatrix()
        renderer.shadowMap.needsUpdate = false
        renderer.render(scene, camera)
      } finally {
        camera.near = near
        camera.far = far
        camera.updateProjectionMatrix()
        foreground.visible = true
        renderer.shadowMap.needsUpdate = requested
      }
      try {
        distant.visible = sky.visible = false
        renderer.autoClear = false
        renderer.clearDepth()
        renderer.render(scene, camera)
      } finally {
        renderer.autoClear = clear
        distant.visible = true
        sky.visible = skyVisible
      }
    } else renderer.render(scene, camera)
    renderer.setRenderTarget(spread)
    quad.material = pre
    quad.render(renderer)
    if (develop) return develop(target, spread.texture, camera, time)
    renderer.setRenderTarget(null)
    quad.material = post
    quad.render(renderer)
  }
  return {
    lens,
    sun,
    draw,
    resize,
    amount: u.filmAmount,
    get width() {
      return target.width
    },
    get height() {
      return target.height
    },
    // Compile the views behind the player in the same linear HDR target.
    // A compile for the canvas instead would warm different programs.
    async prepare<V>(
      scene: T.Scene,
      camera: T.PerspectiveCamera,
      ...views: [] | [readonly V[], (view: V) => void]
    ) {
      await preparePrograms(renderer, scene, camera, target)
      if (!views.length) return
      const [angles, submit] = views
      const yieldFrame = frameSlice()
      const survey = warmupPass(renderer, 80, 48, { type: target.texture.type, samples: target.samples })
      try {
        for (const view of angles) {
          await yieldFrame(true)
          survey.draw(() => submit(view))
        }
        await waitForUploads(renderer)
      } finally {
        survey.dispose()
      }
    },
    warmup(width: number, height: number) {
      return warmupPass(renderer, width, height, { type: target.texture.type, samples: target.samples })
    },
    dispose() {
      target.dispose()
      spread.dispose()
      pre.dispose()
      post.dispose()
      quad.dispose()
    },
    output(fn?: Develop) {
      develop = fn
    },
  }
}
