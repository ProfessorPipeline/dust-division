import type { Effect, Input, MapData, Pickup, Pos, Shot, Tank } from '../types'

/** These indices are also the compact weapon IDs in the network snapshots. */
export const names = [
  '73mm Armor Piercing Shells',
  'Twin 73s',
  'Guided Missile Lv. 1',
  'Laser Cannon Lv. 1',
  'Tactical Field Mortar',
  'Proximity Mine Lv. 1',
  'Remote Mines Lv. 1',
  'S.H.A.R.K.',
  'Sonic Blaster',
  'Combat Drone',
  'Tactical Field Nuclear Device',
  'Jet Pack X2',
  'Stealth Shield Lv. 1',
  'Repair Pack',
]
export const capacities = [0, 9, 3, 5, 3, 3, 3, 1, 3, 1, 1, 2, 1, 1]
// Penetration and splash are separated for the 73mm double-percussion tip.
const radii = [6, 4, 9, 0, 15, 10, 13, 16, 0, 0, 55]
const yields = [22, 19, 80, 0, 105, 98, 125, 137, 0, 0, 212]
const reload = [0.48, 0.18, 0.75, 0.52, 0.94, 0.64, 0.5, 0.55, 0.81, 0.55, 1, 0.32, 0.3]
export const daily = (utcMs = Date.now()) => 1 + (Math.floor(utcMs / 86400000) % 12)

type Damage = (victim: Tank, attacker: Tank, amount: number) => void
type Emit = (event: Effect) => void
interface Missile extends Shot {
  age: number
  target: number
  expires: number
}
const { sin, cos, hypot, atan2, min, max, abs } = Math
const point = (p: Pos, offset = 0): Pos => ({ x: p.x, y: p.y + offset, z: p.z })
const distance = (a: Pos, b: Pos) => hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const live = (t: Tank) => t.dead <= 0 && t.hp > 0
const enemy = (a: Tank, b: Tank) => a.team !== b.team && live(b)
const angle = (a: number) => atan2(sin(a), cos(a))
const clamp = (x: number, l: number, h: number) => min(h, max(l, x))

function target(t: Tank, others: Tank[], cone: number) {
  let lock: Tank | undefined,
    score = Infinity
  for (const other of others) {
    if (!enemy(t, other) || other.cloak > 0) continue
    const yaw = atan2(t.x - other.x, t.z - other.z),
      error = abs(angle(t.gun - yaw))
    const d = distance(t, other)
    if (error > cone + 1.5 / max(4, d) || d > 175) continue
    const cost = error * 90 + d * 0.25
    if (cost < score) {
      lock = other
      score = cost
    }
  }
  return lock
}

function autoElevation(t: Tank, weapon: number, aim?: Tank) {
  const range = aim ? max(2, hypot(aim.x - t.x, aim.z - t.z) - 2) : 36
  const dy = aim ? aim.y - t.y - 0.52 : 0
  if (weapon === 4) return 1.08
  if (weapon === 2 || weapon === 3 || weapon === 8) return clamp(atan2(dy, range), -0.72, 0.84)
  return clamp(atan2(dy, range) + range * (weapon === 10 ? 0.0031 : 0.001), -0.68, 0.78)
}

export class Arsenal {
  readonly map: MapData
  readonly pickups: Pickup[]
  readonly shots: Missile[] = []
  private serial = 0
  private nextPickup = 0
  private charges: { p: Pos; owner: number; delay: number }[] = []
  private secondary: boolean[] = []
  private tanks: Tank[] = []
  private damage: Damage = () => {}
  private emit: Emit = () => {}
  constructor(map: MapData) {
    this.map = map
    // First cycle always offers the full roster. Give the featured item several
    // extra pads. Reserve the nuclear pickup for a more exposed or elevated pad.
    const extra = [daily(), 13, 1, daily(), 2, 11, 8, 13]
    const ids = map.pickups.map((_, i) =>
      i < 13 ? 1 + ((i * 5 + map.index) % 13) : extra[(i - 13) % extra.length],
    )
    const high = map.pickups.reduce((best, p, i) => (p.y > map.pickups[best].y ? i : best), 0)
    const nuke = ids.indexOf(10)
    if (nuke >= 0) [ids[high], ids[nuke]] = [ids[nuke], ids[high]]
    this.pickups = map.pickups.map((p, i) => ({ ...point(p), weapon: ids[i], cooldown: 0 }))
  }

