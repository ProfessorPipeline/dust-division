import http from 'node:http'
import { readFileSync } from 'node:fs'
import { WebSocketServer, WebSocket } from 'ws'
import { Match, clean } from './match'
import { neutral, clamp, angle, type Input, type RoomInfo, duration } from '../types'

const page = readFileSync(new URL('./index.html', import.meta.url))
const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(page)
  } else {
    res.writeHead(404)
    res.end()
  }
})
const hub = new WebSocketServer({
  server,
  maxPayload: 2048,
  verifyClient: (info: { origin: string; req: http.IncomingMessage }) =>
    !info.origin ||
    info.origin === 'http://' + info.req.headers.host ||
    info.origin === 'https://' + info.req.headers.host,
})
interface Peer {
  ws: WebSocket
  room: number
  id: number
  last: number
  chat: number
  cmd: Input
  live: boolean
  budget: number
}
const peers = new Set<Peer>(),
  matches = new Map<number, Match>()
function send(p: Peer, data: unknown) {
  if (p.ws.readyState === 1) p.ws.send(JSON.stringify(data))
}
function browser() {
  const rooms: RoomInfo[] = []
  for (let room = 0; room < 9; room++) {
    const m = matches.get(room),
      players = m?.tanks.filter((t) => !t.bot) ?? []
    const blue = players.filter((t) => t.team === 1).length
    rooms.push({
      room,
      map: m?.map.index ?? room % 8,
      time: m?.time ?? duration,
      score: m?.score ?? [0, 0],
      count: players.length,
      blue,
      red: players.length - blue,
    })
  }
  for (const p of peers) if (p.room < 0) send(p, { rooms })
}
function leave(p: Peer) {
  const m = matches.get(p.room)
  if (m) {
    m.leave(p.id)
    if (m.tanks.every((t) => t.bot)) matches.delete(p.room)
  }
  p.id = p.room = -1
}
function join(p: Peer, room: number, team: number, name: string) {
  if (!Number.isInteger(room) || room < 0 || room > 8 || ![1, -1, 0].includes(team)) return
  const m = matches.get(room) ?? new Match(room % 8)
  if (p.room === room && m.tanks[p.id]?.team === team) return
  const id = m.seat(team)
  if (id < 0) {
    send(p, { error: 'No free seat. Try Auto or another room.' })
    return
  }
  leave(p)
  matches.set(room, m)
  p.room = room
  p.id = id
  p.cmd = neutral()
  p.last = 0
  m.join(id, name)
  send(p, { joined: id, room })
  browser()
}
function numeric(n: unknown) {
  return typeof n === 'number' && Number.isFinite(n) ? n : 0
}
hub.on('connection', (ws) => {
  const p: Peer = { ws, room: -1, id: -1, last: 0, chat: 0, cmd: neutral(), live: true, budget: 150 }
  peers.add(p)
  browser()
  ws.on('pong', () => (p.live = true))
  ws.on('close', () => {
    leave(p)
    peers.delete(p)
    browser()
  })
  ws.on('error', () => ws.terminate())
  ws.on('message', (raw) => {
    if (--p.budget < 0) return
    let data
    try {
      data = JSON.parse(raw.toString())
    } catch {
      return
    }
    if (!data || typeof data !== 'object') return
    const m = matches.get(p.room)
    if (data.kind === 'join') join(p, data.room, data.team, clean(data.name))
    if (data.kind === 'leave') {
      leave(p)
      browser()
    }
    if (!m) return
    if (data.kind === 'chat' && Date.now() - p.chat > 450) {
      const text = clean(data.text, 100)
      if (text) m.log(m.tanks[p.id].name + ': ' + text)
      p.chat = Date.now()
    }
    if (data.kind === 'input') {
      p.cmd = {
        drive: clamp(numeric(data.drive), -1, 1),
        steer: clamp(numeric(data.steer), -1, 1),
        shell: !!data.shell,
        pro: !!data.pro,
        jump: !!data.jump,
        boost: !!data.boost,
        fire: !!data.fire,
        secondary: !!data.secondary,
        aim: angle(numeric(data.aim)),
        pitch: clamp(numeric(data.pitch), -0.85, 1.15),
      }
      p.last = Date.now()
    }
  })
})
let last = performance.now(),
  acc = 0
setInterval(() => {
  const now = performance.now()
  acc += Math.min(150, now - last)
  last = now
  while (acc >= 1000 / 60) {
    acc -= 1000 / 60
    for (const [room, m] of matches) {
      for (const p of peers) if (p.room === room) m.inputs[p.id] = Date.now() - p.last < 700 ? p.cmd : neutral()
      m.step()
      if (m.tick % 3 === 0) {
        const frame = m.frame()
        // Send constant map data by ID only. Mask enemy cloaks on the radar in the client.
        const wire = JSON.stringify({ frame }, (_, v) =>
          typeof v === 'number' ? Math.round(v * 1000) / 1000 : v,
        )
        for (const p of peers)
          if (p.room === room && p.ws.readyState === 1 && p.ws.bufferedAmount < 160000) p.ws.send(wire)
      }
      if (m.finished) matches.set(room, m.next(room === 8))
    }
  }
}, 5)
setInterval(() => {
  for (const p of peers) p.budget = 150
  browser()
}, 1000)
setInterval(() => {
  for (const p of peers) {
    if (!p.live) p.ws.terminate()
    else {
      p.live = false
      p.ws.ping()
    }
  }
}, 20000)
const port = Number(process.env.PORT ?? 4173)
server.listen(port, process.env.HOST ?? '127.0.0.1', () =>
  console.log('Team Tanks listening on http://' + (process.env.HOST ?? '127.0.0.1') + ':' + port),
)
