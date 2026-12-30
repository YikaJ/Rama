import * as T from 'three'
import {
  axialLines,
  berths,
  circumference as C,
  density,
  interchanges,
  length as L,
  random,
  rings,
  river,
  tau,
} from './plan'
import { onApproach, plotLinks } from './rail/links'
import { canvas, texture } from './kit'

const farms = [
  '#63864a',
  '#668240',
  '#90a063',
  '#7c9551',
  '#667c3f',
  '#426f47',
  '#718854',
  '#968d54',
  '#567443',
  '#6c8037',
  '#859366',
  '#9caa58',
]
const woods = ['#2d5843', '#365a38', '#28533f', '#476742', '#3e6444', '#406e43']
const roofs = [
  '#929289',
  '#c6bda5',
  '#93a7a9',
  '#f0e2c6',
  '#abb4ad',
  '#878e8b',
  '#beac87',
  '#b5b2a9',
  '#708489',
  '#dac9b2',
]
const pick = (r: () => number, s: string[]) => s[Math.floor(r() * s.length)]

// The physical ground and the unrolled guide share one atlas. Paint in
// engineering units so a train line and its interchange use the same point.
export function paintAtlas() {
  const r = random(7904)
  const blocks: { s: number; a: number; w: number; d: number; h: number; color: string }[] = []
  const heights = random(6173)
  const ctx = canvas(4096, Math.round((4096 * L) / C))
  const w = ctx.canvas.width,
    h = ctx.canvas.height
  ctx.translate(w / 2, h / 2)
  ctx.scale(w / C, h / L)
  const rect = (x: number, y: number, dx: number, dy: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, dx, dy)
  }
  rect(-C / 2, -L / 2, C, L, '#304e3b')
  const nx = 128,
    ny = 100,
    dx = C / nx,
    dy = L / ny
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const x = i * dx - C / 2,
        y = j * dy - L / 2
      const weight = density(x + dx / 2, y + dy / 2)
      const forest =
        Math.cos(i * 0.24 + j * 0.21) + Math.sin(i * 0.37 - j * 0.08) + Math.cos(j * 0.26) > 0.75
      const urban = r() < weight * 0.94 + 0.042
      const district = urban ? '#485456' : forest ? pick(r, woods) : pick(r, farms)
      rect(x + 6, y + 6, dx - 12, dy - 12, district)
      if (urban) {
        const stride = r() > 0.35 ? 148 : 196
        const tint = pick(r, roofs)
        for (let a = 14; a < dx - 110; a += stride)
          for (let b = 14; b < dy - 110; b += stride) {
            if (r() < 0.09) {
              rect(x + a, y + b, stride - 30, stride - 30, pick(r, woods))
              continue
            }
            const rw = (0.28 + r() * 0.53) * stride,
              rh = (0.4 + r() * 0.45) * stride
            const s = x + a + rw / 2,
              axial = y + b + rh / 2,
              color = r() < 0.43 ? tint : pick(r, roofs)
            const highrise = heights() < weight * 0.27
            // Reserve the ceremonial prospect to the stern. The street grid
            // stays continuous below the skyline of the council chambers.
            const prospect = Math.abs(s) < 170 + Math.abs(axial) * 0.48 && axial > 0 && axial < 5900
            const h = highrise && !prospect ? 65 + heights() ** 2 * 224 : 14 + heights() * 33
            if (
              (Math.abs(s) > 775 || Math.abs(axial) > 844) &&
              Math.abs(axial) < 29300 &&
              Math.abs(river(axial, s < 0 ? -1 : 1) - s) > 389 &&
              !axialLines.some((u) => Math.abs(s - u) < 139) &&
              !rings.some((v) => Math.abs(axial - v) < 139) &&
              !onApproach(s, axial)
            ) {
              blocks.push({ s, a: axial, h, w: rw, d: rh, color })
            }
            rect(x + a + h * 0.37, y + b + h * 0.26, rw, rh, '#1f3035')
            rect(x + a, y + b, rw, rh, color)
            if (r() < 0.65) rect(x + a + 8, y + b + 6, rw * 0.7, rh * 0.24, '#e7dfc7')
            if (r() < 0.19) rect(x + a, y + b + rh, 32, 25, '#ffbc5f')
          }
      } else {
        const n = 1 + Math.floor(r() * 4)
        for (let k = 0; k < n; k++) {
          const field = forest || r() < 0.17 ? woods : farms
          rect(x + (k * dx) / n + 10, y + 12, dx / n - 19, dy * (0.38 + r() * 0.58), pick(r, field))
        }
        if (!forest && r() < 0.45) {
          ctx.globalAlpha = 0.24
          for (let k = 0; k < 8; k++) rect(x + 18, y + k * 70 + 22, dx - 36, 16, '#e2dfa4')
          ctx.globalAlpha = 1
        }
        if (r() < 0.18) {
          rect(x + 15, y + 20, 145, 110, '#344c41')
          rect(x + 23, y + 22, 112, 63, pick(r, roofs))
        }
      }
      // Irregular service roads, glass houses and narrow wind breaks
      // run across plot boundaries. Their projected width survives mipmaps.
      if (!urban) {
        const seed = Math.sin(i * 8.93 + j * 0.61)
        if (seed > 0.34) {
          const k = seed > 0.86 ? 7 : 4
          rect(x + dx * 0.075, y + 44, dx * 0.62, dy * 0.35, '#243d3b77')
          for (let b = 0; b < k; b++) {
            rect(x + dx * 0.074 + b * 42, y + 23, 28, dy * 0.34, b % 3 === 0 ? '#d3dfd8bb' : '#a6ccd887')
          }
        }
        if ((i + j) % 3 === 1) rect(x + 8, y, 27, dy, '#273d35bb')
        rect(x, y + 16, dx, 13, '#25342c99')
      }
      if (i % 4 === 0) rect(x, y, 21, dy, '#c4bca188')
      if (j % 3 === 0) rect(x, y, dx, 19, '#b0aa9588')
    }
  // Catchments, tree belts and two continuous meandering waterways.
  for (const side of [-1, 1]) {
    ctx.beginPath()
    for (let a = -30000; a <= 30000; a += 90) ctx.lineTo(river(a, side), a)
    for (const [width, color] of [
      [760, '#30513a'],
      [502, '#799577'],
      [383, '#357879'],
      [298, '#256372'],
    ] as const) {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }
  for (let i = 0; i < 84; i++) {
    const x = (r() - 0.5) * C,
      y = (r() - 0.5) * L
    if (density(x, y) > 0.01 || blocks.some((b) => Math.abs(x - b.s) < 700 && Math.abs(y - b.a) < 800))
      continue
    ctx.beginPath()
    const rad = 190 + r() * 504
    for (let n = 0; n < 48; n++) {
      const a = (tau * n) / 48,
        v = rad * (0.83 + 0.14 * Math.sin(a * 4 + i) + 0.1 * Math.sin(a * 7.0) + r() * 0.11)
      ctx.lineTo(x + 0.71 * Math.cos(a) * v, y + Math.sin(a) * v)
    }
    ctx.closePath()
    ctx.strokeStyle = '#45795b'
    ctx.lineWidth = 115
    ctx.stroke()
    ctx.fillStyle = '#326e73'
    ctx.fill()
  }
  plotLinks(ctx)
  for (const s of axialLines) {
    rect(s - 105, -L / 2, 210, L, '#384648')
    rect(s - 55, -L / 2, 110, L, '#a3b2af')
    rect(s - 13, -L / 2, 26, L, '#223338')
  }
  for (const a of rings) {
    rect(-C / 2, a - 99, C, 198, '#34484a')
    rect(-C / 2, a - 57, C, 114, '#aab6b5')
    rect(-C / 2, a - 13, C, 26, '#213d40')
  }
  for (const { s, a } of interchanges) {
    rect(s - 236, a - 211, 472, 422, '#394850')
    rect(s - 144, a - 144, 288, 288, '#d9c9a4')
    rect(s - 90, a - 90, 180, 180, '#845731')
  }
  for (const s of berths)
    for (const sign of [-1, 1]) {
      rect(s - 700, (sign * L) / 2, 1400, -sign * 670, '#3d4f5a')
      for (let i = -5; i <= 5; i++) rect(s + i * 112 - 34, (sign * L) / 2, 68, -sign * 560, '#99a7ab')
    }
  rect(-550, -600, 1100, 1200, '#65804c')
  rect(46, -152, 264, 360, '#478f8b')
  return { ctx, blocks }
}
export type Atlas = ReturnType<typeof paintAtlas>

