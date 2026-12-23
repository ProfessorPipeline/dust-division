import assert from 'node:assert/strict'
import { Match, dt } from '../network/match'
import { capacities, names, daily } from './index'

/** Integrate the actual inventory, collision, damage, effect and event logic.
 * Hold the tanks in place on the tower pad to isolate projectile behavior. */
export function weaponTests() {
  const utc = Date.UTC(2026, 1, 1)
  assert.equal(daily(utc), daily(utc + 86400000 - 1), 'One weapon all UTC day')
  assert.notEqual(daily(utc), daily(utc + 86400000), 'Rotates at midnight UTC')
  const m = new Match(6)
  const arm = m.weapons
  const tank = m.tanks[0],
    victim = m.tanks[4],
    input = m.inputs[0]
  assert.equal(arm.pickups.filter((p) => p.weapon === daily()).length >= 2, true, 'Featured pads')
  assert.equal(new Set(arm.pickups.map((p) => p.weapon)).size, 13, 'Initial weapon variety')
  const advance = (n = 1) => {
    for (let i = 0; i < n; i++) arm.step(m.tanks, m.inputs, dt, m.damage, m.emit)
    for (const s of arm.shots) assert.ok(Number.isFinite(s.x + s.y + s.z + s.vx + s.vy + s.vz))
  }
  for (const t of m.tanks) {
    t.bot = false
    t.dead = 3
  }
  for (const p of arm.pickups) p.cooldown = 1000
  function ready(w: number) {
    arm.clear(tank.id)
    m.effects.length = 0
    Object.assign(input, { fire: false, secondary: false, pro: false, shell: false })
    Object.assign(tank, {
      x: 0,
      z: 0,
      y: m.map.height(0, 0),
      yaw: 0,
      gun: 0,
      elevation: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      hp: 75,
      dead: 0,
      safe: 0,
      weapon: 0,
      ammo: 0,
      cloak: 0,
      cd: 0,
    })
    const z = w === 5 || w === 6 ? 4 : -18
    Object.assign(victim, {
      x: 0,
      z,
      y: m.map.height(0, z),
      vx: 0,
      vy: 0,
      vz: 0,
      hp: 100,
      dead: 0,
      safe: 0,
      super: false,
    })
    if (w === 0) return
    const pad = arm.pickups[0]
    Object.assign(pad, { x: 0, z: 0, y: tank.y + 1.35, weapon: w, cooldown: 0 })
    advance()
    assert.ok(
      pad.cooldown > 0 && m.effects.some((e) => e.kind === 'pickup' && e.weapon === w),
      names[w] + ' collected',
    )
    if (w !== 13) {
      assert.equal(tank.weapon, w)
      assert.equal(tank.ammo, capacities[w])
    }
  }

  for (let w = 0; w < names.length; w++) {
    ready(w)
    if (w === 13) {
      assert.equal(tank.hp, 100, 'Instant repair')
      continue
    }
    const utility = w === 11 || w === 12
    input.fire = !utility
    input.secondary = utility
    advance()
    input.fire = input.secondary = false
    if (w !== 0) {
      assert.equal(tank.ammo, capacities[w] - 1, names[w] + ' consumes ammo')
      if (!tank.ammo) assert.equal(tank.weapon, 0, 'Shell fallback')
    }
    if (w === 11) {
      assert.ok(tank.vy >= 27 && tank.vz < 0, 'Thrust')
      continue
    }
    if (w === 12) {
      assert.ok(tank.cloak > 5, 'Stealth')
      continue
    }
    if (w === 0) {
      const vy = arm.shots[0].vy
      advance(2)
      assert.ok(arm.shots[0].vy < vy, 'Ballistic arc')
    }
    if (w === 1) assert.equal(arm.shots.length, 2, 'Paired shells')
    if (w === 2) {
      victim.x = 3
      advance(2)
      assert.ok(arm.shots[0].vx > 0, 'Guidance follows lateral target')
    }
    if (w === 3)
      assert.ok(victim.hp < 100 && m.effects.some((e) => e.kind === 'beam' && e.end), 'Laser hits immediately')
    if (w === 4) assert.ok(arm.shots[0].vy > 20, 'High mortar arc')
    if (w === 5 || w === 6) {
      advance(50)
      assert.equal(victim.hp, 100, 'No early mine blast')
      if (w === 6) input.secondary = true
    }
    if (w === 8) assert.ok(victim.vy >= 19 && victim.vz < 0, 'Sonic launch')
    advance(180)
    assert.ok(victim.hp < 100, names[w] + ' damages target')
    assert.equal(tank.hp, 75, 'Friendly immunity')
    if (w === 9) assert.ok(m.effects.filter((e) => e.kind === 'beam').length >= 3, 'Drone burst')
    if (w === 10)
      assert.ok(
        m.effects.some((e) => e.kind === 'nuke'),
        'Nuclear pulse',
      )
  }
  ready(4)
  input.shell = true
  advance()
  assert.equal(arm.shots[0].weapon, 0, 'Stock shell while holding mortar')
  assert.equal(tank.ammo, capacities[4], 'No special ammo consumed')
  advance(25)
  assert.ok(
    m.effects.some((e) => e.kind === 'percussion') && m.effects.some((e) => e.kind === 'hit'),
    'Two-stage impact',
  )
  ready(7)
  input.fire = true
  advance()
  input.fire = false
  tank.gun = 1.5
  advance(15)
  assert.ok(arm.shots[0].vx < -10, 'S.H.A.R.K. turns with gun')
  input.secondary = true
  advance()
  assert.equal(arm.shots.length, 0, 'S.H.A.R.K. detonation')
  ready(3)
  input.fire = true
  victim.super = true
  advance()
  assert.equal(victim.hp, 100, 'Supercharge immunity')
}
