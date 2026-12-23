export interface XZ {
  x: number
  z: number
}
export interface Pos extends XZ {
  y: number
}
export interface MapData {
  index: number
  half: number
  grip: number
  height(x: number, z: number): number
  base(x: number, z: number): number
  towers: XZ[]
  pickups: Pos[]
  ramps: (XZ & { w: number; d: number; h: number; dir: number })[]
}
export interface Tower extends XZ {
  owner: number
  progress: number
} // -1 red, 1 blue, 0 neutral. progress -1..1
export interface Pickup extends Pos {
  weapon: number
  cooldown: number
}
export interface Input {
  shell?: boolean
  drive: number
  steer: number
  jump: boolean
  boost: boolean
  fire: boolean
  secondary: boolean
  pro: boolean
  aim: number
  pitch: number
}
export interface Tank extends Pos {
  id: number
  name: string
  team: number
  bot: boolean
  hp: number
  dead: number
  safe: number
  points: number
  kills: number
  vx: number
  vy: number
  vz: number
  yaw: number
  pitch: number
  roll: number
  steer: number
  wheels: number[]
  grounded: boolean
  charge: number
  super: boolean
  gun: number
  elevation: number
  weapon: number
  ammo: number
  cd: number
  cloak: number
}
export interface Shot extends Pos {
  id: number
  owner: number
  weapon: number
  vx: number
  vy: number
  vz: number
}
export interface Effect extends Pos {
  kind: string
  owner: number
  weapon: number
  end?: Pos
}
export interface Frame {
  map: number
  round: number
  time: number
  winner: number
  score: number[]
  feed: string[]
  tanks: Tank[]
  towers: Tower[]
  shots: Shot[]
  pickups: Pickup[]
  effects: Effect[]
}
export interface RoomInfo {
  map: number
  room: number
  count: number
  blue: number
  red: number
  time: number
  score: number[]
}
export type Join = { name: string; team: number; room: number }
export const neutral = (): Input => ({
  drive: 0,
  steer: 0,
  jump: false,
  boost: false,
  fire: false,
  secondary: false,
  pro: false,
  aim: 0,
  pitch: 0.03,
})
export const duration = 240,
  limit = 120
export const ranks = ['Tank Recruit', 'Tank Gunner', 'Stunt Ace', 'Armageddon Commander']
export const rank = (points: number) => +(points >= 25) + +(points >= 80) + +(points >= 180)
export function teamName(team: number) {
  return team === 1 ? 'Blue' : team === -1 ? 'Red' : 'Draw'
}
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const distance = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z)
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