  clear(id: number) {
    this.secondary[id] = false
    this.charges = this.charges.filter((c) => c.owner !== id)
    for (let i = this.shots.length - 1; i >= 0; i--) if (this.shots[i].owner === id) this.shots.splice(i, 1)
  }

  private event(kind: string, t: Tank, weapon: number, pos: Pos, end?: Pos) {
    this.emit({ kind, owner: t.id, weapon, ...point(pos), end: end && point(end) })
  }

  private collect() {
    for (const p of this.pickups) {
      if (p.cooldown > 0) continue
      for (const tank of this.tanks) {
        if (!live(tank) || hypot(p.x - tank.x, p.z - tank.z) > 2.7 || abs(p.y - tank.y - 1.25) > 2.7) continue
        if (p.weapon === 13) {
          if (tank.hp >= 100) continue
          tank.hp = 100
        } else {
          if (tank.weapon === p.weapon && tank.ammo >= capacities[p.weapon]) continue
          tank.weapon = p.weapon
          tank.ammo = capacities[p.weapon]
        }
        p.cooldown = p.weapon === 10 ? 38 : p.weapon === daily() ? 7 : 12
        this.event('pickup', tank, p.weapon, point(tank, 1.3))
        break
      }
    }
  }

  private spawn(t: Tank, w: number, p: Pos, vx = 0, vy = 0, vz = 0, target = -1) {
    const lifetime = w === 9 ? 12 : w === 7 ? 8 : w === 5 || w === 6 ? 35 : w === 4 ? 6 : 4
    this.shots.push({
      owner: t.id,
      id: ++this.serial,
      weapon: w,
      ...point(p),
      vx,
      vy,
      vz,
      target,
      age: 0,
      expires: lifetime,
    })
  }

  private kick(t: Tank, x: number, z: number, power: number, up: number) {
    if (t.safe > 0 || t.super || !live(t)) return
    const mag = hypot(x, z) || 1
    t.vx += (x * power) / mag
    t.vz += (z * power) / mag
    t.vy = clamp(t.vy + up, up, 39)
    if (up > 8) t.roll += x > 0 ? 0.66 : -0.66
  }

  private blast(t: Tank, w: number, p: Pos, direct?: Tank) {
    const radius = radii[w],
      power = yields[w]
    const impulse = w === 10 ? 30 : w === 4 || w === 7 ? 16 : 6
    this.event(w === 10 ? 'nuke' : 'hit', t, w, p)
    for (const other of this.tanks) {
      if (!enemy(t, other) || other.safe > 0 || other.super) continue
      const d = distance(point(other, 1.05), p)
      if (other !== direct && d > radius) continue
      const factor = other === direct ? 1 : clamp(1.2 - d / radius, 0.15, 1)
      this.kick(other, other.x - p.x, other.z - p.z, impulse * factor, impulse * factor * 0.65)
      this.damage(other, t, Math.round(power * factor * (t.super ? 1.32 : 1)))
    }
  }

  private outside(p: Pos) {
    return max(abs(p.x), abs(p.z)) >= this.map.half || p.y <= this.map.height(p.x, p.z)
  }

  private collision(t: Tank, p: Pos, r: number) {
    return this.tanks.find(
      (e) => enemy(t, e) && hypot(e.x - p.x, e.z - p.z) < r && abs(e.y + 1.1 - p.y) < r * 0.82,
    )
  }

  private beam(t: Tank, w: number, from: Pos, direction: Pos, range: number) {
    const mag = hypot(direction.x, direction.y, direction.z) || 1
    const p = point(from)
    const x = direction.x / mag,
      y = direction.y / mag,
      z = direction.z / mag
    for (let i = 0; i < range; i++) {
      p.x += x
      p.y += y
      p.z += z
      if (this.outside(p)) break
      const victim = this.collision(t, p, 1.95)
      if (victim) {
        if (!victim.super && victim.safe <= 0) this.damage(victim, t, w === 9 ? 10 : 62)
        break
      }
    }
    this.event('beam', t, w, from, p)
  }

