// The bow is -Z and local +X is starboard. Station 01 has two exterior plugs.
export const doors = {
  port: { sign: -1, code: '01L', name: '左舷', view: 'portHatch' },
  starboard: { sign: 1, code: '01R', name: '右舷', view: 'hatch' },
} as const
export type DoorSide = keyof typeof doors
export const doorSides: DoorSide[] = ['port', 'starboard']
export const isDoorSide = (s: unknown): s is DoorSide =>
  s === 'port' || s === 'starboard'
export const opposite = (side: DoorSide): DoorSide =>
  side === 'port' ? 'starboard' : 'port'
export const isDoorAction = (action: string) =>
  action === 'boarding' || action === 'closing'
export const doorView = (view: string | null) =>
  doorSides.find((side) => doors[side].view === view)
