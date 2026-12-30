import * as T from 'three'
import { grainMap } from '../rendering/grain'

// A strip of office bays on the curved facade. Local X follows the perimeter,
// Y counts actual storeys. Trace the refracted ray to the first wall, floor
// or ceiling in each room. No permanently painted light on the glass.
export function curtainWall(sky: T.CubeTexture) {
  return new T.ShaderMaterial({
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      environment: { value: sky },
      grain: { value: grainMap() },
    },
    fog: true,
    side: T.DoubleSide,
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 p,N;
      varying vec2 bay;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        p=world.xyz;
        N=mat3(modelMatrix)*normal;
        bay=uv;
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 p,N;
      varying vec2 bay;
      uniform samplerCube environment;
      uniform sampler2D grain;
      vec3 roomSeed(vec2 i){
         vec3 a=fract(i.xyx*vec3(.1031,.11369,.13787));
         a+=dot(a,a.yxz+19.19);
         return fract((a.xxy+a.yzz)*a.zyx);
      }
      float line(float x,float w,float px){return 1.-smoothstep(w,w+px,abs(x));}
      void main(){
        vec3 V=normalize(cameraPosition-p);
        vec3 n=normalize(N);
        if(dot(V,n)<0.)n=-n;
        vec3 T=normalize(cross(vec3(0.,1.,0.),n));
        vec3 B=normalize(cross(n,T));
        vec2 loc=fract(bay);
        vec2 id=floor(bay);
        vec3 seed=roomSeed(id+float(p.x<0.)*477.);
        vec2 width=max(vec2(.004),fwidth(bay));
        vec2 edge=min(loc,1.-loc);
        vec3 tint=mix(vec3(.36,.54,.73),vec3(1.51,.794,.318),.25+.71*seed.r);
        vec3 glass=vec3(.018,.047,.065)*(.5+.7*seed.g);
        // Distant floors resolve to their integrated transmittance.
        float detail=1.-smoothstep(.11,.67,max(width.x,width.y));
        vec3 interior=vec3(.078,.118,.134);
        if(detail>.01){
          vec3 ray=vec3(-dot(V,T),-dot(V,B),abs(dot(V,n))+.02);
          ray.xy*=vec2(1.34,1.65);
          vec3 start=vec3(loc,0.);
          vec3 reach=(step(0.,ray)-start)/(ray+vec3(.00001));
          float dist=min(min(reach.x,reach.y),reach.z);
          vec3 room=start+ray*dist;
          bool onSide=reach.x==dist;
          bool wall=dist==reach.z;
          float light=step(.515,seed.r);
          float u=onSide?room.z:room.x;
          float y=room.y;
          // Side partitions, ceiling baffles and indirect light on the floor.
          vec3 lit=mix(vec3(.033,.051,.075),tint*(.31+.44*seed.y),light);
          float reveal=smoothstep(.02,.25,min(u,1.-u));
          vec3 panel=lit*(.28+.41*reveal+.19*y);
          panel*=mix(.56,1.,1.-line(fract(4.*u)-.5,.03,width.x));
          if(wall){
            panel+=lit*step(.36,u)*step(u,.78)*step(.14,y)*step(y,.9)*.45;
            panel+=vec3(.43,.67,.78)*step(.57,seed.b)*line(y-.61,.041,width.y)*line(u-.27,.161,width.x);
          }
          if(!onSide&&!wall){
            panel=lit*(ray.y>0.?.53:.22);
            if(ray.y>0.)panel+=tint*light*(.4+1.4*seed.z)*line(room.z-.39,.028,width.y)*step(.07,room.x)*step(room.x,.93);
          }
          float desk=(1.-smoothstep(.18,.27,loc.y))*line(loc.x-.62,.24,.04);
          panel*=1.-desk*.77;
          // A shade can stop anywhere along the top third of its own bay.
          float blind=step(.66,seed.b)*smoothstep(1.13-seed.g*.65,1.16-seed.g*.65,loc.y);
          panel=mix(panel,tint*(.24+.09*cos(218.*loc.y)),blind);
          panel+=tint*step(.54,seed.r)*line(loc.y-.814,.016,width.y)*line(loc.x-.5,.34,.03)*1.35;
          interior=mix(interior,panel,detail);
        }
        // Faceted reflections of the opposite inhabited wall. Distort only
        // inside a pane, preserving the engineering grid at the joints.
        vec2 bow=(seed.gb-.5)*.008+.007*(loc-.5);
        vec3 refl=reflect(-V,normalize(n+T*bow.x+B*bow.y));
        vec3 city=textureCube(environment,refl,1.28).rgb;
        float facet=pow(1.-max(.0,dot(n,V)),3.);
        float sheen=.29+.44*facet+.061*seed.y;
        city=mix(city,vec3(luminance(city)),.32);
        vec3 c=glass+interior*(.61-.41*facet)+city*vec3(.67,.844,1.06)*sheen;
        float crown=smoothstep(.888,.977,loc.y);
        c*=.64+.36*smoothstep(.0,.25,edge.y);
        c=mix(c,vec3(.031,.058,.072)+city*.185,crown*.76);
        float edgeA=line(edge.x,.013,.43*width.x);
        float stud=line(abs(loc.x-.5),.006,.37*width.x);
        float transom=line(loc.y-.734,.009,.35*width.y);
        vec3 frame=mix(vec3(.028,.043,.047),vec3(.37,.41,.424),step(.5,loc.x));
        c=mix(c,frame,detail*max(edgeA,max(.53*stud,.52*transom)));
        float glare=pow(max(.0,dot(refl,normalize(vec3(-.326,.517,-1.)))),428.);
        c+=vec3(1.,.816,.62)*glare*2.36;
        c*=.918+.149*texture2D(grain,p.xy*.012+p.zz*.021).r;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

// Perimeter sheets share a draw call even where floor heights change.
export class Skin {
  private positions: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  strip(columns: number, sample: (t: number, edge: number) => number[]) {
    const base = this.positions.length / 3
    for (let i = 0; i <= columns; i++) {
      for (const edge of [0, 1]) {
        const [x, y, z, u, v] = sample(i / columns, edge)
        this.positions.push(x, y, z)
        this.uv.push(u, v)
      }
      const k = base + 2 * i
      if (i > 0) this.indices.push(k - 2, k, k - 1, k - 1, k, k + 1)
    }
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    return geo
  }
}
