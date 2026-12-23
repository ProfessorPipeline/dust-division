import { Body, RaycastVehicle, Sphere, Vec3, World, type WheelInfo } from 'cannon-es'
import type { Input, MapData, Tank } from '../types'

const G = 27,
  MASS = 620,
  RADIUS = 0.66,
  REST = 0.57,
  STIFFNESS = 55
const SAG = G / (4 * STIFFNESS)
const { sin, cos, abs, atan2, hypot, min, max, exp, PI } = Math
const TAU = 2 * PI
const limit = (v: number, n: number) => max(-n, min(n, v))
const angle = (v: number) => atan2(sin(v), cos(v))
type Award = (t: Tank, points: number, reason: string) => void
type Damage = (victim: Tank, attacker: Tank, amount: number) => void

// The arena is a single valued height field, including the ramp decks. A vertical
// ray has an exact intersection, with no triangulation or grid edge ambiguity.
class StuntCar extends RaycastVehicle {
  constructor(
    readonly map: MapData,
    world: World,
  ) {
    // Rounded contact hull lets two cars graze each other even while spinning.
    const chassisBody = new Body({
      mass: MASS,
      shape: new Sphere(1.71),
      angularDamping: 0,
      linearDamping: 0,
      allowSleep: false,
    })
    super({ chassisBody, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 })
    for (const x of [-1.32, 1.32])
      for (const z of [-1.22, 1.22]) {
        this.addWheel({
          chassisConnectionPointLocal: new Vec3(x, 0, z),
          directionLocal: new Vec3(0, -1, 0),
          axleLocal: new Vec3(1, 0, 0),
          isFrontWheel: z < 0,
          radius: RADIUS,
          suspensionRestLength: REST,
          maxSuspensionTravel: 0.46,
          suspensionStiffness: STIFFNESS,
          dampingCompression: 4.7,
          dampingRelaxation: 3.6,
        })
      }
    // Step suspension explicitly, so traction and mid-air control can use the
    // same input sample as the chassis integration.
    world.addBody(chassisBody)
  }
  private jumpHeld = false
  private buffer = 0
  private coyote = 0
  private airtime = 0
  private startY = 0
  private chain = 0
  private comboTime = 0
  private spins = 0
  private axis: 'pitch' | 'roll' = 'pitch'
  private target = 0
  private forced = false
  private lastRoll = 0
  private previousFloor = 0
  private terrainVy = 0
  private lockout = 0
  private yaw = 0
  private tireHeights = [0, 0, 0, 0]
  private push = new Vec3()
  private moment = new Vec3()
  reset(t: Tank) {
    this.jumpHeld = false
    this.forced = false
    this.lastRoll = 0
    this.buffer =
      this.coyote =
      this.airtime =
      this.chain =
      this.comboTime =
      this.spins =
      this.target =
      this.lockout =
        0
    this.previousFloor = this.startY = t.y
    Object.assign(t, {
      vx: 0,
      vy: 0,
      vz: 0,
      pitch: 0,
      roll: 0,
      steer: 0,
      grounded: true,
      charge: 0,
      super: false,
      wheels: [0, 0, 0, 0],
    })
    const b = this.chassisBody
    b.angularVelocity.setZero()
    b.velocity.setZero()
    b.position.set(t.x, t.y, t.z)
    b.force.setZero()
    b.torque.setZero()
    b.collisionFilterMask = -1
  }
  override castRay(w: WheelInfo): number {
    const { x, z } = w.chassisConnectionPointLocal,
      p = this.chassisBody.position
    const a = this.yaw,
      src = w.chassisConnectionPointWorld
    src.set(p.x + cos(a) * x + sin(a) * z, p.y + RADIUS + REST - SAG, p.z - sin(a) * x + cos(a) * z)
    const h = this.map.height(src.x, src.z)
    const r = w.raycastResult
    r.reset()
    r.hitPointWorld.set(src.x, h, src.z)
    r.distance = src.y - h
    // A ramp's cliff face is not a contact until its deck is reachable.
    w.isInContact = r.hasHit = r.distance >= -0.55 && r.distance <= REST + RADIUS + 0.13
    w.clippedInvContactDotSuspension = 1
    w.suspensionRelativeVelocity = this.chassisBody.velocity.y - this.terrainVy
    w.suspensionLength = w.isInContact ? REST + limit(r.distance - RADIUS - REST, 0.46) : REST + 0.13
    return w.isInContact ? r.distance : -1
  }
  private gain(t: Tank, n: number, award: Award) {
    if (t.super) return
    t.charge = min(100, max(0, t.charge + n))
    if (t.charge >= 100) {
      t.super = true
      award(t, 15, 'Supercharge!')
    }
  }
  private touchdown(t: Tank, award: Award) {
    const clean = abs(angle(t.pitch)) < 0.9 && abs(angle(t.roll)) < 0.9
    if (clean && this.spins) {
      this.chain = this.comboTime > 0 ? min(4, this.chain + 1) : 1
      this.comboTime = 3.5
      this.gain(t, 24 * this.spins + 6 * this.chain, award)
      award(t, 5 * this.spins + 3 * this.chain, 'Stunt chain ×' + this.chain)
    } else if (!clean) {
      this.chain = 0
    }
    this.airtime = this.spins = this.target = 0
    this.forced = false
    // Shortest arc to upright, even after several full revolutions.
    t.pitch = angle(t.pitch)
    t.roll = angle(t.roll)
  }
  private rotate(t: Tank, dt: number, pitchRate: number, rollRate: number, yawRate: number) {
    // Servo torque, projected into the chassis heading frame. A spherical
    // collision hull has isotropic inertia and never kicks the camera sideways.
    const b = this.chassisBody,
      c = cos(t.yaw),
      s = sin(t.yaw)
    const w = b.angularVelocity,
      k = b.inertia.x / dt
    this.moment.set(
      limit(c * pitchRate + s * rollRate - w.x, dt * 76) * k,
      limit(yawRate - w.y, dt * 26) * k,
      limit(-s * pitchRate + c * rollRate - w.z, dt * 76) * k,
    )
    b.applyTorque(this.moment)
  }
  drive(t: Tank, u: Input, dt: number, award: Award) {
    const b = this.chassisBody
    b.collisionFilterMask = -1
    b.position.set(t.x, t.y, t.z)
    b.velocity.set(t.vx, t.vy, t.vz)
    b.quaternion.setFromEuler(t.pitch, t.yaw, t.roll, 'YXZ')
    b.aabbNeedsUpdate = true
    const floor = this.map.height(t.x, t.z)
    // A lateral explosive impulse kicks the body off its roll axis. Follow
    // through with the tumble, but don't credit a forced spin as a trick.
    const kick = t.roll - this.lastRoll
    if (t.grounded && t.vy >= 19 && abs(kick) > 0.45) {
      this.forced = true
      this.axis = 'roll'
      this.target = TAU * Math.sign(kick)
      this.coyote = 0
      this.lockout = 0.15
    }
    this.yaw = t.yaw
    this.comboTime -= dt
    this.buffer -= dt
    this.lockout -= dt
    if (t.super) {
      t.charge = max(0, t.charge - 8 * dt)
      if (t.charge <= 54) t.super = false
    }
    if (u.jump && !this.jumpHeld) this.buffer = 0.14
    this.jumpHeld = u.jump
    const fx = -sin(t.yaw),
      fz = -cos(t.yaw)
    const forward = t.vx * fx + t.vz * fz,
      side = t.vx * fz - t.vz * fx
    const speed = hypot(t.vx, t.vz)
    this.terrainVy = limit((floor - this.previousFloor) / dt, min(24, speed * 1.12))
    this.previousFloor = floor
    const H = this.tireHeights
    let contacts = 0
    for (let i = 0; i < 4; i++) {
      const wheel = this.wheelInfos[i]
      this.castRay(wheel)
      const h = wheel.raycastResult.hitPointWorld.y
      H[i] = floor + limit(h - floor, 1.55)
      if (wheel.isInContact) contacts++
    }
    const contact = t.y - floor < 0.27 && (contacts >= 1 || t.y - floor < 0.04)
    const grounded = contact && this.lockout <= 0 && t.vy - this.terrainVy < 5
    if (grounded) {
      if (this.airtime > 0) this.touchdown(t, award)
      this.coyote = 0.09
      this.startY = t.y
    } else this.coyote -= dt

    const k = t.super ? 1.18 : t.charge * 0.01
    const jump = this.buffer > 0 && this.coyote > 0 && t.vy < 19
    if (jump) {
      this.buffer = this.coyote = 0
      this.lockout = 0.16
      const jumpSpeed = 17.6 + k * 5.7 + min(7, max(0, t.vy) * 0.55)
      b.applyImpulse(this.push.set(0, MASS * (jumpSpeed - t.vy), 0))
    }
    t.grounded = grounded && !jump
    const steer = u.jump && !t.grounded ? 0 : u.steer
    t.steer += (steer - t.steer) * (1 - exp(-16 * dt))
    this.setSteeringValue(t.steer * 0.46, 0)
    this.setSteeringValue(t.steer * 0.46, 2)
    let pitchRate = 0,
      rollRate = 0,
      yawRate = 0
    let drive = 0,
      grip = 0
    if (t.grounded) {
      this.updateSuspension(dt)
      let support = 0
      for (const wheel of this.wheelInfos) support += wheel.suspensionForce
      // The four rays distribute the spring load. Limit lift at discontinuities
      // and use the centre skid plate on convex terrain.
      const lift = limit(support / MASS, 155)
      b.applyImpulse(this.push.set(0, MASS * lift * dt, 0))
      const top = (u.boost ? 35 : 29) + 14 * k
      const target = u.drive * top * (u.drive < 0 ? 0.69 : 1)
      const accel = u.drive * forward < 0 ? 88 : u.drive ? 56 + 32 * k : 31
      drive = limit(target - forward, accel * dt * (0.6 + 0.4 * this.map.grip))
      grip = 10.4 * this.map.grip * (u.boost ? 0.67 : 1)
      yawRate = t.steer * (2.85 - 0.8 * min(1, speed / 39))
      const slope = Math.atan((H[0] + H[2] - H[1] - H[3]) / 4.88)
      const camber = Math.atan((H[2] + H[3] - H[0] - H[1]) / 5.28)
      pitchRate = limit(angle(slope + drive * 0.046 - t.pitch) * 13, 12)
      rollRate = limit(angle(camber + limit(side * 0.017, 0.17) - t.roll) * 13, 12)
      const drift = abs(side) > 4 && speed > 13 && abs(u.steer) > 0.4
      this.gain(t, dt * (drift ? min(23, 9 + abs(side)) : -2.2), award)
    } else {
      if (!this.airtime && floor - this.map.base(t.x, t.z) > 0.5 && speed > 14) {
        this.gain(t, 9, award)
      }
      this.airtime += dt
      this.gain(t, dt * 8, award)
      if (!t.super && this.lockout <= 0 && t.y - this.startY > 12.2) this.gain(t, 100, award)
      // Initiate a complete rotation only when enough flight time remains.
      // Keep yaw stable during flips so landing is easy to line up.
      const vy = b.velocity.y
      const remaining = (vy + Math.sqrt(vy * vy + 2 * G * max(0, t.y - floor))) / G
      if (this.target && abs(this.target - t[this.axis]) < 0.095) {
        if (!this.forced) this.spins++
        this.forced = false
        t[this.axis] -= this.target
        this.target = 0
      }
      if (
        !this.target &&
        u.jump &&
        this.airtime > 0.1 &&
        remaining > 0.9 &&
        (abs(u.drive) > 0.2 || abs(u.steer) > 0.2)
      ) {
        this.axis = abs(u.steer) >= abs(u.drive) ? 'roll' : 'pitch'
        this.target = TAU * Math.sign(this.axis === 'roll' ? u.steer : -u.drive)
      }
      const home = this.target ? 0 : limit(vy * 0.012, 0.2)
      pitchRate = limit(((this.axis === 'pitch' && this.target ? this.target : home) - t.pitch) * 19, 9.1)
      rollRate = limit(((this.axis === 'roll' ? this.target : 0) - t.roll) * 19, 9.1)
      if (!u.jump && !this.target) {
        yawRate = t.steer * 1.8
        drive = limit((29 + 14 * k) * u.drive - forward, dt * 9)
      }
      grip = 0.18
    }
    const friction = side * (exp(-grip * dt) - 1)
    b.applyImpulse(this.push.set((fx * drive + fz * friction) * MASS, 0, (fz * drive - fx * friction) * MASS))
    this.rotate(t, dt, pitchRate, rollRate, yawRate)
  }
  finish(t: Tank, dt: number) {
    const b = this.chassisBody,
      v = b.velocity,
      p = b.position,
      w = b.angularVelocity
    const c = cos(t.yaw),
      s = sin(t.yaw)
    t.pitch += (c * w.x - s * w.z) * dt
    t.roll += (s * w.x + c * w.z) * dt
    this.lastRoll = t.roll
    t.yaw = angle(t.yaw + w.y * dt)
    const lim = this.map.half - 1.72
    if (abs(p.x) > lim) {
      p.x = limit(p.x, lim)
      v.x *= -0.42
    }
    if (abs(p.z) > lim) {
      p.z = limit(p.z, lim)
      v.z *= -0.42
    }
    const height = this.map.height
    const step = max(1.05, hypot(t.x - p.x, t.z - p.z) * 1.25)
    const roof = max(t.y, this.previousFloor) + step
    if (height(p.x, p.z) > roof) {
      if (height(p.x, t.z) > roof) {
        p.x = t.x
        v.x *= -0.26
      }
      if (height(p.x, p.z) > roof) {
        p.z = t.z
        v.z *= -0.26
      }
    }
    const floor = height(p.x, p.z)
    if (p.y < floor - 0.14) {
      p.y = floor - 0.14
      // Small landing compression, generous takeoff along rising slopes.
      v.y = max(v.y, min(22, max(0, (floor - this.previousFloor) / dt)))
    }
    t.x = p.x
    t.y = p.y
    t.z = p.z
    t.vx = limit(v.x, 65)
    t.vz = limit(v.z, 65)
    t.vy = limit(v.y, 42)
    for (let i = 0; i < 4; i++) {
      const wheel = this.wheelInfos[i].chassisConnectionPointLocal
      const offset = this.tireHeights[i] - t.y + wheel.z * sin(t.pitch) - wheel.x * sin(t.roll)
      const desired = t.grounded ? limit(offset, 0.28) : -0.24
      t.wheels[i] += (desired - t.wheels[i]) * (1 - exp(-25 * dt))
    }
  }
}

