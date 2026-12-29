import type { Layout, Solid, Vec } from '../../lighting/layout.ts'

// Inside the island pavilion: +Z faces the park and X runs along the windows.
// The exterior uses (183 - z, .58 + y, -28 + x). Ground floor Y is zero.
export const hallX = 183,
  hallY = 0.58,
  hallZ = -28
export const clockX = -1.08,
  clockZ = -1.7,
  clockRadius = 2.52
export const gateZ = 12.64
export const bays = [-7.4, -3.4, 0.6, 4.6]
export const tables = [
  { x: 3.75, z: 4.78, w: 2.82, d: 1.34 },
  { x: 3.82, z: -6.49, w: 2.45, d: 1.28 },
]
export const seating = [-4.5, 0.18, 4.44]
export const planters: Vec[] = [
  [-7.86, 0, -7.65],
  [-7.8, 0, -2.16],
  [-7.765, 0, 2.24],
  [4.87, 0, -8.35],
  [4.93, 0, 6.38],
  [-4.93, 0, 6.36],
]
export const finishes = {
  travertine: [0.51, 0.46, 0.35],
  marble: [0.54, 0.52, 0.46],
  stone: [0.23, 0.265, 0.237],
  tile: [0.08, 0.16, 0.148],
  brass: [0.29, 0.176, 0.068],
  bronze: [0.11, 0.067, 0.033],
  steel: [0.05, 0.076, 0.086],
  timber: [0.177, 0.088, 0.04],
  lacquer: [0.019, 0.051, 0.062],
  paint: [0.14, 0.23, 0.219],
  slate: [0.062, 0.087, 0.095],
  cloth: [0.2, 0.063, 0.027],
  lamp: [0.95, 0.77, 0.42],
  shadow: [0.029, 0.034, 0.034],
} satisfies Record<string, Vec>
export type Finish = keyof typeof finishes
export type HallBlock = Solid & { finish: Finish; bevel: number; solid: boolean; proxy: boolean }
const blocks: HallBlock[] = []
function box(finish: Finish, p: Vec, size: Vec, faces = '', bevel = 0.008, solid = true, proxy = false) {
  blocks.push({
    p,
    size,
    faces,
    bevel,
    solid,
    proxy,
    finish,
    diffuse: finishes[finish],
    radiance: finish === 'lamp' ? [7.9, 4.4, 1.56] : [0, 0, 0],
  })
}
// Only faces receiving a full texel budget are named. Small trim and
// movable objects sample the directional probe grid in the same space.
box('stone', [0, -0.125, -1.1], [19.2, 0.25, 16.9], 'Y', 0, false)
box('stone', [0, -0.105, 10.05], [6.76, 0.21, 5.4], 'Y', 0, false)
box('slate', [0, 8.83, -1.1], [19.5, 0.36, 17.8], 'y')
box('timber', [0, 4, 10.03], [6.9, 0.26, 5.6], 'y')
box('travertine', [0, 4.3, -9.69], [19.4, 8.7, 0.28], 'Z')
box('travertine', [9.64, 4.3, -1.13], [0.28, 8.7, 17.5], 'x')
box('paint', [-9.52, 0.42, -1.1], [0.4, 0.84, 17.36], 'XY')
box('travertine', [-9.47, 8.07, -1.1], [0.4, 1.4, 17.52], 'Xy')
box('marble', [-9.38, 0.878, -1.1], [0.66, 0.088, 17.16], 'Y', 0.013)
for (const s of [-1, 1]) {
  box('travertine', [s * 6.26, 4.36, 7.4], [6.56, 8.72, 0.3], 'zXx')
  box('travertine', [s * 3.31, 1.97, 10.09], [0.28, 3.98, 5.29], s === 1 ? 'x' : 'X')
  box('timber', [s * 3.1, 0.704, 10], [0.14, 1.405, 5.31], s === 1 ? 'x' : 'X')
  box('brass', [s * 3.008, 1.415, 10], [0.047, 0.078, 5.27])
  for (let j = 0; j < 3; j++)
    box('lamp', [s * 2.842, 2.56, 9 + j * 1.176], [0.074, 0.468, 0.083], '', 0, false, true)
  box('lacquer', [s * 2.73, 1.95, gateZ], [1.08, 3.88, 0.26], 'ZzXx')
  box('marble', [s * 3.14, 2.1, 7.1], [0.59, 4.2, 0.7], 'XxzZ', 0.032)
  box('brass', [s * 3.14, 0.124, 7.1], [0.69, 0.24, 0.785])
  box('timber', [s * 6.34, 1.04, 7.187], [5.8, 2.05, 0.164], 'z')
  box('bronze', [s * 6.34, 2.09, 7.13], [5.83, 0.13, 0.26], 'Yy')
}
box('travertine', [0, 6.37, 7.4], [6, 4.54, 0.3], 'zy')
box('timber', [0, 3.66, gateZ], [4.4, 0.52, 0.24], 'zy')
// Side windows. The panes transmit light; only the physical framing occludes.
for (let i = 0; i <= 4; i++) {
  const z = -9.4 + i * 4
  box('marble', [-9.18, 4.05, z], [0.74, 8.1, 0.44], 'XzZ', 0.024)
  box('brass', [-9.16, 0.29, z], [0.89, 0.58, 0.57], 'XZz', 0.014)
  box('bronze', [-9.16, 7.28, z], [0.84, 0.18, 0.59], 'Xy')
  box('timber', [-0.05, 8.28, z], [18.92, 0.65, 0.32], 'yZz', 0.024)
  box('brass', [-0.05, 7.94, z], [18.91, 0.076, 0.348])
}
box('marble', [-9.32, 4.18, 7.05], [0.45, 8.45, 0.91], 'Xz')
for (const z of bays) {
  for (const dx of [-0.9, 0, 0.9]) box('bronze', [-9.39, 4.095, z + dx], [0.129, 6.34, 0.055])
  for (const y of [1.55, 3.22, 4.91, 6.61]) box('steel', [-9.405, y, z], [0.126, 0.057, 3.7])
  box('bronze', [-9.368, 5.61, z], [0.151, 0.139, 3.7])
  // A gallery of numbered cabinets on the sheltered side.
  box('lacquer', [9.21, 1.76, z], [0.57, 3.48, 3.76], 'xY')
  box('timber', [8.78, 0.36, z], [0.52, 0.69, 3.57], 'xY')
  box('brass', [8.756, 2.931, z], [0.39, 0.125, 3.72], 'xy')
  box('lamp', [8.766, 2.847, z], [0.159, 0.034, 3.44])
  for (const dz of [-1.815, 1.815]) box('bronze', [8.692, 1.79, z + dz], [0.482, 3.57, 0.132], 'xZz')
}
for (let i = 0; i <= 4; i++) {
  const z = -9.4 + i * 4
  box('travertine', [5.97, 4.35, z], [0.66, 8.65, 0.645], 'XxZz', 0.059)
  box('paint', [5.97, 1.014, z], [0.71, 2.027, 0.692], 'XxZz', 0.019)
  box('brass', [5.97, 2.02, z], [0.77, 0.124, 0.761])
  box('bronze', [5.97, 0.195, z], [0.867, 0.39, 0.864], 'XxZz', 0.014)
  box('timber', [5.97, 3.91, z], [0.99, 0.33, 0.98], 'XxZzy')
}
box('stone', [7.575, 4.344, -1.09], [4.17, 0.401, 16.77], 'xYy')
box('timber', [5.51, 4.34, -1.09], [0.17, 0.55, 16.77], 'xy')
box('brass', [5.465, 4.04, -1.09], [0.093, 0.062, 16.78])
box('timber', [0, 7.95, -9.125], [18.81, 0.51, 0.6], 'Zy')
box('tile', [0, 1.21, -9.41], [18.96, 2.41, 0.28], 'Z')
box('brass', [0, 2.43, -9.295], [18.9, 0.09, 0.22], 'Y')
box('lacquer', [clockX, 3.515, -9.2], [6.2, 7.05, 0.26], 'Z')
for (const s of [-1, 1]) {
  const x = clockX + 3.48 * s
  box('marble', [x, 4.2, -9.13], [0.56, 8.4, 0.71], 'XZx', 0.04)
  box('bronze', [x, 0.36, -9.08], [0.726, 0.72, 0.93], 'XZx')
  box('steel', [clockX + s * 1.08, 1.92, -9.021], [2.106, 3.81, 0.128], 'Z')
  box('lamp', [x - s * 0.337, 3.68, -8.99], [0.028, 6.3, 0.049])
}
// Seminar seating, the registrar's desk and a second preparation table.
for (const z of seating) {
  box('timber', [-7.595, 0.376, z], [0.763, 0.139, 2.82], 'YxX', 0.028)
  box('cloth', [-7.932, 0.78, z], [0.152, 0.68, 2.76], 'X', 0.04)
  for (const dz of [-1.11, 1.11]) box('bronze', [-7.59, 0.169, z + dz], [0.674, 0.339, 0.103])
}
for (const { x, z, w, d } of tables) {
  box('timber', [x, 0.878, z], [w, 0.113, d], 'YyZzxX', 0.025)
  box('lamp', [x + 0.485, 1.473, z + 0.124], [0.267, 0.018, 0.267], '', 0, false, true)
  for (const s of [-1, 1]) {
    box('lacquer', [x + s * (0.5 * w - 0.218), 0.424, z], [0.297, 0.843, d - 0.13], 'XxZz')
    box('brass', [x + s * (0.5 * w - 0.218), 0.078, z], [0.35, 0.146, d - 0.05])
  }
}
// A few conservative proxies for the rounded stone dais and its brass core.
for (const [x, , z] of planters) box('paint', [x, 0.394, z], [0.615, 0.788, 0.615], '', 0, false, true)
for (const [w, d] of [
  [4.96, 1.32],
  [4.25, 2.69],
  [3.44, 3.65],
  [2.18, 4.46],
  [1.15, 4.95],
])
  box('slate', [clockX, 0.14, clockZ], [w, 0.28, d], '', 0, false, true)
box('bronze', [clockX, 0.98, clockZ], [0.861, 1.81, 0.86], '', 0, false, true)
box('brass', [clockX, 2.532, clockZ], [1.47, 1.469, 1.47], '', 0, false, true)
export const hallBlocks = blocks
export const hallPlan: Layout = {
  solids: blocks,
  sun: [-1, 0.517, 0.326],
  power: [8.8, 6.5, 4.12],
  sky: [0.48, 0.67, 0.83],
  origin: [-9.45, 0.045, -9.47],
  spacing: [0.675, 0.672, 0.672],
  count: [29, 14, 34],
  density: 17,
}
