import assert from 'node:assert/strict'
import { Match, clean } from './match'
import { distance, duration, limit, ranks, type Tank } from '../types'

function step(m: Match, n: number) {
  for (let i = 0; i < n; i++) m.step()
}
function controlled() {
  const m = new Match(0)
  for (const t of m.tanks) m.join(t.id, 'Test' + t.id)
  return m
}
function place(m: Match, t: Tank, x: number, z: number) {
  Object.assign(t, { x, z, y: m.map.height(x, z) })
  m.physics.reset(t)
}

function feedAndCombat() {
  const m = controlled()
  const [pilot, helper, , , foe] = m.tanks
  assert.ok(m.feed.includes('Test0 joined Blue') && m.feed.includes('Test4 joined Red'))
  m.log(pilot.name + ': ' + clean('  Hello\u0000 team!\n ', 100))
  assert.equal(m.frame().feed.at(-1), 'Test0: Hello team!')
  m.damage(foe, pilot, 100)
  assert.equal(foe.hp, 100, 'Spawn protection')
  step(m, 121)
  m.damage(helper, pilot, 100)
  assert.equal(helper.hp, 100, 'No friendly fire')
  m.damage(foe, helper, 19)
  m.damage(foe, pilot, 81)
  assert.equal(foe.dead, 3)
  assert.equal(pilot.kills, 1)
  assert.equal(pilot.points, 10)
  assert.equal(helper.points, 4, 'Recent damage earns one assist')
  assert.ok(m.feed.includes('Test0 causing explosion • Test4'))
  assert.ok(m.frame().effects.some((e) => e.kind === 'boom' && e.owner === pilot.id))
  step(m, 179)
  assert.ok(foe.dead > 0)
  step(m, 1)
  assert.equal(foe.dead, 0)
  assert.equal(foe.hp, 100)
  assert.ok(foe.safe > 0 && foe.z < 0)
  assert.equal(m.assists[foe.id].size, 0)
  for (let i = 1; i < ranks.length; i++) {
    const points = [0, 25, 80, 180][i]
    m.award(pilot, points - pilot.points, 'Stunt')
    assert.ok(m.feed.includes('Test0 promoted: ' + ranks[i]))
  }
  m.leave(1)
  assert.equal(m.feed.at(-1), 'Test1 left')
  assert.equal(m.tanks[1].bot, true)
  for (let i = 0; i < 36; i++) m.log('Line ' + i)
  assert.equal(m.feed.length, 24)
  assert.equal(m.feed[0], 'Line 12')
}

function objective() {
  const m = controlled(),
    b = m.towers[0],
    blue = m.tanks[0],
    red = m.tanks[4]
  place(m, blue, b.x - 2, b.z)
  step(m, 30)
  const partial = b.progress
  assert.ok(partial > 0 && partial < 1)
  place(m, red, b.x + 2, b.z)
  step(m, 90)
  assert.equal(b.progress, partial, 'Opponents contest a tower')
  assert.deepEqual(m.score, [0, 0])
  m.spawn(red.id)
  step(m, 60)
  assert.equal(b.owner, 1)
  assert.equal(blue.points, 8)
  assert.deepEqual(m.score, [1, 0])
  step(m, 120)
  assert.deepEqual(m.score, [3, 0])
  m.spawn(blue.id)
  place(m, red, b.x, b.z)
  step(m, 180)
  assert.equal(b.owner, -1, 'Red recaptures blue tower')
  assert.equal(red.points, 8)
  assert.equal(m.score[1], 1)
  place(m, blue, m.towers[1].x, m.towers[1].z)
  step(m, 90)
  const tied = [...m.score]
  step(m, 180)
  assert.deepEqual(m.score, tied, 'Equal tower ownership stops scoring')
  m.tick = duration * 60 - 1
  step(m, 1)
  assert.equal(m.winner, 1, 'Leader wins on time')
  step(m, 480)
  assert.ok(m.finished)
  const n = m.next(true)
  assert.equal(n.map.index, 1)
  assert.equal(n.round, 2)
  assert.equal(n.tanks[0].name, blue.name)
  assert.equal(n.tanks[0].points, 0)
  assert.deepEqual(n.score, [0, 0])
  const same = n.next(false)
  assert.equal(same.map.index, 1)
  const draw = controlled()
  draw.tick = duration * 60 - 1
  draw.step()
  assert.equal(draw.winner, 2, 'Time limit draw')
  const cap = controlled()
  place(cap, cap.tanks[0], 0, 0)
  step(cap, limit * 60 + 60)
  assert.equal(cap.score[0], limit)
  assert.equal(cap.winner, 1, 'Score limit wins early')
  assert.ok(cap.time > 0)
}

// Fixed driver decisions and featured pickup make the same matches replayable
// on every day of the week. No injected inputs are sent during the rounds.
function botTournament() {
  let seed = 391
  const random = Math.random,
    now = Date.now
  let contested = false,
    rampJump = false
  try {
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    Date.now = () => Date.UTC(2026, 1, 1)
    for (let i = 0; i < 8; i++) {
      const m = new Match(i)
      const starts = m.tanks.map((t) => ({ x: t.x, z: t.z }))
      const driven = new Set<number>(),
        captured = new Set<number>()
      let shots = false,
        looted = false,
        jumped = false
      for (let tick = 0; tick < duration * 60 && !m.winner; tick++) {
        m.step()
        if (m.weapons.shots.length) shots = true
        if (m.effects.some((e) => e.kind === 'pickup')) looted = true
        m.effects.length = 0
        for (const t of m.tanks) {
          if (!Number.isFinite(t.x + t.y + t.z + t.charge + t.roll + t.pitch))
            assert.fail('Invalid pose on map ' + i)
          if (!driven.has(t.id) && distance(t, starts[t.id]) > 10) driven.add(t.id)
          if (m.inputs[t.id].jump && !t.grounded && t.vy > 10) {
            jumped = true
            if (
              !rampJump &&
              m.map.ramps.some(
                (r) => Math.abs(t.x - r.x) < r.w / 2 && Math.abs(t.z - r.z) < r.d / 2 && t.vz * r.dir > 6,
              )
            )
              rampJump = true
          }
        }
        for (const b of m.towers) {
          if (b.owner) captured.add(b.owner)
          if (contested) continue
          const nearby = m.tanks.filter((t) => !t.dead && distance(t, b) <= 7 && t.y < m.map.height(b.x, b.z) + 6)
          if (nearby.some((t) => t.team !== nearby[0].team)) contested = true
        }
      }
      const label = 'Arena ' + i
      assert.equal(driven.size, 8, label + ' drivers')
      assert.ok(jumped && looted && shots, label + ' bots jump, collect and fire')
      assert.ok(
        m.tanks.some((t) => t.kills),
        label + ' kills',
      )
      assert.ok(captured.size > 0 && m.score[0] + m.score[1] > 0, label + ' captures')
      assert.ok(m.time === 0 || Math.max(...m.score) === limit, label + ' reaches a round limit')
      assert.equal(m.winner, m.score[0] === m.score[1] ? 2 : m.score[0] > m.score[1] ? 1 : -1, label + ' winner')
      assert.ok(m.feed.at(-1)?.match(/wins!|Draw/), label + ' winner announcement')
    }
    assert.ok(contested, 'Opposing bots simultaneously contest a tower')
    assert.ok(rampJump, 'A bot jumps while climbing a ramp')
  } finally {
    Math.random = random
    Date.now = now
  }
}

export function matchTests() {
  feedAndCombat()
  objective()
  botTournament()
}
