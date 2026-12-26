import * as T from 'three'

// Local +Z is the exhaust axis. The cylindrical UV is continuous at the seam.
// An additive shell has no rectangular billboard or depth-writing halo.
export function plumeGeometry(radial = 12, sections = 4) {
  return new T.CylinderGeometry(0.32, 1, 1, radial, sections, true)
    .translate(0, 0.5, 0)
    .rotateX(Math.PI * 0.5)
}

export function plumeMaterial(main = false) {
  return new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, reactor: { value: Number(main) } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time, reactor;
      varying vec3 jet;
      varying float rim;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec3 p=position;
        float t=p.z;
        jet=vec3(normalize(p.xy),t);
        float shock=sin(22.*sqrt(t+.04)-time*1.5);
        p.xy*=1.+(.13*shock+.09*sin(t*42.-time*8.))*sin(t*3.14159);
        p.xy*=1.+reactor*.65*smoothstep(.21,1.,t);
        mat4 mv=modelViewMatrix;
        #ifdef USE_INSTANCING
          mv=mv*instanceMatrix;
        #endif
        vec4 eye = mv*vec4(p,1.);
        rim=abs(dot(normalize(mat3(mv)*vec3(p.xy,0.)),normalize(-eye.xyz)));
        gl_Position=projectionMatrix*eye;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      uniform float time, reactor;
      varying vec3 jet;
      varying float rim;
      #include <logdepthbuf_pars_fragment>
      void main(){
        #include <logdepthbuf_fragment>
        float t=jet.z;
        float a=atan(jet.y,jet.x);
        float streak=sin(17.*a+2.*sin(3.*a-t*8.+time*.8));
        float knots=.5+.5*cos(41.*sqrt(t+.05)-time*.82+streak*.18);
        float eddy=sin(29.*a+t*15.-time*.7)*sin(t*58.-time*6.+a*5.);
        float tail=pow(1.-smoothstep(.02,1.,t),2.);
        float beam=pow(clamp(rim,0.,1.),1.25);
        float l=tail*(.11+beam)*(.75+.34*knots+.15*eddy+.1*streak);
        vec3 hue=mix(vec3(.09,.37,1.),vec3(.11,.55,1.),reactor);
        vec3 rgb=mix(hue,vec3(.78,.96,1.),exp(-t*8.));
        rgb*=l*(1.5+2.8*exp(-t*12.));
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
