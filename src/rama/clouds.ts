import * as T from 'three'
import { length as axis, radius, random } from './plan'
import { mesh } from './kit'

// Condensation occupies two separate altitudes in the inhabited air.
// Billows shade their lower edges, and terminate before the pressure doors.
export function cloudBelts(root: T.Group) {
  const r = random(5261)
  const noise = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => 255 * r()),
    256,
    256,
    T.RedFormat,
  )
  noise.magFilter = T.LinearFilter
  noise.minFilter = T.LinearMipMapLinearFilter
  noise.generateMipmaps = true
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.needsUpdate = true
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { field: { value: noise }, color: {value:new T.Color()}, key: {value:new T.Vector3()} },
    vertexShader: `varying vec3 p;
    void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
      uniform sampler2D field;
      uniform vec3 color,key;
      varying vec3 p;
      float n(vec2 v){
        vec2 i=floor(v),f=fract(v);
        return texture2D(field,(i+f*f*(3.-2.*f)+.5)/256.).r;
      }
      float bank(vec2 v){
        mat2 turn=mat2(1.66,1.28,-1.28,1.66);
        float f=.479*n(v);v=turn*v;
        f+=.263*n(v);v=turn*v;
        f+=.145*n(v);v=turn*v;
        f+=.074*n(v);v=turn*v;
        return f+.039*n(v);
      }
      void main(){
        vec3 ray=p-cameraPosition;
        float d=length(ray);
        float h=12000.-length(p.xy-vec2(0.,12000.));
        vec2 q=vec2(atan(p.x,12000.-p.y)*3.81,p.z*.000166);
        q+=vec2(21.82,53.42)+h*vec2(.000169,.0000012);
        q.y+=.46*n(q*1.483);
        vec2 v=vec2(q.x*1.13,q.y*3.9);
        float w=bank(v);
        w+=.21*(bank(v*4.21)-.5);
        float alpha=smoothstep(.543,.789,w);
        alpha*=smoothstep(265.,3400.,d)*(1.-smoothstep(26900.,29990.,abs(p.z)));
        float l=bank(v+vec2(-.053,.16));
        vec3 lit=mix(vec3(.899,.929,.93),vec3(.28,.435,.566),smoothstep(.34,.83,l));
        float sun=max(0.,dot(ray/d,key));
        lit+=vec3(1.,.745,.51)*(.12+pow(sun,21.)*.61);
        gl_FragColor=vec4(lit*color,alpha*mix(.5,.39,smoothstep(1700.,2200.,h)));
        #include <colorspace_fragment>
      }`,
  })
  for (const h of [1470, 2240]) {
    const g = new T.CylinderGeometry(radius - h, radius - h, axis, 156, 1, true)
    g.rotateX(Math.PI / 2)
    mesh(root, g, material, 0, radius, 0)
  }
  return material.uniforms
}
