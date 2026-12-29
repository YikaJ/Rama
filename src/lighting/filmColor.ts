import { pageURL } from '../scene/paths.ts'

// The same look is applied once at the final display transform. Mirrors,
// lights and exposure metering stay in the scene's original linear space.
export function filmAmount() {
  const original = typeof location !== 'undefined' && pageURL().searchParams.get('grade') === 'original'
  return { value: original ? 0 : 1 }
}

// The print response operates in a perceptual working space. A neutral
// ramp retains detail at both ends. The cool density follows shaded dyes,
// while white fabric is kept out of the foliage hue rotation.
export const filmColor = `
uniform float filmAmount;
float gmY(vec3 rgb){return dot(rgb,vec3(.2126,.7152,.0722));}
vec3 gmPrint(vec3 tone, float daylight, float focusMix){
  vec3 src=sqrt(clamp(tone,vec3(0.),vec3(1.)));
  float key=gmY(src);
  float chroma=max(src.r,max(src.g,src.b))-min(src.r,min(src.g,src.b));
  float color=smoothstep(.018,.16,chroma);
  float low=1.-smoothstep(.09,.56,key);
  float high=smoothstep(.51,1.,key);
  float middle=4.*key*(1.-key);
  float toe=smoothstep(.0,.18,key);
  float y=key+.185*(smoothstep(.0,1.,key)-key)+(.018+.019*daylight)*toe*(1.-high);
  y-=high*high*.046;

  // Place blue-green in the shade, amber on reflected sunlight. Leave
  // the film leader, visor cutout and the black sky unexposed.
  vec3 print=vec3(y);
  print+=vec3(-.022,.011,.029)*low*toe;
  print+=vec3(.037,.011,-.021)*high;
  float density=1.052+.086*middle-.14*high-.165*smoothstep(.32,.73,chroma);
  density-=daylight*(.064+.049*low);
  print+=(src-key)*density;
  float green=smoothstep(.01,.145,src.g-src.b)*smoothstep(-.058,.072,src.g-src.r);
  float gold=smoothstep(.0,.18,src.r-src.b)*smoothstep(.0,.16,src.r-src.g);
  print+=daylight*green*mix(vec3(-.028,.004,.045),vec3(.041,.021,.0),smoothstep(.28,.675,key));
  print+=daylight*vec3(.022,.008,-.009)*smoothstep(.21,.66,key)*(1.-high);
  print+=vec3(.021,.004,-.014)*gold*middle;
  print+=vec3(-.012,.004,.006)*color*middle*(1.-gold);
  // Move overexposed colours towards the illuminant as a unit, retaining
  // ratios at the shoulder instead of clipping separate RGB channels.
  float peak=max(print.r,max(print.g,print.b));
  print/=1.+max(0.,peak-.988);
  print=max(print,vec3(0.));
  return mix(tone,print*print,filmAmount*(1.-.79*focusMix));
}
`

// Use already filtered highlight energy. A small broad contribution gives
// backlit edges a soft warm fringe without a second blur chain.
export const lensLight = `
vec3 gmDiffusion(vec3 scene, vec3 wide, float daylight){
  float bright=max(0.,gmY(scene));
  float energy=gmY(wide);
  float rim=energy/(1.+.72*energy);
  vec3 glow=mix(wide,vec3(energy),.4)*vec3(1.21,.95,.75);
  return scene+filmAmount*(glow*(.111+.046*daylight)/(1.+2.18*energy)+
          vec3(.025,.009,.003)*rim)/(1.+bright*.57);
}
// Limit scattering to the air in front of visible surfaces. The cylinder
// itself has a separate, kilometre-scale atmosphere in horizon.ts.
vec3 gmAirTint(vec3 scene,float depth,float farPlane,float facing,float light,vec3 tint){
  float path=1.-exp2(-max(.0,min(depth,300.)-5.)*.012);
  float sun=smoothstep(.18,.95,facing);
  float weight=path*(.108+.136*sun);
  weight*=1.-.62*smoothstep(.91,1.,depth/farPlane);
  vec3 air=mix(vec3(.202,.295,.371),vec3(.601,.511,.36),sun*sun);
  return mix(scene,air*tint,filmAmount*weight*light);
}
vec3 gmDayAir(vec3 scene,float depth,float farPlane,float facing,float light){
  return gmAirTint(scene,depth,farPlane,facing,light,vec3(1.));
}
`
