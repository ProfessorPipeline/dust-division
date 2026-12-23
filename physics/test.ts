import assert from 'node:assert/strict'
import { Match, dt } from '../network/match'
import { neutral, type Tank } from '../types'

/** These use the actual match clock and the centre of Grass 1's level tower pad. */
export function physicsTests() {
  const match = new Match(0)
  for (const t of match.tanks) match.join(t.id, 'Test' + t.id)
  const t = match.tanks[0]
  function respawn(t: Tank, x = 0, z = 0) {
    Object.assign(t, {
      x,
      y: match.map.height(x, z),
      z,
      yaw: 0,
      safe: 0,
      weapon: 0,
      ammo: 0,
      cd: 0,
      dead: 0,
      hp: 100,
    })
    match.physics.reset(t)
    match.inputs[t.id] = neutral()
  }
  function step(n: number) {
    for (let i = 0; i < n; i++) match.step()
  }
  // Roll from a standstill, then repeat. Top speed, jump height and airtime
  // scale with prior tricks and supercharge must turn itself back off.
  respawn(t)
  let lastHeight = 0
  for (let jump = 0; jump < 3; jump++) {
    const u = match.inputs[0]
    u.jump = true
    u.steer = 1
    let peak = 0,
      rotation = 0
    const base = match.map.height(t.x, t.z)
    for (let i = 0; i < 180; i++) {
      step(1)
      rotation = Math.max(rotation, Math.abs(t.roll))
      peak = Math.max(peak, t.y - base)
      if (t.grounded) break
    }
    assert.ok(t.grounded && rotation > 5.6, 'Complete a barrel roll')
    assert.ok(peak > lastHeight + 1, 'Stunts increase launch height')
    lastHeight = peak
    u.jump = false
    u.steer = 0
    step(16)
  }
  assert.ok(t.super && t.charge > 90 && t.points >= 30, 'Supercharge after three spins')
  match.damage(t, match.tanks[4], 60)
  assert.equal(t.hp, 100, 'Supercharge blocks weapon damage')
  step(6 * 60)
  assert.ok(!t.super && t.charge <= 54, 'Supercharge drains')
  match.damage(t, match.tanks[4], 60)
  assert.equal(t.hp, 40, 'Ordinary damage resumes')
  respawn(t)
  match.inputs[0].drive = 1
  match.inputs[0].jump = true
  step(4)
  match.inputs[0].jump = false
  step(25)
  assert.ok(!t.grounded && Math.abs(t.pitch) < 0.5, 'A tapped jump does not force a flip')
  for (const drive of [-1, 1]) {
    respawn(t)
    const u = match.inputs[0]
    u.jump = true
    u.drive = drive
    step(31) // Six ticks to disambiguate a tap from a held stunt.
    assert.ok(-drive * t.pitch > 2.7, 'Flip direction follows drive input')
    u.drive = 0
    u.jump = false
    step(80)
    assert.ok(t.grounded && Math.abs(t.pitch) < 0.2 && t.charge > 30, 'Clean landing')
  }
  // Shoot a real sonic pulse into a stationary tank and observe its tumble.
  const e = match.tanks[4]
  respawn(e, 0, 4)
  respawn(t, 0, -4)
  e.weapon = 8
  e.ammo = 1
  match.inputs[4].fire = true
  step(1)
  match.inputs[4].fire = false
  assert.ok(t.vy >= 19 && t.vz < -25, 'Sonic launch')
  step(20)
  assert.ok(!t.grounded && Math.abs(t.roll) > 2.7, 'Sonic barrel roll')
  step(180)
  assert.ok(Math.abs(t.roll) < 0.8 && Math.abs(t.pitch) < 0.8, 'Auto-right after a forced flip')

  // Isolate suspension and engine from weapon and bot interactions.
  function run(n: number) {
    for (let i = 0; i < n; i++) match.physics.step(match.tanks, match.inputs, dt, match.award, match.damage)
  }
  respawn(e, 60, -60)
  respawn(match.tanks[1], -60, -60)
  respawn(t, 9, 65)
  match.inputs[0].drive = 1
  run(103)
  assert.ok(!t.grounded && t.y > match.map.height(t.x, t.z) + 3, 'Launch from a ramp without jumping')
  respawn(t)
  match.inputs[0].drive = 1
  match.inputs[0].steer = 1
  run(240)
  assert.ok(t.charge > 15, 'Long drifts earn charge')
  function speed(charge: number) {
    respawn(t, 0, 26)
    t.charge = charge
    match.inputs[0].drive = 1
    run(40)
    return Math.hypot(t.vx, t.vz)
  }
  assert.ok(speed(90) > speed(0) + 7, 'Charge boosts speed')
  respawn(t, 0, 4)
  respawn(e, 0, -3)
  t.super = true
  t.charge = 100
  t.vz = -36
  run(10)
  assert.ok(e.hp < 100 && e.vy > 5, 'Supercharged ramming')
}
