import { MathUtils, Vector4, type Group } from 'three'
import { focusRim } from './caseEffects'
import type { FlightCase } from './flightCases'
import { doorField, type DoorTarget } from './passageDoors'
import { deck } from './layout'
import { focusCapacity } from './caseQuery'

// Manual doors, the pressure cycle and observation run on unscaled time.
// The actor moves and animates on the local simulation clock (ADR-0007).
export const focusRate = 0.3
export function focusClock() {
  let progress = 0,
    requested = false
  return {
    active: () => requested,
    toggle: () => {
      requested = !requested
    },
    reset: () => {
      progress = 0
      requested = false
    },
    changing: () => progress !== Number(requested),
    get amount() {
      return MathUtils.smoothstep(progress, 0, 1)
    },
    tick(dt: number) {
      progress = MathUtils.clamp(
        progress + dt * (requested ? 1 / 0.42 : -1 / 0.29),
        0,
        1,
      )
      return 1 - (1 - focusRate) * MathUtils.smoothstep(progress, 0, 1)
    },
  }
}
export function focusField(
  items: FlightCase[],
  screenSpace: boolean,
  parent?: Group,
) {
  const count = Math.min(items.length, focusCapacity)
  const bounds = Array.from({ length: count }, () => new Vector4())
  const hinges = Array.from({ length: count }, () => new Vector4())
  let drawn = new Set<FlightCase>(),
    nextDrawn = new Set<FlightCase>()
  const empty: readonly FlightCase[] = []
  const doors = doorField()
  // Devices without the HDR path draw only these two small depth-tested
  // proxies, never a full extra pass. Their lifetime belongs to the route.
  const rims =
    !screenSpace && parent
      ? [0, 1].map(() => {
          const mesh = focusRim(1, 1, 1, true)
          mesh.name = 'passage door contour'
          mesh.material.uniforms.colour.value.set(0xffc15b)
          parent.add(mesh)
          return mesh
        })
      : []
  const visual = { amount: 0, count: 0, bounds, hinges, door: doors.state }
  const clock = focusClock()
  const { active, toggle } = clock
  function tick(dt: number) {
    const rate = clock.tick(dt)
    visual.amount = clock.amount
    return rate
  }
  function update(
    target?: FlightCase,
    gate?: DoorTarget,
    slots: readonly FlightCase[] = items,
    extra: readonly FlightCase[] = empty,
  ) {
    if (visual.amount === 0) {
      if (visual.count || drawn.size || doors.state.active) {
        visual.count = 0
        doors.update()
        for (const item of drawn) item.highlight(0, false)
        drawn.clear()
        for (const mesh of rims) mesh.visible = false
      }
      return
    }
    doors.update(gate)
    for (let i = 0; i < rims.length; i++) {
      const mesh = rims[i]
      mesh.visible =
        !!gate &&
        visual.amount > 0.005 &&
        !(i === 1 && gate.door.id === 'outer' && !gate.door.open)
      if (!mesh.visible) continue
      const { min, max } = doors.state
      mesh.position.addVectors(min[i], max[i]).multiplyScalar(0.5)
      mesh.scale.subVectors(max[i], min[i])
      mesh.material.uniforms.intensity.value = visual.amount
    }
    visual.count = Math.min(slots.length, count)
    for (let i = 0; i < visual.count; i++) {
      const item = slots[i],
        { pack, lid } = item
      const angle = -lid.rotation.x
      bounds[i].set(pack.x, pack.z, pack.d * 0.5, lid.position.y)
      hinges[i].set(
        pack.w * 0.5,
        Math.cos(angle),
        Math.sin(angle),
        Number(target === item),
      )
    }
    // Spare visible props retain a depth-tested geometric outline, without
    // growing the per-pixel loop or the number of DOM pins.
    if (!screenSpace || extra.length || drawn.size) {
      if (!screenSpace) for (const item of slots) nextDrawn.add(item)
      for (const item of extra) nextDrawn.add(item)
      for (const item of drawn)
        if (!nextDrawn.has(item)) item.highlight(0, false)
      for (const item of nextDrawn)
        item.highlight(visual.amount, item === target)
      drawn.clear()
      const old = drawn
      drawn = nextDrawn
      nextDrawn = old
    }
  }
  function reset() {
    clock.reset()
    visual.amount = 0
    update()
  }
  return {
    visual,
    active,
    toggle,
    tick,
    update,
    reset,
    changing: clock.changing,
  }
}

