import * as T from 'three'

export function wearerUniforms() {
  return {
    wearerDepth: { value: null as T.Texture | null },
    wearerVP: { value: new T.Matrix4() },
    casts: { value: 0 },
    sourceShoulder: { value: new T.Vector3() },
  }
}
export const wearerShade = `
uniform sampler2D wearerDepth;
uniform mat4 wearerVP;
uniform float casts;
float bodyVisibility(vec3 p){
 if(casts<.5)return 1.;
 vec3 q=(wearerVP*vec4(p,1.)).xyz*.5+.5;
 if(any(greaterThan(abs(q-.5),vec3(.5))))return 1.;
 float total=0.;
 // Only test fragments inside the moving rig's small light-space bounds.
 float radius=.0017+.008*max(0.,q.z-.48);
 for(int i=0;i<9;i++){
    float a=float(i)*2.39996;
    vec2 jitter=radius*sqrt(float(i))*vec2(cos(a),sin(a));
    total+=step(q.z-.00076,texture2D(wearerDepth,q.xy+jitter).r);
 }
 return total/9.;
}
`
