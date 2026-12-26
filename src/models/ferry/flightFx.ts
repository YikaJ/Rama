import * as T from 'three'
import { random } from '../structure'

type Uniforms = Record<string, { value: number }>
const shared = `
  uniform float uTime, uPower, uSpeed, uWarp, uDistance;
  varying vec2 coord;
  varying float intensity;
  const float tau = 6.28318530718;
`

// All effect geometry uses ship-local metres. The opaque hull and canopy
// establish depth; the pass contributes linear HDR light before bloom.
function additive(uniforms: Uniforms, vertex: string, fragment: string) {
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    uniforms,
    vertexShader:
      shared +
      `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main(){
        coord = uv;
        intensity = 1.;
        vec4 view;
        ` +
      vertex +
      `
        gl_Position = projectionMatrix * view;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:
      shared +
      `
      #include <logdepthbuf_pars_fragment>
      void main(){
        #include <logdepthbuf_fragment>
        vec3 light;
        ` +
      fragment +
      `
        // MSAA samples at ribbon edges may interpolate UVs beyond the primitive.
        // Invalid HDR pixels must never enter the bloom downsampling chain.
        vec3 radiance=light*intensity;
        if(any(isnan(radiance))||any(isinf(radiance)))discard;
        gl_FragColor = vec4(clamp(radiance,0.,16.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  material.forceSinglePass = true
  return material
}

// Optical approximation of an optically thin plasma expanding in vacuum.
// The mesh is a conservative integration volume, not a luminous surface.
// Distances below are in units of the radius at the nozzle exit. The local
// +Z axis points out of each thruster, independently of the warp field.
function plume(uniforms: Uniforms, reach: number, gain: number) {
  const geometry = new T.CylinderGeometry(1, 1, 1, 32, 1)
  geometry.rotateX(Math.PI / 2)
  geometry.translate(0, 0, 0.5)
  const material = additive(
    { ...uniforms, uReach: { value: reach }, uGain: { value: gain } },
    `
    float axial=position.z*uReach*(.36+.64*uPower);
    vEntry=vec3(position.xy*(1.+axial*spread),axial);
    // Object space camera from the orthogonal, uniformly scaled transform.
    vec3 eye=-modelViewMatrix[3].xyz*mat3(modelViewMatrix);
    eye/=max(dot(modelViewMatrix[0].xyz,modelViewMatrix[0].xyz),1.e-6);
    vRay=vEntry-eye;
    view=modelViewMatrix*vec4(vEntry,1.);
    intensity=uPower*uGain;
    `,
    `
    float extent=uReach*(.36+.64*uPower);
    vec3 p=vEntry, d=vRay/max(length(vRay),1.e-6);
    float endDist=(d.z>0. ? extent-p.z : p.z)/max(abs(d.z),1.e-5);
    // Ray/cone intersection clipped by the nozzle plane and far cap.
    float r=1.+p.z*spread;
    float a=dot(d.xy,d.xy)-spread*spread*d.z*d.z;
    float b=dot(p.xy,d.xy)-r*spread*d.z;
    float c=min(0.,dot(p.xy,p.xy)-r*r);
    float disc=b*b-a*c;
    if(disc>=0.){
      float root=sqrt(disc);
      if(b>0.)endDist=min(endDist,-c/max(b+root,1.e-6));
      else if(a>1.e-6)endDist=min(endDist,(root-b)/a);
    }
    endDist=clamp(endDist,0.,extent+4.);
    float throttle=smoothstep(.18,.95,uPower);
    vec3 whiteCore=mix(vec3(.27,.35,1.),vec3(1.08,1.52,2.04),throttle);
    vec3 halo=vec3(.115,.087,.53);
    float hot=0., diffuse=0.;
    // Quadrature biased toward the exit plane. The radial falloff expands
    // downstream while density drops. No atmospheric Mach diamonds.
    for(int i=0;i<8;i++){
      float f=(float(i)+.5)*.125;
      if(d.z<0.)f=1.-f;
      float w=.38+1.24*f;
      float s=f*(.38+.62*f);
      vec3 q=p+d*endDist*(d.z<0.?1.-s:s);
      float z=clamp(q.z,0.,extent);
      float t=z/extent;
      float radial=dot(q.xy,q.xy);
      float outer=1.+spread*z;
      float rho=radial/(outer*outer);
      float density=w*(1.-smoothstep(.49,1.,t))*(1.-smoothstep(.6,1.,rho));
      float coreWidth=.45+.115*uPower+.073*z;
      float axial=z*(.44-.19*uPower);
      hot+=density*exp2(-2.35*radial/(coreWidth*coreWidth)-axial)/(1.+z*.28);
      diffuse+=density*exp2(-4.9*rho-.22*z)/(1.+z*.42);
    }
    float drift=.98+.012*sin(21.*uTime)+.008*sin(36.7*uTime);
    light=(whiteCore*hot*(1.42+1.45*throttle)+halo*diffuse)*endDist*.125*drift;
    `,
  )
  const declarations = `
    uniform float uReach, uGain;
    varying vec3 vEntry,vRay;
    const float spread=.275;
  `
  material.vertexShader = declarations + material.vertexShader
  material.fragmentShader = declarations + material.fragmentShader
  material.side = T.FrontSide
  const mesh = new T.Mesh(geometry, material)
  geometry.boundingSphere = new T.Sphere(
    new T.Vector3(0, 0, reach * 0.5),
    Math.hypot(reach * 0.5, 1 + reach * 0.275),
  )
  return mesh
}

function thrusters(
  uniforms: Uniforms,
  name: string,
  radius: number,
  reach: number,
  gain: number,
  direction: 'aft' | 'down' | 'forward',
  x: number,
  y: number,
  offsets: number[],
) {
  const group = new T.Group()
  group.name = name
  const throttle = { value: 0 }
  const source = plume({ ...uniforms, uPower: throttle }, reach, gain)
  for (const side of [-1, 1])
    for (const z of offsets) {
      const nozzle = source.clone()
      nozzle.position.set(side * x, y, z)
      nozzle.scale.setScalar(radius)
      if (direction === 'down') nozzle.rotation.x = Math.PI / 2
      if (direction === 'forward') nozzle.rotation.y = Math.PI
      group.add(nozzle)
    }
  return {
    group,
    set(power: number) {
      throttle.value = T.MathUtils.clamp(power, 0, 1)
      group.visible = throttle.value > 0
    },
  }
}

// The first batch remains visible at cruise. The rest fade up only during
// the jump. Precompute the cylindrical distribution once, not per vertex.
const cruiseCount = 192
const warpCount = 1440
function streaks(uniforms: Uniforms) {
  const rng = random(1407)
  const source = new T.PlaneGeometry(1, 1)
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex(source.index)
  geo.setAttribute('position', source.attributes.position)
  geo.setAttribute('uv', source.attributes.uv)
  const seeds = new Float32Array(warpCount * 4)
  for (let i = 0; i < warpCount; i++) {
    const angle = rng() * Math.PI * 2
    const radius = 24 + rng() ** 1.7 * 103
    seeds.set(
      [Math.cos(angle) * radius, Math.sin(angle) * radius, rng(), rng()],
      4 * i,
    )
  }
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
  const mat = additive(
    uniforms,
    `
    float z=fract(seed.z+mod(uDistance,540.)/540.)*540.-270.;
    float w2=seed.w*seed.w;
    float jump=smoothstep(.02,1.,uWarp);
    float len=.18+.49*uSpeed+jump*(12.+52.*w2);
    vec3 D=modelViewMatrix[2].xyz;
    view=modelViewMatrix*vec4(seed.xy,z,1.);
    // Reject quads entirely in front of the near fade. Clip partially
    // visible ribbons before perspective division so no quad spans the screen.
    float halfLen=.5*len;
    float zBound=abs(D.z)*halfLen;
    if(view.z-zBound >= -6. || abs(z)>262.){
      view=vec4(0.,0.,1.,1.);
      intensity=0.;
    } else {
      vec3 crossAxis=cross(D,view.xyz);
      vec3 normal=crossAxis/max(1e-5,length(crossAxis));
      float w=(.04+.16*w2)*(.67+jump);
      float along=position.y*len;
      if(view.z+along*D.z>-5. && abs(D.z)>1e-5){
        along=clamp((-5.-view.z)/D.z,-halfLen,halfLen);
        coord.y=.5+along/len;
      }
      view.xyz+=D*along+normal*position.x*w;
      float cameraFade=smoothstep(6.,32.,-view.z);
      float distanceFade=1.-smoothstep(180.,262.,abs(z));
      float n=smoothstep(.02,.98,seed.w);
      float cruise=gl_InstanceID<${cruiseCount}?uSpeed*.52:0.;
      intensity=(cruise*(1.-jump)+jump*2.3)*distanceFade*cameraFade*(.055+n*n);
    }
  `,
    `
    float edge=1.-smoothstep(.025,.5,abs(coord.x-.5));
    float t=clamp(coord.y,0.,1.);
    float fall=t*sqrt(t)*(1.-smoothstep(.91,1.,t));
    vec3 hue=mix(vec3(.11,.31,1.),vec3(.48,.92,1.),t);
    float t4=t*t*t*t;
    light=fall*edge*(hue+vec3(.74,.58,.54)*t4*t4*t);
  `,
  )
  mat.vertexShader = 'attribute vec4 seed;\n' + mat.vertexShader
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  return mesh
}

function vortex(uniforms: Uniforms) {
  const geo = new T.CylinderGeometry(118, 118, 1024, 112, 1, true)
  geo.rotateX(Math.PI * 0.5)
  return new T.Mesh(
    geo,
    additive(
      uniforms,
      `
    view=modelViewMatrix*vec4(position,1.);
    intensity=uWarp*uWarp;
  `,
      `
    float a=coord.x*tau,z=(coord.y-.5)*1024.;
    float flow=z-uDistance;
    float twist=a+.12*sin(.006*flow)+.045*sin(7.*a+.003*flow)+.001*z;
    float rays=0.;
    for(int i=0;i<4;i++){
      float freq=12.*exp2(float(i));
      float x=max(0.,.5+.5*sin(freq*twist+1.23*float(i)));
      float cube=x*x*x;
      rays+=cube*cube*cube*cube*.32;
    }
    float veil=.5+.5*sin(4.*twist+sin(8.*a)+.016*flow);
    float shock=abs(fract(flow/183.)-.5);
    float pulse=exp(-shock*56.)*.53+exp(-shock*13.)*.25;
    float grain=.5+.5*cos(462.*a+.02*flow);
    vec3 tint=mix(vec3(.23,.077,.97),vec3(.019,.53,1.),veil);
    float fade=1.-smoothstep(260.,512.,abs(z));
    light=tint*(.035+rays*(.11+.27*veil)+pulse*(.27+veil*.33)+grain*.019)*fade;
  `,
    ),
  )
}

export function flightFx() {
  const group = new T.Group()
  group.name = 'GM407 / propulsion and slipstream'
  const uniform = {
    uTime: { value: 0 },
    uPower: { value: 0 },
    uSpeed: { value: 0 },
    uWarp: { value: 0 },
    uDistance: { value: 0 },
  }
  const exhaust = thrusters(
    uniform,
    'main',
    1.8,
    14,
    1,
    'aft',
    7.16,
    -0.53,
    [21],
  )
  const hover = thrusters(
    uniform,
    'lift',
    0.4,
    7.6,
    0.73,
    'down',
    4.65,
    -1.48,
    [-2, 10.5],
  )
  const retro = thrusters(
    uniform,
    'brake',
    0.78,
    10,
    0.76,
    'forward',
    7.16,
    -0.53,
    [-2.28],
  )
  const flow = new T.Group()
  const tunnel = vortex(uniform)
  const trails = streaks(uniform)
  flow.add(trails, tunnel)
  group.add(exhaust.group, hover.group, retro.group, flow)
  group.visible = false
  // distance is the absolute, script-sampled slipstream travel in metres.
  // No history or frame delta: paused, replayed and scrubbed poses coincide.
  function update(
    time: number,
    power: number,
    speed: number,
    warp: number,
    distance = time * 28,
    lift = 0,
    brake = 0,
  ) {
    const clamp = T.MathUtils.clamp
    uniform.uTime.value = time
    uniform.uPower.value = clamp(power, 0, 1)
    uniform.uSpeed.value = T.MathUtils.smoothstep(speed, 0.6, 1)
    uniform.uWarp.value = clamp(warp, 0, 1)
    uniform.uDistance.value = distance
    tunnel.visible = uniform.uWarp.value > 0.015
    trails.geometry.instanceCount = tunnel.visible ? warpCount : cruiseCount
    flow.visible = uniform.uSpeed.value > 0.001 || tunnel.visible
    exhaust.set(power)
    hover.set(lift)
    retro.set(brake)
    group.visible =
      exhaust.group.visible ||
      hover.group.visible ||
      retro.group.visible ||
      flow.visible
  }
  return { group, update }
}
