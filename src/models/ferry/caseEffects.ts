import * as T from 'three'
import { random } from '../structure'

// A pair of short, directional jets. Particle centres follow the vents in
// case-local space; the expanding quads face the lens. No per-frame buffers.
export function ventMist(spacing: number, y: number, z: number) {
  const geo = new T.InstancedBufferGeometry()
  const plane = new T.PlaneGeometry(1, 1)
  geo.index = plane.index
  geo.setAttribute('position', plane.attributes.position)
  geo.setAttribute('uv', plane.attributes.uv)
  const stream: number[] = [],
    rand = random(407)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 52; i++)
      stream.push(side, 0.99 * Math.pow(i / 52, 1.16), rand(), rand())
  }
  geo.setAttribute(
    'jet',
    new T.InstancedBufferAttribute(new Float32Array(stream), 4),
  )
  geo.instanceCount = stream.length / 4
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      age: { value: -1 },
      outlet: { value: new T.Vector3(spacing, y, z) },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 jet;
      uniform float age;
      uniform vec3 outlet;
      varying vec2 p;
      varying vec2 cloud;
      varying float opacity;
      void main(){
        float lived=age-jet.y;
        float life=.61+.3*jet.w;
        float u=clamp(lived/life,0.,1.);
        float flow=exp(-2.6*jet.y);
        float travel=(1.-exp(-3.7*u))*(.14+.30*flow)*(.61+.54*jet.z);
        vec3 center=vec3(outlet.x*jet.x,outlet.y,outlet.z);
        center.z+=travel;
        center.x+=jet.x*(.095*travel+u*(jet.w-.5)*.41);
        center.y+=.42*travel+.32*u*u+(jet.z-.5)*u*.64;
        float width=.06+u*(.41+jet.z*.35);
        float spin=jet.w*6.28+u*2.;
        p=uv-.5;
        cloud=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*p+jet.z*6.;
        opacity=smoothstep(0.,.016,lived)*(1.-smoothstep(.05,1.,u))*(.18+.82*flow);
        vec4 v=modelViewMatrix*vec4(center,1.);
        v.xy+=position.xy*width;
        gl_Position=projectionMatrix*v;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 p;
      varying vec2 cloud;
      varying float opacity;
      float hash(vec2 a){return fract(sin(dot(a,vec2(12.3,43.2)))*4375.13);}
      float noise(vec2 q){
        vec2 i=floor(q), f=fract(q);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      void main(){
        #include <logdepthbuf_fragment>
        float grit=.32+noise(7.*cloud)*.65+noise(15.*cloud)*.28;
        float soft=1.-smoothstep(.015,.49,length(p));
        gl_FragColor=vec4(vec3(.73,.89,1.03),.37*soft*grit*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  material.userData.ownedMaterial = true
  const mist = new T.Mesh(geo, material)
  mist.name = 'equalization mist'
  mist.frustumCulled = false
  mist.visible = false
  mist.renderOrder = 4
  return mist
}

// A depth-tested contour follows each independently moving piece. Thin
// film on the lid only, so an open crate never covers the fruit with a HUD.
export function focusRim(w: number, h: number, d: number, hollow = false) {
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      intensity: { value: 0 },
      colour: { value: new T.Color(0x87e5fa) },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec2 v;
      uniform vec3 colour;
      uniform float intensity;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 e=min(v,1.-v)/max(fwidth(v),vec2(.00001));
        float d=min(e.x,e.y);
        float edge=1.-smoothstep(.65,2.45,d);
        float a=.18+.34*exp(-d*.19)+edge*.94;
        gl_FragColor=vec4(colour*1.55,a*intensity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  m.userData.ownedMaterial = true
  const geo = new T.BoxGeometry(w + 0.008, h + 0.008, d + 0.008)
  if (hollow) {
    // Remove the Y faces. A closed proxy would tint the open tray.
    const indices = Array.from(geo.index!.array)
    geo.setIndex([...indices.slice(0, 12), ...indices.slice(24)])
  }
  const shell = new T.Mesh(geo, m)
  shell.name = 'case contour'
  shell.visible = false
  shell.renderOrder = 3
  return shell
}