  private shoot(t: Tank, w: number, input: Input, lock?: Tank) {
    const dx = -sin(t.gun),
      dz = -cos(t.gun),
      ca = cos(t.elevation),
      sa = sin(t.elevation)
    const muzzle = { x: t.x + dx * 2.85 * ca, y: t.y + 1.72 + 2.85 * sa, z: t.z + dz * 2.85 * ca }
    const dir = { x: dx * ca, y: sa, z: dz * ca }
    if (w === 11) {
      t.vy = max(31, t.vy + 14)
      t.vx += dx * 9
      t.vz += dz * 9
      this.event('jet', t, w, t)
    } else if (w === 12) {
      t.cloak = 10
      this.event('cloak', t, w, point(t, 1.1))
    } else if (w === 8) {
      this.event('sonic', t, w, muzzle, {
        x: muzzle.x + dir.x * 31,
        y: muzzle.y + dir.y * 31,
        z: muzzle.z + dir.z * 31,
      })
      for (const e of this.tanks) {
        if (!enemy(t, e) || e.super || e.safe > 0) continue
        const d = distance(t, e)
        if (d > 33) continue
        const dot = ((e.x - t.x) * dir.x + (e.z - t.z) * dir.z + (e.y - t.y) * dir.y) / max(d, 0.1)
        if (dot < 0.69 && d > 4) continue
        this.kick(e, e.x - t.x, e.z - t.z, 46, 20)
        this.damage(e, t, Math.round(75 - d))
      }
    } else if (w === 3) {
      this.beam(t, w, muzzle, dir, 200)
    } else if (w === 5 || w === 6) {
      const x = clamp(t.x + sin(t.yaw) * 3, -this.map.half + 1, this.map.half - 1)
      const z = clamp(t.z + cos(t.yaw) * 3, -this.map.half + 1, this.map.half - 1)
      this.spawn(t, w, { x, z, y: this.map.height(x, z) + 0.28 })
    } else if (w === 9) {
      this.spawn(t, w, point(t, 4.2))
    } else if (w === 7) {
      this.spawn(t, w, point(t, 0.6), dx * 38, 0, dz * 38)
    } else if (w === 4) {
      // High arc with range selected by barrel lift in pro mode.
      const range = lock && !input.pro ? distance(t, lock) : clamp(50 + t.elevation * 57, 12, 95)
      const air = 1.85 + range / 92
      this.spawn(
        t,
        w,
        muzzle,
        (dx * max(0, range - 2.85 * ca)) / air,
        14 * air + (lock && !input.pro ? (lock.y - muzzle.y) / air : 0),
        (dz * max(0, range - 2.85 * ca)) / air,
      )
    } else {
      const speed = w === 1 ? 96 : w === 2 ? 78 : w === 10 ? 52 : 90
      for (const side of w === 1 ? [-0.65, 0.65] : [0]) {
        const p = { x: muzzle.x + dz * side, y: muzzle.y, z: muzzle.z - dx * side }
        this.spawn(t, w, p, dir.x * speed, dir.y * speed, dir.z * speed, lock?.id ?? -1)
      }
    }
    if ((w < 8 && w !== 3) || w === 9 || w === 10) this.event('shot', t, w, muzzle)
    t.cd = reload[w] * (t.bot && w === 0 ? 1.45 : 1)
    if (w !== 0 && --t.ammo <= 0) {
      t.weapon = 0
      t.ammo = 0
    }
  }

  private drone(s: Missile, t: Tank, dt: number) {
    const a = s.age * 2
    const p = { x: t.x + 4 * cos(a), z: t.z + 4 * sin(a), y: t.y + 6 + sin(a) }
    p.y = max(p.y, this.map.height(p.x, p.z) + 1.2)
    s.x += (p.x - s.x) * dt * 6
    s.y += (p.y - s.y) * dt * 6
    s.z += (p.z - s.z) * dt * 6
    // Three bolts 0.15s apart followed by a recharge pause.
    if (Math.floor((s.age - dt) / 0.15) === Math.floor(s.age / 0.15) || Math.floor(s.age / 0.15) % 9 > 2) return
    let best: Tank | undefined,
      range = 45
    for (const e of this.tanks) {
      if (!enemy(t, e) || e.cloak > 0) continue
      const r = distance(e, s)
      if (r < range) {
        best = e
        range = r
      }
    }
    if (best) this.beam(t, 9, s, { x: best.x - s.x, y: best.y + 1.1 - s.y, z: best.z - s.z }, 48)
  }

