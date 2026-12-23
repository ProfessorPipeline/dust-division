import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { once } from 'node:events'
import { WebSocket } from 'ws'

const port = process.env.PORT || '4188',
  host = '127.0.0.1'
const root = new URL('../', import.meta.url)
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: root,
  env: { ...process.env, PORT: port, HOST: host },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const sockets = [],
  timers = []
let ready = false,
  failure
server.stdout.on('data', (data) => {
  if (data.toString().includes('listening')) ready = true
})
server.on('error', (e) => {
  failure = e
})
server.on('exit', (code, signal) => {
  failure = new Error('Server exited: ' + (code ?? signal))
})
async function until(description, predicate, timeout = 6000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if (failure) throw failure
    const result = predicate()
    if (result) return result
    await sleep(12)
  }
  assert.fail('Timed out waiting for ' + description)
}
function connect() {
  const ws = new WebSocket('ws://' + host + ':' + port, { origin: 'http://' + host + ':' + port })
  sockets.push(ws)
  const client = { frames: [], send: (obj) => ws.send(JSON.stringify(obj)) }
  ws.on('error', (e) => {
    failure = e
  })
  ws.on('message', (raw) => {
    const packet = JSON.parse(raw.toString())
    if (packet.error) failure = new Error(packet.error)
    if (packet.rooms) client.rooms = packet.rooms
    if (packet.joined !== undefined) client.id = packet.joined
    if (packet.frame) {
      client.frames.push({ text: raw.toString(), frame: packet.frame })
      if (client.frames.length > 100) client.frames.shift()
    }
  })
  return client
}
try {
  await until('server startup', () => ready)
  const a = connect(),
    b = connect()
  await until('two server browsers', () => a.rooms && b.rooms)
  assert.deepEqual(a.rooms, b.rooms)
  assert.equal(a.rooms.length, 9)
  a.send({ kind: 'join', room: 0, team: 1, name: 'Cascade' })
  await until('live room occupancy', () => b.rooms[0].blue === 1)
  b.send({ kind: 'join', room: 0, team: -1, name: 'Vector' })
  await until('shared seats', () => a.id !== undefined && b.id !== undefined)
  assert.notEqual(a.id, b.id)
  // Compare entire serialized snapshots for the same tick, not approximate
  // positions. Peer delivery may differ by one or more browser refreshes.
  const shared = (what, condition, time) =>
    until(
      what,
      () => {
        const match = a.frames.find((p) => condition(p.frame) && b.frames.some((q) => q.text === p.text))
        return match?.frame
      },
      time,
    )
  const initial = await shared(
    'same match',
    (f) => f.tanks[a.id].name === 'Cascade' && f.tanks[b.id].name === 'Vector',
  )
  assert.equal(initial.tanks[a.id].team, 1)
  assert.equal(initial.tanks[b.id].team, -1)
  assert.equal(initial.tanks.filter((t) => t.bot).length, 6)
  a.send({ kind: 'chat', text: 'Turn left' })
  b.send({ kind: 'chat', text: 'Copy that' })
  const input = { kind: 'input', drive: 1, fire: true, pro: true, pitch: 0.32, aim: 0.22 }
  a.send(input)
  timers.push(setInterval(() => a.send(input), 80))
  await shared(
    'chat in both directions',
    (f) => f.feed.includes('Cascade: Turn left') && f.feed.includes('Vector: Copy that'),
  )
  await shared('movement and airborne projectile', (f) => {
    const t = f.tanks[a.id]
    return initial.tanks[a.id].z - t.z > 1 && f.shots.some((s) => s.owner === a.id && s.vy > 0)
  })
  input.jump = true
  await shared('air rotation, suspension and stunt meter', (f) => {
    const t = f.tanks[a.id]
    return !t.grounded && Math.abs(t.pitch) > 1 && t.charge > 0 && t.wheels.some((w) => w < 0)
  })
  input.jump = false
  await shared('capture progress', (f) => f.towers.some((t) => t.progress !== 0), 15000)
  const old = b.id
  b.send({ kind: 'join', team: 1, room: 0, name: 'Vector' })
  await until('team switch', () => b.id !== old)
  await shared(
    'replacement bot after switch',
    (f) => f.tanks[b.id].name === 'Vector' && f.tanks[b.id].team === 1 && f.tanks[old].bot,
  )
  b.send({ kind: 'leave' })
  await until('return to lobby', () => b.rooms[0].count === 1 && a.frames.at(-1)?.frame.tanks[b.id].bot)
  a.send({ kind: 'leave' })
  await until('last human leaves', () => b.rooms[0].count === 0)
  console.log(
    'WebSocket sync passed: room occupancy, teams, movement, shots, stunt, towers, chat and bot replacement',
  )
} finally {
  for (const id of timers) clearInterval(id)
  for (const ws of sockets) ws.terminate()
  if (server.exitCode === null && server.signalCode === null) {
    const exit = once(server, 'exit')
    server.kill()
    await exit
  }
}
