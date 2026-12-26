// Common frame of the rotating rim. Each terminal looks inward along -Z.
// 07 remains assigned to the story. The adjacent pad handles live traffic.
export const harbor = { radius: 4210, floor: 138, width: 184, depth: 158 }
export const berth07 = { x: -17, y: 4.69, z: -32 }
export const berth08 = { ...berth07, x: -berth07.x }
export const landingPanel = 0x9ca7ac
export const spinRate = (Math.PI * 2) / 720
