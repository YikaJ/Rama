import { deck } from './layout'
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { Parts, type V } from '../parts'
import { random } from '../structure'

// The presentation hangar exists only in the transport inspector.
const groundY = deck.apron
function apron() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 1024
  const ctx = tile.getContext('2d')!,
    rng = random(7241)
  const image = ctx.createImageData(1024, 1024)
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 108 + rng() * 76
    image.data[i] = image.data[i + 1] = image.data[i + 2] = value
    image.data[i + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rng() > 0.6 ? '#ffffff31' : '#080c1159'
    ctx.fillRect(
      rng() * 1024,
      rng() * 1024,
      1 + rng() ** 4 * 117,
      0.4 + rng() * 2,
    )
  }
  const tex = new T.CanvasTexture(tile)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  const plane = new Reflector(new T.PlaneGeometry(180, 180), {
    textureWidth: 640,
    textureHeight: 400,
    multisample: 0,
  })
  plane.name = 'apron'
  const shader = plane.material as T.ShaderMaterial
  shader.uniforms.grit = { value: tex }
  shader.vertexShader =
    'varying vec3 world;\n' +
    shader.vertexShader.replace(
      'vUv = textureMatrix',
      'world=(modelMatrix*vec4(position,1.)).xyz;vUv = textureMatrix',
    )
  shader.fragmentShader = `
 uniform sampler2D grit, tDiffuse;
 varying vec4 vUv;
 varying vec3 world;
 #include <logdepthbuf_pars_fragment>
 float line(float v,float w){return 1.-smoothstep(w,w+min(.055,fwidth(v)),abs(v));}
 void main(){
  #include <logdepthbuf_fragment>
  vec2 p=world.xz;
  float rough=texture2D(grit,p*.105).x;
  float stain=texture2D(grit,p*.017).x;
  vec2 uv=vUv.xy/vUv.w;
  vec2 wobble=vec2(stain-.56,rough-.56)*.029;
  vec3 sheen=vec3(0.);
  for(int i=0;i<6;i++){
    float a=float(i)*2.4;
    vec2 dx=vec2(cos(a),sin(a)*2.3)*sqrt(float(i))*.0024;
    sheen+=texture2D(tDiffuse,uv+wobble+dx*(.6+rough)).rgb/6.;
  }
  float r=length(p);
  float joint=max(line(mod(p.x+2.,4.)-2.,.012),line(mod(p.y+2.,4.)-2.,.012));
  float trace=line(r-23.,.12)+line(r-23.47,.034);
  float mark=line(abs(p.x)-13.7,.087)+line(abs(p.x)-14.04,.035)+line(abs(p.y)-22.,.09);
  float paint=clamp((trace+mark)*smoothstep(.38,.62,stain),0.,1.);
  float groove=line(abs(p.x)-15.1,.28);
  float under=1.-.87*exp(-dot(p/vec2(7.,19.),p/vec2(7.,19.)));
  vec2 q=abs(p)-vec2(p.y<0.?2.1:3.28,p.y<0.?11.07:10.34);
  float contact=smoothstep(0.,1.6,length(max(abs(q)-vec2(.62,1.1),0.)));
  vec3 base=mix(vec3(.038,.055,.07),vec3(.46,.23,.056),paint);
  base*=under*(.55+rough)*mix(.28,1.16,stain)*(.4+.68*exp(-r*.02));
  base+=vec3(.081,.104,.13)*exp(-length((p-vec2(7.,-10.))/vec2(16.,12.)))*under;
  base+=min(sheen,vec3(3.))*(.11+rough*.17);
  base*=1.-.72*joint;
  base*=1.-groove*(.46+.31*step(.5,fract(p.y*3.)));
  base*=.115+.885*contact;
  base=mix(base,vec3(.009,.017,.028),smoothstep(22.,64.,r));
  gl_FragColor=vec4(base,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`
  plane.position.y = groundY
  plane.rotation.x = -Math.PI / 2
  return plane
}
export function hangar() {
  const rnd = random(412)
  const basic = (color: number, n = 1) =>
    new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(n) })
  const steel = new T.MeshStandardMaterial({
    color: 0x263444,
    metalness: 0.7,
    roughness: 0.6,
  })
  const grey = new T.MeshStandardMaterial({
    color: 0x43505b,
    metalness: 0.6,
    roughness: 0.55,
  })
  const dark = basic(0x050912),
    tungsten = basic(0xff9c43, 4.7),
    cold = basic(0xc2e8ff, 3.5),
    red = basic(0xff4d23, 2)
  const walls: T.Group[] = []
  for (let wall = 0; wall < 4; wall++) {
    const p = new Parts()
    p.frame((wall * Math.PI) / 2, () => {
      p.box(dark, [0, 12, 58], [118, 48, 1])
      for (let j = -5; j <= 5; j++) {
        const x = j * 10
        p.box(steel, [x, 6, 53], [1.1, 25, 3])
        p.box(grey, [x, 4, 51], [0.24, 21, 0.22])
        p.strut(steel, [x, 2, 52], [x, 23, 39], 0.52, 6)
        p.strut(grey, [x, 14.9, 43], [x, 24, 54], 0.24, 6)
        for (let j = 0; j < 5; j++)
          p.strut(
            steel,
            [x + j * 0.13, 12.8, 55],
            [x + j * 0.13, 21, 55],
            0.064,
          )
        p.box(steel, [x, 22, 43], [10, 2.6, 4])
        for (let h = 0; h < 9; h++)
          p.box(steel, [x + 5, -4 + 2.4 * h, 56], [9.6, 2.32, 1])
        for (let i = 0; i < 3; i++) {
          const y = i * 6 - 1
          p.box(dark, [x + 5, y, 53], [9.4, 1.88, 1])
          for (let k = 0; k < 8; k++)
            p.box(
              rnd() > 0.73 ? basicWindow(i, k) : steel,
              [x + 0.9 + k * 1.16, y, 52.37],
              [0.83, 1.28, 0.1],
            )
          p.box(grey, [x + 5, y - 1.14, 51], [10, 0.24, 4.41])
          p.box(steel, [x + 5, y - 0.16, 48.97], [10, 0.061, 0.07])
          for (let k = 0; k < 6; k++)
            p.box(grey, [x + k * 1.71, y - 0.66, 48.97], [0.06, 1, 0.07])
        }
        p.box(j % 3 === 0 ? tungsten : cold, [x, 5.2, 50.91], [0.24, 5.14, 0.2])
        p.box(red, [x, 12.45, 50.78], [0.22, 0.24, 0.11])
        if (j % 2 === 0) {
          p.strut(steel, [x, 13.77, 43], [x, 18, 51], 0.23)
          p.box(steel, [x, 13.74, 43], [9.4, 1, 1.5])
          for (let l = -1; l <= 1; l++)
            p.box(cold, [x + l * 2.6, 13.73, 42.16], [2.26, 0.45, 0.14])
        }
        p.box(tungsten, [x + 4, -4.7, 46], [5.7, 0.094, 0.13])
        for (let k = 0; k < 5; k++) {
          const w = rnd() * 4 + 1.5,
            h = rnd() * 2.7 + 0.9,
            z = 37 + rnd() * 8
          p.box(
            k % 2 ? steel : grey,
            [x + 2 * k, groundY + h * 0.5, z],
            [w, h, 2],
          )
          for (const t of [-1, 1])
            p.box(
              steel,
              [x + 2 * k + t * w * 0.41, groundY + h * 0.5, z],
              [0.14, h + 0.09, 2.25],
            )
          p.box(
            grey,
            [x + 2 * k, groundY + h + 0.045, z],
            [w - 0.1, 0.13, 1.76],
          )
          for (let m = 0; m < 5; m++)
            p.box(
              grey,
              [x + 2 * k + (m - 2) * w * 0.117, groundY + h * 0.5, z - 1.087],
              [0.057, h * 0.44, 0.11],
            )
          p.box(
            rnd() < 0.18 ? red : steel,
            [x + 2 * k, groundY + h * 0.76, z - 1.03],
            [0.31, 0.079, 0.04],
          )
          p.box(
            dark,
            [x + 2 * k, groundY + h * 0.45, z - 1],
            [w - 0.4, h * 0.49, 0.15],
          )
        }
      }

      p.box(steel, [0, 14.44, 43], [111, 0.59, 2.32])
      p.box(steel, [0, 21, 40], [93, 0.86, 1.35])
      for (let i = 0; i < 27; i++) {
        const x = (i - 13) * 3
        p.strut(steel, [x, 20, 41], [x + 3, 16.5, 43], 0.19, 5)
        p.strut(steel, [x, 16.5, 43], [x + 3, 20, 41], 0.19, 5)
      }
      for (const y of [15.37, 16.43, 19.95])
        p.box(grey, [0, y, 42], [88, 0.37, 1.76])
      const group = p.build('wall')
      group.userData.normal = new T.Vector3(0, 0, 1).applyAxisAngle(
        new T.Vector3(0, 1, 0),
        (wall * Math.PI) / 2,
      )
      walls.push(group)
    })
  }

  // A wall may be cut away behind the camera. Batch all four light rows
  // with the deck so their visibility never depends on that wall.
  const lamps = new Parts()
  for (let row = 0; row < 4; row++)
    lamps.frame((row * Math.PI) / 2, () => {
      for (let j = 0; j < 12; j++) {
        const z = 4 * j - 22
        lamps.box(steel, [17, groundY + 0.017, z], [0.49, 0.055, 1.4])
        lamps.box(tungsten, [17, groundY + 0.057, z], [0.18, 0.022, 0.81])
      }
    })
  function basicWindow(i: number, k: number) {
    return (i + k) % 3 === 0 ? tungsten : cold
  }
  const g = new T.Group()
  g.name = 'berth'
  g.add(lamps.build('deck lights'), ...walls)
  g.traverse((o) => {
    if(o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial)
      o.layers.enable(2)
    o.castShadow = false
    o.receiveShadow = false
  })
  g.add(apron())
  const img = document.createElement('canvas')
  img.width = img.height = 256
  const ctx = img.getContext('2d')!,
    grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  grad.addColorStop(0, '#b6e1ff62')
  grad.addColorStop(0.12, '#80bfff1c')
  grad.addColorStop(0.51, '#4f9adb10')
  grad.addColorStop(1, '#2567a100')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)
  const haze = new T.SpriteMaterial({
    map: new T.CanvasTexture(img),
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
    transparent: true,
  })
  for (const wall of walls)
    for (let j = -2; j <= 2; j++) {
      const sprite = new T.Sprite(haze)
      sprite.position
        .copy(wall.userData.normal)
        .multiplyScalar(41.5)
        .addScaledVector(
          new T.Vector3().crossVectors(
            new T.Vector3(0, 1, 0),
            wall.userData.normal,
          ),
          20 * j,
        )
      sprite.position.y = 13.68
      sprite.scale.set(32, 26, 1)
      wall.add(sprite)
    }
  return g
}
