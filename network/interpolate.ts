import { angle, clamp, type Frame, type Tank, type Shot } from '../types'

// Interpolate a single snapshot apart. Never lerp a respawn across the map.
export class Timeline {
  latest?: Frame
  prior?: Frame
  stamp = 0
  push(frame: Frame) {
    this.prior = this.latest
    this.latest = frame
    this.stamp = performance.now()
    if (this.prior?.round !== frame.round) this.prior = undefined
  }
  sample(now: number) {
    const b = this.latest,
      a = this.prior
    if (!b || !a) return b
    const w = clamp((now - this.stamp) / 50, 0, 1)
    const mix = (x: number, y: number) => x + (y - x) * w
    const rot = (x: number, y: number) => x + angle(y - x) * w
    function vehicle(t: Tank) {
      const p = a!.tanks[t.id]
      if (t.dead || p.dead || p.name !== t.name || Math.hypot(t.x - p.x, t.z - p.z) > 9) return { ...t }
      return {
        ...t,
        x: mix(p.x, t.x),
        y: mix(p.y, t.y),
        z: mix(p.z, t.z),
        pitch: rot(p.pitch, t.pitch),
        yaw: rot(p.yaw, t.yaw),
        roll: rot(p.roll, t.roll),
        gun: rot(p.gun, t.gun),
        elevation: mix(p.elevation, t.elevation),
      }
    }
    const last = new Map(a.shots.map((s) => [s.id, s]))
    function projectile(s: Shot) {
      const p = last.get(s.id)
      return p ? { ...s, x: mix(p.x, s.x), y: mix(p.y, s.y), z: mix(p.z, s.z) } : s
    }
    return { ...b, tanks: b.tanks.map(vehicle), shots: b.shots.map(projectile) }
  }
}
