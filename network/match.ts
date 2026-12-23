import { Physics } from '../physics/index'
import { mapData } from '../arenas/index'
import { Arsenal } from '../weapons/index'
import { BotManager } from '../bots/index'
import {
  type Tank,
  type Input,
  type Frame,
  type Tower,
  type Effect,
  neutral,
  teamName,
  rank,
  ranks,
  duration,
  limit,
  distance,
  clamp,
} from '../types'

const handles = ['Comet', 'Torque', 'Spike', 'Switch', 'Blitz', 'Ghost', 'Grizzly', 'Nitro']
export const dt = 1 / 60
export function clean(s: unknown, n = 18) {
  return typeof s === 'string'
    ? s
        .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '')
        .trim()
        .slice(0, n)
    : ''
}
export class Match {
  map
  physics
  weapons
  bots
  towers: Tower[]
  tanks: Tank[] = []
  inputs: Input[] = []
  feed: string[] = []
  effects: Effect[] = []
  score = [0, 0]
  tick = 0
  winner = 0
  endTick = 0
  assists = Array.from({ length: 8 }, () => new Map<number, number>())
  constructor(
    index: number,
    public round = 1,
  ) {
    this.map = mapData(index)
    this.physics = new Physics(this.map)
    this.weapons = new Arsenal(this.map)
    this.bots = new BotManager(this.map)
    this.towers = this.map.towers.map(({ x, z }) => ({ x, z, owner: 0, progress: 0 }))
    for (let id = 0; id < 8; id++) {
      const team = id < 4 ? 1 : -1
      this.tanks.push({
        id,
        team,
        bot: true,
        name: handles[id],
        points: 0,
        kills: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        hp: 100,
        dead: 0,
        safe: 0,
        gun: 0,
        elevation: 0,
        weapon: 0,
        ammo: 0,
        cd: 0,
        cloak: 0,
        yaw: 0,
        pitch: 0,
        roll: 0,
        steer: 0,
        wheels: [0, 0, 0, 0],
        grounded: true,
        charge: 0,
        super: false,
      })
      this.spawn(id)
    }
    this.log('Capture the light towers • First to ' + limit)
  }
  spawn(id: number) {
    const t = this.tanks[id],
      yaw = t.team > 0 ? 0 : Math.PI
    const x = [-7, 7, -21, 21][id % 4],
      z = t.team * this.map.half * 0.78
    Object.assign(t, {
      x,
      y: this.map.height(x, z),
      z,
      yaw,
      gun: yaw,
      elevation: 0.03,
      weapon: 0,
      ammo: 0,
      cd: 0.23,
      cloak: 0,
      hp: 100,
      dead: 0,
      safe: 2,
    })
    this.physics.reset(t)
    this.inputs[id] = { ...neutral(), aim: yaw }
    this.assists[id].clear()
  }
  seat(team: number) {
    const slots = this.tanks.filter((t) => t.bot),
      balance = slots.filter((t) => t.team === 1).length >= slots.length / 2 ? 1 : -1
    return slots.find((t) => t.team === (team || balance))?.id ?? -1
  }
  join(id: number, name: string, points = 0, kills = 0) {
    this.weapons.clear(id)
    this.spawn(id)
    Object.assign(this.tanks[id], { bot: false, name: clean(name) || 'Pilot ' + (id + 1), points, kills })
    this.log(this.tanks[id].name + ' joined ' + teamName(this.tanks[id].team))
  }
  leave(id: number) {
    this.log(this.tanks[id].name + ' left')
    this.weapons.clear(id)
    this.spawn(id)
    for (const a of this.assists) a.delete(id)
    Object.assign(this.tanks[id], { bot: true, name: handles[id], points: 0, kills: 0 })
  }
  next(rotate: boolean) {
    const n = new Match((this.map.index + Number(rotate)) % 8, this.round + 1)
    for (const t of this.tanks) if (!t.bot) n.join(t.id, t.name)
    return n
  }
  log(message: string) {
    this.feed.push(message)
    if (this.feed.length > 24) this.feed.shift()
  }
  award = (t: Tank, p: number, reason: string) => {
    const prev = rank(t.points)
    t.points += p
    if (reason && !t.bot && p >= 4) this.log(t.name + ' • ' + reason + ' +' + p)
    if (rank(t.points) > prev) this.log(t.name + ' promoted: ' + ranks[rank(t.points)])
  }
  damage = (victim: Tank, killer: Tank, amount: number) => {
    if (victim.dead || victim.safe > 0 || victim.super || killer.team === victim.team || amount <= 0) return
    victim.hp = Math.max(0, victim.hp - amount)
    this.assists[victim.id].set(killer.id, this.tick)
    if (victim.hp > 0) return
    victim.dead = 3
    victim.cloak = 0
    killer.kills++
    this.award(killer, 10, '')
    for (const [id, tick] of this.assists[victim.id])
      if (id !== killer.id && this.tick - tick < 480) this.award(this.tanks[id], 4, 'assist')
    this.log(killer.name + ' causing explosion • ' + victim.name)
    this.emit({ kind: 'boom', owner: killer.id, weapon: 0, x: victim.x, y: victim.y + 1, z: victim.z })
  }
  emit = (e: Effect) => {
    if (this.effects.length < 150) this.effects.push(e)
  }
  get time() {
    return Math.max(0, duration - Math.floor(this.tick / 60))
  }
  get finished() {
    return this.winner !== 0 && this.tick >= this.endTick
  }
  step() {
    this.tick++
    if (this.winner) return
    for (const t of this.tanks) {
      if (t.dead > 0) {
        t.dead = Math.max(0, t.dead - dt)
        if (t.dead < 1e-6) this.spawn(t.id)
        else continue
      }
      t.safe = Math.max(0, t.safe - dt)
      if (t.bot)
        this.inputs[t.id] = this.bots.drive(t, this.tanks, this.towers, this.weapons.pickups, this.tick * dt, dt)
    }
    this.physics.step(this.tanks, this.inputs, dt, this.award, this.damage)
    for (const t of this.tanks) {
      const c = this.inputs[t.id]
      t.gun = c.pro ? c.aim : t.yaw
      t.elevation = c.pro ? c.pitch : 0.03
    }
    this.weapons.step(this.tanks, this.inputs, dt, this.damage, this.emit)
    let blue = 0,
      red = 0
    for (const b of this.towers) {
      const nearby = this.tanks.filter(
        (t) => !t.dead && distance(t, b) <= 7 && t.y < this.map.height(b.x, b.z) + 6,
      )
      const team = nearby[0]?.team
      if (team && nearby.every((t) => t.team === team)) {
        b.progress = clamp(b.progress + team * dt * 0.85, -1, 1)
        if (b.owner !== team && b.progress === team) {
          b.owner = team
          this.log(teamName(team) + ' captured a Light Tower')
          for (const t of nearby) this.award(t, 8, 'tower')
        }
      }
      if (b.owner === 1) blue++
      if (b.owner === -1) red++
    }
    if (this.tick % 60 === 0 && blue !== red) this.score[blue > red ? 0 : 1]++
    if (this.time <= 0 || Math.max(...this.score) >= limit) {
      this.winner = this.score[0] === this.score[1] ? 2 : this.score[0] > this.score[1] ? 1 : -1
      this.endTick = this.tick + 60 * 8
      this.log(this.winner === 2 ? 'Draw' : teamName(this.winner) + ' wins!')
    }
  }
  frame(): Frame {
    return {
      map: this.map.index,
      round: this.round,
      time: this.time,
      winner: this.winner,
      score: this.score,
      feed: this.feed,
      tanks: this.tanks,
      towers: this.towers,
      pickups: this.weapons.pickups,
      shots: this.weapons.shots,
      effects: this.effects.splice(0),
    }
  }
}
