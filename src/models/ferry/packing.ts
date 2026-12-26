import * as T from 'three'

// Sculpt a continuous, shallow pocket around each *placed* plant. Keep its
// four supporting vertices below the actual rotated skin. The occlusion is
// baked once into the insert, not a transparent shadow sticker on the fruit.
export function packingFoam() {
  const positions: number[] = [],
    values: number[] = [],
    inds: number[] = [],
    tags: number[] = []
  const N = 12
  const { smoothstep } = T.MathUtils
  const shell = new T.Color(0x829198)
  function seat(
    shape: T.BufferGeometry,
    pose: T.Matrix4,
    cx: number,
    cz: number,
    floor: number,
    width: number,
    depth: number,
    greens: boolean,
  ) {
    const pv = shape.getAttribute('position')
    const step = N + 1,
      limits = new Float32Array(step * step).fill(0.097)
    const v = new T.Vector3()
    let extentX = 0,
      extentZ = 0
    for (let k = 0; k < pv.count; k++) {
      v.fromBufferAttribute(pv, k).applyMatrix4(pose)
      extentX = Math.max(extentX, Math.abs(v.x - pose.elements[12]))
      extentZ = Math.max(extentZ, Math.abs(v.z - pose.elements[14]))
      const u = Math.min(
        N - 1,
        Math.max(0, Math.floor(N * ((v.x - cx) / width + 0.5))),
      )
      const w = Math.min(
        N - 1,
        Math.max(0, Math.floor(N * ((v.z - cz) / depth + 0.5))),
      )
      const cell = w * step + u
      const under = Math.max(0, v.y - floor - 0.003)
      for (let k = 0; k < 2; k++) {
        const a = cell + k * step
        limits[a] = Math.min(limits[a], under)
        limits[a + 1] = Math.min(limits[a + 1], under)
      }
    }
    const start = positions.length / 3
    const peak = Math.min(0.083, width * 0.38, depth * 0.38)
    const radius = greens ? 0.83 : 1.08
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const x = cx + (i / N - 0.5) * width,
          z = cz + (j / N - 0.5) * depth
        const dx = (x - pose.elements[12]) / extentX,
          dz = (z - pose.elements[14]) / extentZ
        const r = Math.sqrt(dx * dx + dz * dz)
        const corner = Math.hypot(i / N - 0.5, j / N - 0.5)
        const mould = smoothstep(r, 0.39 * radius, 1.12 * radius)
        const top = peak * (0.84 + 0.16 * smoothstep(corner, 0.49, 0.68))
        const y = Math.min(limits[j * step + i], top * mould)
        const cast = Math.sqrt((dx - 0.1) ** 2 + (dz - 0.35) ** 2)
        const occlusion =
          (0.21 + 0.79 * smoothstep(r, 0.48 * radius, 1.25 * radius)) *
          (0.58 + 0.42 * smoothstep(cast, 0.68, 1.32))
        const shade = occlusion * (0.62 + 0.38 * smoothstep(y, 0, peak))
        positions.push(x, floor + y, z)
        values.push(shell.r * shade, shell.g * shade, shell.b * shade)
        tags.push(0, x, z)
        const a = start + j * step + i
        if (i < N && j < N)
          inds.push(a, a + step, a + 1, a + step, a + step + 1, a + 1)
      }
  }
  function build(material: T.Material) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(values, 3))
    geo.setAttribute('tissue', new T.Float32BufferAttribute(tags, 3))
    geo.setIndex(inds)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, material)
    mesh.name = 'moulded produce liner'
    mesh.receiveShadow = true
    return mesh
  }
  return { seat, build }
}

