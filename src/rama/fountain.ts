import { coping, basin, type BasinView } from './basin'
import * as T from 'three'
import { grainMap } from '../rendering/grain'
import { Batch, mesh, ring } from './kit'
import { finish } from './landscape'
import { fountainZ, tau, random } from './plan'

// The crown and the perimeter share the pressure signal from the story.
// Each drop and the stream it breaks away from use the same ballistic arc.
export function fountain(root: T.Group, view?: BasinView) {
  const marble = finish('limestone', 0xa39880),
    bronze = finish('metal', 0xe0b870),
    z = fountainZ
  const disk = (r: number, h: number, y: number, m: T.Material) => {
    const o = mesh(root, new T.CylinderGeometry(r, r, h, 112), m, 0, y, z)
    o.castShadow = o.receiveShadow = true
  }
  disk(10, 0.09, 0.035, marble)
  coping(root)
  const clockTime = { value: 0 },
    pressure = { value: 1 }
  const reflect = basin(root, clockTime, pressure)
  disk(0.91, 0.242, 0.478, bronze)
  disk(4.34, 0.096, 0.367, finish('metal', 0x344343))
  ring(root, 4.34, 0.31, 0.427, bronze, z)
  ring(root, 4.27, 0.17, 0.429, finish('metal', 0x455550), z)
  const r = random(140)
  const nozzles = new Batch(new T.CylinderGeometry(0.052, 0.086, 0.158, 12), bronze)
  const streams: number[] = [],
    particles: number[] = [],
    seeds: number[] = []
  const nozzlesInRing = (n: number, radius: number, head: number, out: number, width: number) => {
    for (let i = 0; i < n; i++) {
      const angle = (tau * (i + (radius < 2 ? 0.38 : 0))) / n
      const h = head * (1 + (r() - 0.5) * (head > 6 ? 0.14 : 0.048))
      const coords = [angle, radius, h, out]
      nozzles.add(
        radius * Math.sin(angle),
        0.497,
        z + radius * Math.cos(angle),
        width / 0.039,
        1,
        width / 0.039,
        0xc2b699,
        angle,
        0,
        0.11,
      )
      streams.push(...coords, width, r(), r(), r())
      for (let j = 0; j < (head > 6 ? 552 : 390); j++) {
        particles.push(...coords)
        seeds.push(r(), r() - 0.5, r() - 0.5, r())
      }
    }
  }
  nozzlesInRing(84, 4.17, 4.67, 3.23, 0.031)
  nozzlesInRing(21, 0.69, 9.56, 1.53, 0.048)
  nozzlesInRing(12, 0.36, 11.97, 0.98, 0.064)
  nozzlesInRing(6, 0.142, 13.36, 0.51, 0.072)
  nozzles.build(root, true)
  const uniforms = { timeSec: clockTime, pressure, px: { value: 0 }, froth: { value: grainMap() } }
  const ballistic = `
    uniform float timeSec,pressure,px;
    attribute vec4 outlet,seed;
    varying float alpha,illum;
    vec3 arc(float u,float dropout){
      float height=outlet.z;
      float seconds=sqrt(8.*height/9.81);
      float t=timeSec-u*seconds;
      float eddy=sin(t*7.+outlet.x*11.)+.55*sin(t*11.+outlet.x*7.)+.29*cos(t*27.+outlet.x*4.);
      float jet=pressure*(1.+eddy*.024);
      float scatter=dropout*seed.y*.31;
      float radius=outlet.y+jet*u*(outlet.w+scatter*3.);
      float y=.563+4.*u*(1.-u)*height*jet*(1.+scatter*.36)-.244*u;
      vec2 dir=vec2(sin(outlet.x),cos(outlet.x));
      vec2 breeze=vec2(.095*seconds,.021)*u*u+vec2(.018,.011)*u*eddy;
      vec2 xz=dir*radius+dir.yx*vec2(-1.,1.)*u*dropout*seed.z*.67+breeze;
      return vec3(xz.x,y,xz.y);
    }`
  // Only one draw call for the 123 continuous jets. Use rings normal to
  // each local tangent, so the stream never goes flat at the apex.
  const tube = new T.InstancedBufferGeometry()
  const source = new T.CylinderGeometry(1, 1, 1, 6, 32, true)
  tube.index = source.index
  tube.setAttribute('position', source.attributes.position)
  tube.setAttribute('uv', source.attributes.uv)
  const attributes = new T.InstancedInterleavedBuffer(new Float32Array(streams), 8)
  tube.setAttribute('outlet', new T.InterleavedBufferAttribute(attributes, 4, 0))
  tube.setAttribute('seed', new T.InterleavedBufferAttribute(attributes, 4, 4))
  tube.instanceCount = streams.length / 8
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader:
      ballistic +
      `
    varying vec2 pour;
    void main(){
      float u=uv.y;
      pour=vec2(uv.x+seed.z*7.,u);
      vec3 path=arc(u,0.);
      vec3 tangent=normalize(arc(u+.001,0.)-arc(u-.001,0.));
      vec3 across=vec3(cos(outlet.x),0.,-sin(outlet.x));
      vec3 normal=across*position.x+normalize(cross(across,tangent))*position.z;
      float ripple=sin(48.*u-timeSec*9.+31.*seed.y)*.186;
      vec3 p=path+normal*(seed.x*(.83+.68*u+ripple+.39*sin(3.14159*u)));
      vec4 eye=modelViewMatrix*vec4(p,1.);
      float rim=1.-abs(dot(normalMatrix*normal,normalize(eye.xyz)));
      illum=.78+.51*rim+.31*ripple+.33*seed.z;
      alpha=pressure*(.49-.27*u+.24*rim)*(1.-.82*smoothstep(.29,.68,u));
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `varying float alpha,illum;
    varying vec2 pour;
    uniform sampler2D froth;
    uniform float timeSec;
    void main(){
      vec2 n=texture2D(froth,pour*vec2(.032,.54)-vec2(.0,timeSec*.249)).rg;
      float w=smoothstep(.11,.79,n.x+.055)+.26;
      float spec=pow(max(0.,n.y*illum),7.)*.35;
      gl_FragColor=vec4(vec3(.74,1.05,1.18)*illum*w+spec,alpha*min(1.,w+.13));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const curtain = mesh(root, tube, material, 0, 0, z)
  const cloud = new T.BufferGeometry()
  cloud.setAttribute('position', new T.BufferAttribute(new Float32Array((3 * seeds.length) / 4), 3))
  cloud.setAttribute('outlet', new T.Float32BufferAttribute(particles, 4))
  cloud.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4))
  const spray = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader:
      ballistic +
      `
    varying vec2 elongation;
    void main(){
      float u=fract(timeSec*sqrt(1.22625/outlet.z)+seed.x);
      float mist=step(.909,seed.w);
      float splash=step(seed.w,.182);
      float disperse=.205+.314*abs(seed.z)+.884*mist;
      vec3 p=arc(u,disperse);
      // Short, independent secondary flights at the point of impact.
      if(splash>.5){
        u=fract(seed.x+timeSec*(1.65+seed.y));
        p=arc(1.,.31);
        p.y=.406+4.*u*(1.-u)*(.049+.51*abs(seed.z))*pressure;
        p.xz+=vec2(seed.y,seed.z)*1.31*u;
      }
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      float size=mix(.037+.049*seed.w,.25+.28*seed.z,mist);
      gl_PointSize=clamp(px*size/max(.15,-view.z),1.,46.);
      float vertical=abs(1.-2.*u);
      elongation=vec2(1.+vertical*1.84*(1.-mist)*(1.-splash),1.);
      float dim=1.-.42*smoothstep(7.,37.,-view.z);
      alpha=pressure*mix(.69,.047,mist)*max(splash,smoothstep(.13,.66,u))*dim;
      illum=.84+1.41*seed.w*seed.w+.64*mist;
    }`,
    fragmentShader: `varying float alpha,illum;
    varying vec2 elongation;
    void main(){
      float edge=1.-smoothstep(.04,.5,length((gl_PointCoord-.5)*elongation));
      gl_FragColor=vec4(vec3(1.14,1.27,1.32)*illum,alpha*edge);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const drops = new T.Points(cloud, spray)
  drops.position.z = z
  tube.boundingSphere = new T.Sphere(new T.Vector3(0, 6, 0), 11)
  cloud.boundingSphere = tube.boundingSphere
  drops.renderOrder = curtain.renderOrder + 1
  root.add(drops)
  return (t: number, h: number, level = 1, camera?: T.PerspectiveCamera) => {
    curtain.visible = drops.visible = level > 0.01
    uniforms.timeSec.value = t
    uniforms.pressure.value = level
    uniforms.px.value = h
    reflect(camera, view)
  }
}
