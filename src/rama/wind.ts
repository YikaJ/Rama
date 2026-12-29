// Sample gusts in metres so a wave reaches the canopy, flower beds and
// meadow together. Weather is measured in simulation time, including focus.
export const windGLSL = `
uniform float weather;
float gustAt(vec3 p){
 vec2 shift=p.xz-vec2(2.06,1.33)*weather;
 float wind=.5+.5*sin(dot(shift,vec2(.182,.214))-.27*p.y);
 return .28+.67*wind+.24*sin(dot(shift,vec2(.494,.715))+p.y*.43);
}
`
