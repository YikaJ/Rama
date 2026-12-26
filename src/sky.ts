import * as T from 'three'

// Pre-render the distant orbital horizon once, without mixing astronomical
// distances into the station's depth buffer.
export function sky(renderer: T.WebGLRenderer) {
  let seed = 13272
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const noise = new T.DataTexture(
    Uint8Array.from({ length: 512 ** 2 }, () => rand() * 256),
    512,
    512,
    T.RedFormat,
  )
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.needsUpdate = true
  const target = new T.WebGLRenderTarget(2560, 1600, { depthBuffer: false })
  target.texture.colorSpace = T.SRGBColorSpace
  const material = new T.ShaderMaterial({
    uniforms: { noiseMap: { value: noise } },
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D noiseMap;
      float n(vec2 p){return texture2D(noiseMap,p/512.).r;}
      float fbm(vec2 p){
        float a=.5,s=0.;
        for(int i=0;i<8;i++){s+=a*n(p);a*=.53;p=mat2(1.64,1.24,-1.24,1.64)*p;}
        return s;
      }
      void main(){
        vec2 uv=(v-.5)*vec2(1.6,1.);
        vec2 q=uv-vec2(.88,-1.53);
        float radius=1.64;
        float d=length(q)-radius;
        vec2 sun=uv-vec2(.573,.106);
        float l=length(sun);
        float hash=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        vec3 col=vec3(.004,.007,.013)*(.4+fbm(uv*4.)*.7);
        col+=vec3(.35,.55,.75)*pow(n(gl_FragCoord.xy+floor(gl_FragCoord.xy/512.)*78.),1100.)*.18*smoothstep(.12,.8,hash);
        col*=1.-smoothstep(.2,.98,hash)*.08;
        float illum=.10+.9*smoothstep(-.76,.68,uv.x);
        if(d<0.){
          vec3 norm=vec3(q,sqrt(max(0.,radius*radius-dot(q,q))))/radius;
          vec2 p=vec2(atan(q.x,q.y)*30.,norm.z*22.);
          vec2 w=p+vec2(fbm(p*1.26),fbm(p+3.8))*2.45;
          float cloud=fbm(w*3.1)*.78+.22*fbm(p*42.);
          float storm=smoothstep(.42,.79,cloud)*(.46+.54*n(p*170.));
          vec3 sea=mix(vec3(.009,.025,.048),vec3(.12,.21,.29),smoothstep(.42,.73,fbm(p*1.5)));
          col=mix(sea,vec3(.59,.74,.86),storm)*illum*exp(d*3.4);
          col+=vec3(.025,.113,.25)*exp(13.*d)*illum;
          col*=.46;
        } else {
          col+=vec3(.014,.057,.12)*exp(-23.*d)*illum;
        }
        col+=vec3(.2,.52,.89)*exp(-abs(d)*117.)*illum;
        col+=vec3(.42,.69,.95)*exp(-abs(d)*620.)*illum;
        col+=vec3(1.,.73,.44)*(.23*exp(-l*10.)+.48*exp(-l*46.)+1.9*exp(-l*118.));
        col+=vec3(.7,.71,.68)*exp(-abs(sun.y)*780.-abs(sun.x)*12.)*.38;
        col=max(col,vec3(.0));
        col+=(hash-.5)*.025*smoothstep(0.,.15,col.r);
        gl_FragColor=vec4(col,1.);
      }`,
  })
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  renderer.setRenderTarget(target)
  renderer.render(screen, new T.Camera())
  renderer.setRenderTarget(null)
  noise.dispose()
  screen.geometry.dispose()
  material.dispose()
  return target.texture
}