export function ground(atlas: CanvasRenderingContext2D) {
  const map = texture(atlas)
  map.wrapT = T.ClampToEdgeWrapping
  const grain = canvas(512, 512),
    r = random(80)
  const pixels = grain.createImageData(512, 512)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const c = Math.floor(80 + r() * 174)
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = c
    pixels.data[i + 3] = 255
  }
  grain.putImageData(pixels, 0, 0)
  const fine = texture(grain)
  fine.colorSpace = T.NoColorSpace
  return new T.ShaderMaterial({
    uniforms: {
      groundLight: { value: new T.Color() },
      night: { value: 0 },
      map: { value: map },
      grain: { value: fine },
      mist: { value: new T.Color(0x93b9cb) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 p;
      void main(){
        vUv=uv; p=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform sampler2D grain;
      uniform vec3 mist, groundLight;
      uniform float night;
      varying vec2 vUv;
      varying vec3 p;
      void main(){
        vec3 c=texture2D(map,vUv).rgb;
        float n=texture2D(grain,vUv*vec2(7.,6.)).r;
        float speckle=texture2D(grain,vUv*vec2(41.,34.)).r;
        float sun=dot(normalize(vec2(p.x,12000.-p.y)),vec2(-.45,.84));
        float cloud=texture2D(grain,vUv*.09).r + .6*texture2D(grain,vUv*.24).r;
        float level=.39+.59*smoothstep(-.56,1.3,sun+.64*cloud-.72);
        float groundShade=.74+.51*smoothstep(.601,1.43,cloud);
        vec2 grid=vUv*vec2(128.,100.);
        float row=abs(fract(grid.y*5.)-.5);
        float avenue=1.-smoothstep(.018,.027+fwidth(grid.x)*.32,abs(fract(grid.x)-.5));
        c*=mix(vec3(.42,.57,.77),vec3(1.16,1.23,.912),level)*(.58+n*.521+speckle*.21)*groundShade;
        c=mix(c,vec3(.29,.342,.25),.17*avenue);
        c+=vec3(.096,.084,.066)*smoothstep(.44,.5,row)*smoothstep(.03,.34,c.g-c.b);
        float water=smoothstep(.012,.048,c.b-c.r)*(1.-smoothstep(.124,.23,c.r));
        c+=vec3(.03,.131,.169)*water;
        float d=distance(cameraPosition,p);
        c*=groundLight;
        float windows=smoothstep(.735,.93,speckle)*smoothstep(.43,.71,n)+avenue*.14;
        c+=vec3(.34,.156,.056)*night*windows*(1.-water);
        c=mix(c,mist,.65*(1.-exp(-d*.0000112)));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
}
