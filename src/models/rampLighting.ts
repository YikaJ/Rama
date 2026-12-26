import * as T from 'three'
import { berth07 } from './portLayout'
import { deck } from './ferry/layout'
import type { BayCycle } from '../scene/bayCycle'

// A shared contact pass in apron coordinates. Occlusion fades as the feet
// lift. The four glow pools originate at the same ports as the lift jets.
export function rampLighting(dock: T.Group) {
  const plane = new T.PlaneGeometry(30, 46).rotateX(-Math.PI / 2)
  function footfall() {
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { height: { value: 0 }, thrust: { value: 0 } },
      vertexShader: `
        varying vec2 ground;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main(){
          ground=position.xz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        varying vec2 ground;
        uniform float height,thrust;
        #include <logdepthbuf_pars_fragment>
        float smudge(vec2 q){return exp(-dot(q,q));}
        void main() {
          #include <logdepthbuf_fragment>
          vec2 p=vec2(abs(ground.x),ground.y);
          float hull=smudge(p/vec2(5.3,16.));
          float wing=smudge((p-vec2(6.8,9.))/vec2(4.5,7.9));
          float support=smudge(max(abs(p-vec2(0.,0.))-vec2(4.9,12.3),0.)/1.33);
          float foot=smudge(max(abs(p-vec2(2.1,-11.07))-vec2(.55,1.),0.)/.36)
                    +smudge(max(abs(p-vec2(3.28,10.34))-vec2(.55,1.),0.)/.36);
          float alpha=.54*hull+.4*wing+.26*support+.36*foot;
          alpha*=1.-smoothstep(0.,29.,height);
          alpha*=1.-smoothstep(.84,1.,max(p.x/15.,abs(p.y)/23.));
          float spot=smudge((p-vec2(4.65,-2.))/1.65)+smudge((p-vec2(4.65,10.5))/1.65);
          float glow=thrust*spot*(1.-smoothstep(0.,9.,height));
          gl_FragColor=vec4(vec3(.012,.022,.035)+glow*vec3(.28,1.12,2.6),min(.71,alpha+glow));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new T.Mesh(plane, mat)
    mesh.name = 'contact'
    mesh.renderOrder = -1
    dock.add(mesh)
    return mesh
  }
  const a = footfall(),
    b = footfall()
  function place(mesh: typeof a, pose: BayCycle, height: number, lift: number) {
    mesh.visible = height < 29
    if (!mesh.visible) return
    mesh.position.set(pose.x, berth07.y + deck.apron + 0.069, pose.z)
    mesh.material.uniforms.height.value = height
    mesh.material.uniforms.thrust.value = lift
  }
  return {
    update(left: BayCycle, right: BayCycle, height: number, lift: number) {
      place(a, left, 0, 0)
      place(b, right, height, lift)
    },
    dispose() {
      for (const mesh of [a, b]) {
        mesh.removeFromParent()
        mesh.material.dispose()
      }
      plane.dispose()
    },
  }
}