// Recover the visible sample from the existing depth buffer, then classify it
// against the tub and the rotating lid. This still works for a baked tub and
// opaque fruit instances. No rerender of the ship, mask texture or x-ray.
export const focusGradeShader = `
 vec3 focusGrade(vec3 rgb,vec3 p,vec3 dx,vec3 dx2,vec3 dy,vec3 dy2,vec2 texel){
   vec2 radius=v-.5;
   float falloff=smoothstep(.035,.49,dot(radius,radius));
   float surge=4.*attention*(1.-attention);
   float target=surfaceAt(p);
   if(target>.5){
     // Warm gold is reserved for usable props. Find the visible inside
     // silhouette in physical pixels, including over the distant dark wall.
     vec2 width=texel*clamp(2.7/(texel.y*800.),2.,5.);
     vec2 u=vec2(width.x,0.),w=vec2(0.,width.y);
     float mask=min(min(surfaceAt(sampleView(v+u)),surfaceAt(sampleView(v-u))),
                    min(surfaceAt(sampleView(v+w)),surfaceAt(sampleView(v-w))));
     float contour=1.-step(.5,mask);
     float edge=max(max(-dx.z-abs(dx2.z),dx2.z-abs(dx.z)),max(-dy.z-abs(dy2.z),dy2.z-abs(dy.z)));
     float seam=smoothstep(.035,.19,edge);
     vec3 gold=vec3(1.,.388,.027);
     float nearItem=step(1.5,target);
     float y=dot(rgb,vec3(.2126,.7152,.0722));
     vec3 object=mix(rgb,vec3(y)*gold*1.92,.42);
     object=object*1.26+gold*(.165+nearItem*.072+seam*.46);
     object+=contour*mix(vec3(2.1,.92,.062),vec3(3.3,1.89,.46),nearItem);
     return mix(rgb,object,attention);
   }
   // Off-axis highlights stretch briefly as focus sets in. Locked focus
   // is stable, so idle frames need neither a clock nor a history buffer.
   float spread=falloff*.023+surge*.062;
   vec3 source=rgb;
   if(spread>.0004){
     vec2 drift=radius*spread;
     vec3 a=texture2D(tDiffuse,v-drift*.33).rgb;
     vec3 b=texture2D(tDiffuse,v-drift*.66).rgb;
     vec3 c=texture2D(tDiffuse,v-drift).rgb;
     source=mix(rgb,(a*.45+b*.35+c*.20),min(.80,falloff*.62+surge*.65));
   }
   float luma=dot(source,vec3(.2126,.7152,.0722));
   vec3 tone=mix(vec3(.38,.63,.86),vec3(.74,.94,1.06),smoothstep(.04,.82,luma));
   vec3 quiet=mix(luma*tone,source,.072)*(.67-.39*falloff);
   quiet+=vec3(.001,.004,.009)*(1.-falloff);
   return mix(rgb,quiet,attention);
 }`

export const focusShader = `
 uniform float attention,doorActivity;
 uniform int visibleCases;
 uniform vec3 doorMin[2],doorMax[2];
 vec3 sampleView(vec2 uv);
 uniform mat4 viewToDeck;
 uniform vec4 caseBounds[${focusCapacity}],caseLids[${focusCapacity}];
 float surfaceAt(vec3 pos){
   vec3 p=(viewToDeck*vec4(pos,1.)).xyz;
   if(doorActivity>0.){
     for(int i=0;i<2;i++){
       if(all(greaterThanEqual(p,doorMin[i]))&&all(lessThanEqual(p,doorMax[i])))return doorActivity;
     }
   }
   float height=p.y-(${deck.main});
   for(int i=0;i<${focusCapacity};i++){
     if(i>=visibleCases)break;
     vec4 box=caseBounds[i],lid=caseLids[i];
     if(abs(p.z-box.y)>box.z+.006)continue;
     float x=-(p.x-box.x)*sign(box.x);
     vec2 a=vec2(height-box.w,x+lid.x-.191);
     vec2 q=vec2(dot(a,vec2(lid.y,-lid.z)),dot(a,lid.zy));
     bool cover=q.x>-.065&&q.x<.176&&q.y>-.018&&q.y<2.*lid.x-.205;
     bool tub=height>.014&&height<box.w+.055&&abs(x)<lid.x+.014;
     if(cover||tub)return 1.+lid.w;
   }
   return 0.;
 }
 ${focusGradeShader}`