// The strip under the lid has a finite length. A local area-light term
// follows that strip through the same hinge transform as the visible cover.
// No extra point lights or shadow passes for unrelated parts of the ship.
export function caseSurface(
  lip: number,
  hinge: number,
  front: number,
  span: number,
) {
  const lamp = new T.Vector4()
  const well = new T.Vector4(lip, hinge, front, span)
  const surface = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.48,
    metalness: 0,
  })
  surface.userData.ownedMaterial = true
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.caseLamp = { value: lamp }
    shader.uniforms.well = { value: well }
    const common = `
      varying vec3 basketPoint,barRay;
      varying vec3 skinPoint;
      varying vec3 tissueMap;
      uniform vec4 well, caseLamp;
    `
    shader.vertexShader =
      common +
      'attribute vec3 tissue;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      tissueMap=tissue;
      #ifdef USE_INSTANCING
        basketPoint=(instanceMatrix*vec4(position,1.)).xyz;
        skinPoint=position+instanceMatrix[3].xyz*4.;
      #else
        basketPoint=position;
        skinPoint=position*10.;
      #endif
      vec3 toBar=caseLamp.xyz-basketPoint;
      toBar.x=clamp(basketPoint.x*.86,-well.w,well.w)-basketPoint.x;
      barRay=mat3(modelViewMatrix)*toBar;
    `,
      )
    shader.fragmentShader =
      common +
      `
      float cellHash(vec2 p){
        vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float cellNoise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(cellHash(i),cellHash(i+vec2(1.,0.)),f.x),
                   mix(cellHash(i+vec2(0.,1.)),cellHash(i+vec2(1.)),f.x),f.y);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float kind=tissueMap.x;
      vec2 st=skinPoint.xz+skinPoint.y*vec2(.47,.79);
      vec2 uvBio=tissueMap.yz;
      float wide=cellNoise(st*3.);
      float mottle=cellNoise(st*13.);
      float grainBio=cellNoise(st*51.);
      float visibility=1.-smoothstep(.035,.12,length(fwidth(skinPoint)));
      float heightBio=(grainBio-.5)*.00055;
      float glaze=.37;
      if(kind<.5){
        glaze=.89;
        float pin=length(fract(st*8.)-.5);
        float cut=(1.-smoothstep(.07,.16,pin))*visibility;
        diffuseColor.rgb*=mix(.71,1.24,grainBio)*(1.-cut*.78);
        heightBio-=cut*.00068;
      }else if(kind>4.5&&kind<5.5){
        // Main rib, fine forked veins and wax on the curled outer margin.
        vec2 uv=uvBio;
        float branch=abs(fract(uv.y*6.-abs(uv.x)*1.65+mottle*.16)-.5);
        float vein=(1.-smoothstep(.02,.12,branch))*(1.-abs(uv.x));
        float spine=1.-smoothstep(.014,.078,abs(uv.x));
        diffuseColor.rgb*=.83+.28*wide+.15*mottle+.25*vein+.36*spine;
        heightBio+=vein*.00019+spine*.00049;
        glaze=.54;
      }else if(kind>5.5){
        glaze=.71;
      }else{
        // Soft variation in ripeness, fine lenticels and a broken wax layer.
        float pore=smoothstep(.84,.97,grainBio)*visibility;
        diffuseColor.rgb*=.75+wide*.29+mottle*.21;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.33,.12),pore*.35);
        if(kind>1.5&&kind<2.5){
          float bark=sin(uvBio.x*62.832+mottle*1.8+sin(uvBio.y*13.));
          diffuseColor.rgb*=.83+.32*smoothstep(.28,.92,bark);
          glaze=.51;
        }else if(kind>2.5&&kind<3.5){
          diffuseColor.g*=.83+.23*wide;
          glaze=.47;
        }else glaze=kind<1.5?.275:.345;
      }
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(glaze+.095*(wide-.5)+.11*(grainBio-.5),.2,.97);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 du=dFdx(-vViewPosition), dv=dFdy(-vViewPosition);
      vec3 pu=cross(dv,normal),pv=cross(normal,du);
      float jac=dot(pu,du);
      vec3 grad=dFdx(heightBio)*pu+dFdy(heightBio)*pv;
      normal=normalize(normal-sign(jac)*grad*visibility/max(abs(jac),.0000001));
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 L=normalize(barRay);
      vec3 V=normalize(vViewPosition);
      float diffuse=max(dot(normal,L),0.);
      float rim=pow(max(dot(normal,normalize(L+V)),0.),mix(102.,9.,glaze));
      float distance2=dot(barRay,barRay);
      float strength=.53/(.37+distance2);
      float height=clamp(1.-(well.x-basketPoint.y)/.26,0.,1.);
      float front=clamp((basketPoint.z-well.y)/(well.z-well.y),0.,1.);
      float side=1.-smoothstep(well.w-.04,well.w+.19,abs(basketPoint.x));
      float open=smoothstep(.01,.78,caseLamp.w+front*.13);
      float ambient=kind<.5?.90:(.32+.68*smoothstep(.06,.75,height));
      float shade=ambient*(.19+.81*open)*(.80+.2*side);
      vec3 strip=diffuseColor.rgb*(diffuse*.91+.17)+vec3(rim*(1.-glaze)*.30);
      if(kind>4.5&&kind<5.5)strip+=diffuseColor.rgb*.34*max(0.,-dot(normal,L));
      outgoingLight=(outgoingLight+vec3(.75,.94,1.)*strip*strength)*shade;
      #include <opaque_fragment>
    `,
        )
  }
  function illuminate(angle: number) {
    const s = Math.sin(angle),
      c = Math.cos(angle)
    lamp.set(0, lip - 0.029 * c + 0.231 * s, hinge + 0.029 * s + 0.231 * c, s)
  }
  return { surface, illuminate }
}
