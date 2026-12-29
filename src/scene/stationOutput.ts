import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { focusGradeShader } from '../models/ferry/focus'
import { filmAmount, filmColor } from '../lighting/filmColor'
import { resolveGLSL } from '../rendering/resolve'
import type { bridge } from '../walk'

// The city has many small sources of light. Extract them once at quarter
// resolution, use the mip chain for soft halos and combine tone mapping,
// edge smoothing and presentation in one pass. No extra full-size copies.
export function stationOutput() {
  const glow = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const uniforms = {
    filmAmount: filmAmount(),
    gmUpscale: { value: false },
    tDiffuse: { value: null as T.Texture | null },
    glow: { value: glow.texture },
    texel: { value: new T.Vector2() },
    bloom: { value: 1 },
    attention: { value: 0 },
    depthMap: { value: null as T.Texture | null },
    targets: { value: 0 },
    viewToDeck: { value: new T.Matrix4() },
    low: { value: Array.from({ length: 3 }, () => new T.Vector3()) },
    high: { value: Array.from({ length: 3 }, () => new T.Vector3()) },
    projectionScale: { value: new T.Vector2() },
    logFar: { value: 1 },
  }
  const vertexShader = `
    varying vec2 v;
    void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
  `
  const extract = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader,
    uniforms: { tDiffuse: uniforms.tDiffuse, texel: uniforms.texel },
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 texel;
      varying vec2 v;
      vec3 high(vec2 offset){
        vec3 c=texture2D(tDiffuse,v+texel*offset).rgb;
        float l=dot(c,vec3(.24,.66,.10));
        return min(c,vec3(8.))*smoothstep(.92,1.65,l);
      }
      void main(){
        vec3 c=high(vec2(-1.,1.))+high(vec2(1.,1.))+high(vec2(1.,-1.))+high(vec2(-1.,-1.));
        gl_FragColor=vec4(c*.25,1.);
      }`,
  })
  const compose = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader,
    uniforms,
    fragmentShader: `
      uniform sampler2D tDiffuse,glow,depthMap;
      ${filmColor}
      ${resolveGLSL}
      uniform vec2 texel,projectionScale;
      uniform int targets;
      uniform float attention,logFar;
      uniform vec3 low[3],high[3];
      uniform mat4 viewToDeck;
      uniform float bloom;
      varying vec2 v;
      vec3 sampleView(vec2 uv){
        float depth=exp2(texture2D(depthMap,uv).r*logFar)-1.;
        return vec3((2.*uv-1.)*projectionScale,-1.)*depth;
      }
      float surfaceAt(vec3 pos){
        vec3 p=(viewToDeck*vec4(pos,1.)).xyz;
        for(int i=0;i<3;i++){
          if(i>=targets)break;
          if(all(greaterThanEqual(p,low[i]))&&all(lessThanEqual(p,high[i])))return 2.;
        }
        return 0.;
      }
      ${focusGradeShader}
      float luma(vec3 c){return dot(c,vec3(.27,.62,.11));}
      void main(){
        vec3 c=gmResolve(tDiffuse,v,texel).rgb;
        vec2 d=texel*.65;
        vec3 l=texture2D(tDiffuse,v-vec2(d.x,0.)).rgb;
        vec3 r=texture2D(tDiffuse,v+vec2(d.x,0.)).rgb;
        vec3 t=texture2D(tDiffuse,v+vec2(0.,d.y)).rgb;
        vec3 b=texture2D(tDiffuse,v-vec2(0.,d.y)).rgb;
        vec2 contrast=abs(vec2(luma(l-r),luma(t-b)));
        float strength=.46*smoothstep(.035,.27,(contrast.x+contrast.y)/(.3+luma(c)));
        float axis=(contrast.y+.001)/(contrast.x+contrast.y+.002);
        c=mix(c,.5*mix(t+b,l+r,axis),strength);
        if(bloom>0.){
          vec3 halo=textureLod(glow,v,.6).rgb*.17+textureLod(glow,v,1.9).rgb*.21
            +textureLod(glow,v,3.7).rgb*.19;
          c+=halo*bloom;
        }
        if(attention>0.){
          vec3 p=sampleView(v);
          vec2 x=vec2(texel.x,0.), y=vec2(0.,texel.y);
          c=focusGrade(c,p,sampleView(v+x)-p,sampleView(v-x)-p,
            sampleView(v+y)-p,sampleView(v-y)-p,texel);
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        gl_FragColor.rgb=gmPrint(gl_FragColor.rgb,0.,attention);
        #include <colorspace_fragment>
      }`,
  })
  const quad = new FullScreenQuad(extract)
  return (
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.Camera,
    buffer: T.WebGLRenderTarget,
    lit: boolean,
    composited: boolean,
    field?: ReturnType<typeof bridge>['visual'],
  ) => {
    uniforms.attention.value = field?.amount ?? 0
    uniforms.depthMap.value = buffer.depthTexture
    if (field && field.amount > 0) {
      uniforms.viewToDeck.value.copy(field.viewToDeck)
      uniforms.logFar.value = Math.log2(1 + (camera as T.PerspectiveCamera).far)
      uniforms.projectionScale.value.set(
        1 / camera.projectionMatrix.elements[0],
        1 / camera.projectionMatrix.elements[5],
      )
      uniforms.targets.value = field.count
      uniforms.low.value = field.min
      uniforms.high.value = field.max
    }
    uniforms.tDiffuse.value = buffer.texture
    uniforms.gmUpscale.value =
      buffer.width !== renderer.domElement?.width || buffer.height !== renderer.domElement?.height
    uniforms.bloom.value = lit ? 1 : 0
    uniforms.texel.value.set(1 / buffer.width, 1 / buffer.height)
    if (!composited) {
      renderer.setRenderTarget(buffer)
      renderer.render(scene, camera)
    }
    if (lit) {
      glow.setSize(
        Math.max(1, Math.ceil(buffer.width / 4)),
        Math.max(1, Math.ceil(buffer.height / 4)),
      )
      renderer.setRenderTarget(glow)
      quad.material = extract
      quad.render(renderer)
    }
    renderer.setRenderTarget(null)
    quad.material = compose
    quad.render(renderer)
  }
}
