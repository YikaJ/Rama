import * as T from 'three'
import { focusShader } from './focus'
import { focusCapacity } from './caseQuery'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'

// The workshop uses logarithmic depth for the 10 km station. Recover the view
// position in metres before evaluating occlusion at two local contact scales.
export function contactPass() {
  return new ShaderPass({
    uniforms: {
      attention: { value: 0 },
      visibleCases: { value: 0 },
      doorActivity: { value: 0 },
      doorMin: { value: [new T.Vector3(), new T.Vector3()] },
      doorMax: { value: [new T.Vector3(), new T.Vector3()] },
      viewToDeck: { value: new T.Matrix4() },
      caseBounds: {
        value: Array.from({ length: focusCapacity }, () => new T.Vector4()),
      },
      caseLids: {
        value: Array.from({ length: focusCapacity }, () => new T.Vector4()),
      },
      occlusionSamples: { value: 10 },
      blurSamples: { value: 6 },
      tDiffuse: { value: null },
      depthMap: { value: null },
      projectionScale: { value: new T.Vector2() },
      logFar: { value: 1 },
      localDepth: { value: new T.Vector2() },
      focusDepth: { value: 40 },
    },
    vertexShader: `varying vec2 v;
 void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
 varying vec2 v;
 uniform sampler2D tDiffuse,depthMap;
 uniform vec2 projectionScale,localDepth;
 uniform float logFar,focusDepth;
 uniform int occlusionSamples,blurSamples;
 ${focusShader}
 vec3 sampleView(vec2 uv){
   float z=texture2D(depthMap,uv).r;
   float d=localDepth.x>0. ? localDepth.x*localDepth.y /
     (localDepth.x+(1.-z)*(localDepth.y-localDepth.x)) : exp2(z*logFar)-1.;
   return vec3((2.*uv-1.)*projectionScale,-1.)*d;
 }
 void main(){
   vec2 texel=1./vec2(textureSize(tDiffuse,0));
   vec3 p=sampleView(v);
   vec3 dx=sampleView(v+vec2(texel.x,0))-p, dx2=p-sampleView(v-vec2(texel.x,0));
   vec3 dy=sampleView(v+vec2(0,texel.y))-p, dy2=p-sampleView(v-vec2(0,texel.y));
   vec3 normal=normalize(cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2));
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   float angle=grain*6.283;
   float ao=0.;
   float metres=max(-p.z*projectionScale.y*texel.y*2.,.0001);
   vec2 rot=vec2(cos(angle),sin(angle));
   if(-p.z<85.){
     for(int j=0;j<occlusionSamples;j++){
       float u=(float(j)+.3+grain*.54)/float(occlusionSamples);
       float radius=min(1.7/metres,76.);
       vec3 ray=sampleView(v+round(rot*(1.45+radius*u*u))*texel)-p;
       float lensq=max(dot(ray,ray),.00001);
       ao+=clamp((dot(ray,normal)-metres*.1)*inversesqrt(lensq)-.049,0.,1.)/(1.+lensq*1.7);
       rot=mat2(-.73737,.67549,-.67549,-.73737)*rot;
     }
   }
   vec3 col=texture2D(tDiffuse,v).rgb;
   float coc=smoothstep(max(1.4,focusDepth*.47),max(7.,focusDepth*.85),-p.z-focusDepth);
   if(coc>.01){
     vec3 sum=col;
     for(int j=0;j<blurSamples;j++){
       vec2 uv=v+rot*sqrt(float(j)+.5)*texel*coc*3.6/sqrt(float(blurSamples));
       sum+=texture2D(tDiffuse,uv).rgb;
       rot=mat2(-.73737,.67549,-.67549,-.73737)*rot;
     }
     col=sum/(1.+float(blurSamples));
   }
   float fade=1.-smoothstep(63.,85.,-p.z);
   col*=exp(-ao*3.3*fade/float(occlusionSamples));
   // A gentle shoulder on bright metal keeps detail under hard rim lights.
   float grey=dot(col,vec3(.2126,.7152,.0722));
   col=mix(col,vec3(grey),.063);
   col*=mix(vec3(.88,.96,1.06),vec3(1.06,1.01,.936),smoothstep(.018,.62,grey));
   col*=1.-.59*smoothstep(.08,.55,dot(v-.5,v-.5));
   if(attention>0.)col=focusGrade(col,p,dx,dx2,dy,dy2,texel);
   col*=.985+grain*.03;
   if(any(isnan(col))||any(isinf(col)))col=vec3(0.);
   gl_FragColor=vec4(clamp(col,0.,30.),1.);
 }`,
  })
}
