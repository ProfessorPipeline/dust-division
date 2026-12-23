import {
  type Input,
  type Tank,
  type Tower,
  type Pickup,
  type MapData,
  type XZ,
  neutral,
  distance,
  angle,
  clamp,
} from '../types'

/** One independent driver and gunner per bot. Detours have timeouts, so a
 * pickup across a ravine cannot permanently pull a driver off an objective. */
export class BotManager {
  brains = Array.from({ length: 8 }, (_, id) => ({
    goal: null as XZ | null,
    until: 0,
    next: 2 + id * 1.35,
    stuck: 0,
    escape: 0,
    jump: 0,
    scan: 0,
  }))
  constructor(readonly map: MapData) {}
  drive(t: Tank, all: Tank[], posts: Tower[], items: Pickup[], time: number, dt: number): Input {
    const b = this.brains[t.id],
      cmd = neutral()
    if (t.dead) return cmd
    const nearest = <T extends XZ>(a: T[]) => a.sort((p, q) => distance(t, p) - distance(t, q))[0]
    const foe = nearest(all.filter((e) => e.team !== t.team && !e.dead && !e.cloak && !e.safe))
    if (foe) {
      const d = distance(t, foe),
        v = t.weapon === 3 ? 0 : d / 90
      const x = foe.x + foe.vx * v - t.x,
        z = foe.z + foe.vz * v - t.z
      const error = 0.037 * Math.sin(time * 3.1 + t.id * 11)
      const g = Math.atan2(-x, -z) + error
      cmd.aim = t.gun + clamp(angle(g - t.gun), -4.9 * dt, 4.9 * dt)
      cmd.pro = true
      cmd.pitch = clamp(
        Math.atan2(foe.y - t.y - 0.42, Math.hypot(x, z)) + (t.weapon === 3 ? 0 : d * 0.001) + error * 0.4,
        -0.65,
        0.85,
      )
      cmd.fire =
        Math.abs(angle(g - cmd.aim)) < 0.12 &&
        d < (t.weapon === 8 ? 20 : 70) &&
        Math.sin(time * 1.96 + t.id) > -0.58
      if ([5, 6, 9, 11, 12].includes(t.weapon)) cmd.fire = true
      cmd.secondary = Math.sin(time * 2.35 + t.id) > 0.87
    }
    const slot = ((t.id % 4) + Math.floor(time / 28)) % posts.length
    let goal: XZ = posts[slot]
    if (posts[slot].owner === t.team) {
      goal = nearest(posts.filter((p) => p.owner !== t.team)) ?? foe ?? goal
    }
    if (time > b.next) {
      b.next = time + 6 + Math.random() * 5
      const supply = nearest(items.filter((p) => p.cooldown <= 0 && (p.weapon !== 13 || t.hp < 80)))
      const jump = nearest(this.map.ramps.filter((r) => (r.z - t.z) * r.dir > 3))
      if (jump && distance(t, jump) < 37 && Math.random() < 0.54) b.goal = jump
      else b.goal = supply && distance(t, supply) < 40 ? supply : null
      b.until = time + 3.8
    }
    if (
      b.goal &&
      (time > b.until || distance(t, b.goal) < 2.4 || ('cooldown' in b.goal && Number(b.goal.cooldown) > 0))
    )
      b.goal = null
    if (b.goal) goal = b.goal
    const d = distance(t, goal)
    const speed = Math.hypot(t.vx, t.vz)
    b.stuck = speed < 3 && d > 8 ? b.stuck + dt : 0
    if (b.stuck > 1) {
      b.escape = time + 0.78
      b.stuck = 0
    }
    const delta = angle(Math.atan2(t.x - goal.x, t.z - goal.z) - t.yaw)
    cmd.steer = clamp(delta * 1.75, -1, 1)
    cmd.drive = d < 5 && !b.goal ? 0 : Math.abs(delta) > 1.3 ? 0.24 : d < 10 ? 0.56 : 1
    if (d < 5 && !b.goal && speed > 3) cmd.drive = -0.6
    if (time < b.escape) {
      cmd.drive = -1
      cmd.steer = t.id % 2 ? 1 : -1
    }
    const ramp = this.map.ramps.some(
      (r) => Math.abs(t.x - r.x) < r.w / 2 && Math.abs(t.z - r.z) < r.d * 0.43 && r.dir * t.vz > 6,
    )
    if (
      t.grounded &&
      time > b.jump + 2.6 &&
      (ramp || b.escape > time || (speed > 12 && Math.random() < dt * 0.13))
    )
      b.jump = time
    cmd.jump = b.jump > 0 && time - b.jump < 0.14
    cmd.boost = d > 32 && Math.abs(delta) < 0.28
    return cmd
  }
}