  private advance(s: Missile, dt: number, detonate: boolean) {
    const t = this.tanks[s.owner],
      w = s.weapon
    s.age += dt
    if (w === 9) {
      if (!live(t)) return false
      this.drone(s, t, dt)
      return s.age < s.expires
    }
    if (w === 5 || w === 6) {
      const trip = w === 5 ? s.age >= 1 && this.collision(t, s, 4.8) : detonate && s.age > 0.18
      if (trip) this.blast(t, w, s)
      return !trip && s.age < s.expires
    }
    if (w === 7) {
      if (detonate && s.age > 0.18) {
        this.blast(t, w, s)
        return false
      }
      const yaw = atan2(-s.vx, -s.vz)
      const a = yaw + clamp(angle(t.gun - yaw), -dt * 5, dt * 5)
      s.vx = -sin(a) * 38
      s.vz = -cos(a) * 38
    } else if (w === 2) {
      const lock = this.tanks[s.target]
      const locked = lock && enemy(t, lock) && lock.cloak <= 0
      const x = locked ? lock.x - s.x : -sin(t.gun) * cos(t.elevation)
      const z = locked ? lock.z - s.z : -cos(t.gun) * cos(t.elevation)
      const y = locked ? lock.y + 1.1 - s.y : sin(t.elevation)
      const mag = hypot(x, y, z) || 1
      const mix = min(1, dt * 11)
      s.vx += ((78 * x) / mag - s.vx) * mix
      s.vy += ((78 * y) / mag - s.vy) * mix
      s.vz += ((78 * z) / mag - s.vz) * mix
    } else s.vy -= dt * (w === 4 ? 28 : 16)

    // Bound the integration step in world units so thin ramps and tires cannot
    // be skipped by very fast shells.
    const n = max(1, Math.ceil((hypot(s.vx, s.vy, s.vz) * dt) / 1.1))
    for (let i = 0; i < n; i++) {
      s.x += (s.vx * dt) / n
      s.z += (s.vz * dt) / n
      s.y = w === 7 ? this.map.height(s.x, s.z) + 0.68 : s.y + (s.vy * dt) / n
      const victim = this.collision(t, s, w === 7 ? 2.45 : 2.08)
      if (victim || this.outside(s) || s.age >= s.expires) {
        if (w === 0) {
          if (victim && !victim.super && victim.safe <= 0) this.damage(victim, t, 18)
          this.event('percussion', t, w, s)
          this.charges.push({ p: point(s), owner: t.id, delay: 0.066 })
        } else this.blast(t, w, s, victim)
        return false
      }
    }
    return true
  }

  step(tanks: Tank[], inputs: Input[], dt: number, damage: Damage, emit: Emit) {
    this.tanks = tanks
    this.damage = damage
    this.emit = emit
    for (const p of this.pickups)
      if (p.cooldown > 0) {
        p.cooldown = max(0, p.cooldown - dt)
        if (!p.cooldown) {
          this.nextPickup++
          const w = this.nextPickup % 4 === 0 ? daily() : 1 + ((this.nextPickup * 7 + this.map.index) % 13)
          p.weapon = w === 10 && this.pickups.some((q) => q.weapon === 10 && q !== p) ? 13 : w
        }
      }
    for (let i = this.charges.length - 1; i >= 0; i--) {
      const c = this.charges[i]
      if ((c.delay -= dt) <= 0) {
        this.blast(tanks[c.owner], 0, c.p)
        this.charges.splice(i, 1)
      }
    }
    this.collect()
    const pressed = inputs.map((input, i) => input.secondary && !this.secondary[i])
    for (const t of tanks) {
      const input = inputs[t.id]
      if (!input || !live(t)) continue
      t.cloak = max(0, t.cloak - dt)
      t.cd = max(0, t.cd - dt)
      const w = input.shell ? 0 : t.weapon
      const lock = !input.pro || w === 2 ? target(t, tanks, w === 2 ? 0.37 : 0.105) : undefined
      if (!input.pro) t.elevation = autoElevation(t, w, lock)
      const remote =
        pressed[t.id] && this.shots.some((s) => s.owner === t.id && (s.weapon === 6 || s.weapon === 7))
      const utility = w === 11 || w === 12 || w === 9
      if (t.cd <= 0 && (input.fire || input.shell || (pressed[t.id] && utility && !remote)))
        this.shoot(t, w, input, lock)
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]
      if (!this.advance(s, dt, pressed[s.owner])) this.shots.splice(i, 1)
    }
    this.secondary = inputs.map((input) => input.secondary)
  }
}