export class Physics {
  private world = new World({ gravity: new Vec3(0, -G, 0) })
  private cars: StuntCar[] = []
  private cooldown = new Map<number, number>()
  constructor(private map: MapData) {
    this.world.defaultContactMaterial.friction = 0.05
    this.world.defaultContactMaterial.restitution = 0.31
  }
  reset(t: Tank) {
    const car = (this.cars[t.id] ??= new StuntCar(this.map, this.world))
    car.reset(t)
  }
  step(tanks: Tank[], inputs: Input[], dt: number, award: Award, damage: Damage) {
    for (const t of tanks) {
      if (!this.cars[t.id]) this.reset(t)
      const car = this.cars[t.id]
      if (t.dead > 0) {
        car.chassisBody.collisionFilterMask = 0
        continue
      }
      car.drive(t, inputs[t.id], dt, award)
    }
    this.world.step(dt)
    for (const t of tanks) if (t.dead <= 0) this.cars[t.id].finish(t, dt)
    for (const a of tanks) {
      if (!a.super || a.dead > 0) continue
      for (const b of tanks) {
        if (b.team === a.team || b.super || b.dead > 0 || b.safe > 0) continue
        const dx = b.x - a.x,
          dz = b.z - a.z,
          d = hypot(dx, b.y - a.y, dz)
        const key = a.id * 100 + b.id
        if (d > 3.64 || (this.cooldown.get(key) ?? 0) > this.world.time) continue
        this.cooldown.set(key, this.world.time + 0.7)
        b.vx += (23 * dx) / max(d, 0.01)
        b.vz += (23 * dz) / max(d, 0.01)
        b.vy = max(b.vy, 12)
        damage(b, a, 65)
      }
    }
  }
}
