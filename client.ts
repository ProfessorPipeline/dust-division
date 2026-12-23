import { Match, dt } from './network/match'
import { Timeline } from './network/interpolate'
import { View } from './view'
import { music } from './audio/music'
import { $, text, hud, mode, clock, announce } from './hud/index'
import { names as maps } from './arenas/index'
import { names, daily } from './weapons/index'
import { type Input, type Frame, type RoomInfo, type Effect, angle, clamp, neutral, teamName } from './types'

const world = $('world') as HTMLCanvasElement,
  chat = $('chat') as HTMLInputElement
const tag = $('tag') as HTMLInputElement,
  help = $('help') as HTMLDialogElement,
  pause = $('pause') as HTMLDialogElement
const status = (s: string) => text('status', s)
const keys = new Set<string>()
let ws: WebSocket | undefined,
  rooms: RoomInfo[] = [],
  net = new Timeline(),
  effects: Effect[] = []
let online = false,
  side = 0,
  room = 0,
  id = -1,
  solo: Match | undefined,
  view: View | undefined
let pro = true,
  far = false,
  audio = true,
  mutedUntilClick = true,
  aim = 0,
  pitch = 0.03,
  primary = false,
  secondary = false,
  heldAt = 0
let lastHud = 0,
  round = 0,
  last = 0,
  lag = 0,
  dead = false,
  paused = false,
  waiting = false,
  lastInput = 0,
  tap = 0,
  trigger = 0,
  alt = 0
const playing = () => id >= 0 && !paused && chat.hidden
const send = (d: unknown) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(d))
}
const lobbyMusic = () => music(id < 0 && audio && !mutedUntilClick)
const active = () => solo?.tanks[id] ?? net.latest?.tanks[id]
const teamButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-side]')]

function list() {
  const root = $('list')
  if (!root.childElementCount) {
    for (let i = 0; i < 9; i++) {
      const btn = document.createElement('button')
      btn.className = 'arena'
      btn.innerHTML = '<i class="thumb"></i><span></span><small></small>'
      btn.onclick = () => {
        room = i
        list()
      }
      root.append(btn)
    }
  }
  for (const [i, el] of [...root.children].entries()) {
    const info = online ? rooms[i] : undefined,
      arena = info?.map ?? i % 8
    const row = el as HTMLButtonElement
    row.dataset.map = String(arena)
    row.classList.toggle('on', i === room)
    row.setAttribute('aria-pressed', String(i === room))
    row.children[1].textContent = i === 8 ? 'All arenas • Rotation' : maps[i]
    row.children[2].textContent = online
      ? info
        ? clock(info.time) + '   ·   ' + info.count + '/8'
        : '—'
      : [
          'Rolling hills',
          'High ridge',
          'Stone steps',
          'Twin peaks',
          'Land bridges',
          'Deep gullies',
          'Low grip',
          'Mega ramps',
          '8 maps',
        ][i]
  }
  $('solo').classList.toggle('on', !online)
  $('multi').classList.toggle('on', online)
  $('hostLink').hidden = !online || location.protocol !== 'file:'
  text('listTitle', online ? 'Server rooms' : 'Select arena')
  text('countLabel', online ? 'Time  •  Players' : '4 vs 4')
  text('play', online ? 'Join battle  ❯❯' : 'Play solo  ❯❯')
  ;($('play') as HTMLButtonElement).disabled = waiting || (online && !rooms.length)
  text('daily', names[daily()])
  if (!waiting)
    status(
      online
        ? rooms.length
          ? 'Live rooms  •  Bots fill empty seats'
          : location.protocol === 'file:'
            ? 'Start the server with npm start'
            : 'Waiting for the match server…'
        : 'You + 7 bots  •  Capture the Light Towers',
    )
}
setInterval(() => text('daily', names[daily()]), 30000)
function connect() {
  if (!location.protocol.startsWith('http')) return
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host)
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    if (msg.rooms) {
      rooms = msg.rooms
      if (id < 0 && online) list()
    }
    if (msg.error) {
      waiting = false
      list()
      status(msg.error)
      text('error', msg.error)
      unlock()
      if (id < 0) world.hidden = true
    }
    if (typeof msg.joined === 'number') {
      net = new Timeline()
      effects = []
      begin(msg.joined)
    }
    if (msg.frame && id >= 0 && online) {
      const frame: Frame = msg.frame
      net.push(frame)
      if (!paused && effects.length < 100) effects.push(...frame.effects)
    }
  }
  ws.onclose = () => {
    rooms = []
    waiting = false
    if (online && (id >= 0 || !world.hidden)) lobby()
    list()
    setTimeout(connect, 2200)
  }
}
function selectTeam(s: number) {
  side = s
  for (const b of teamButtons) b.classList.toggle('on', Number(b.dataset.side) === side)
}
for (const b of teamButtons) b.onclick = () => selectTeam(Number(b.dataset.side))
$('solo').onclick = () => {
  online = false
  list()
}
$('multi').onclick = () => {
  online = true
  list()
}
$('guide').onclick = $('pauseHelp').onclick = () => help.showModal()
$('got').onclick = () => help.close()
$('sound').onclick = () => {
  audio = !audio
  view?.fx.enable(audio)
  lobbyMusic()
  text('sound', audio ? 'Sound on' : 'Sound off')
}
window.addEventListener(
  'pointerdown',
  () => {
    mutedUntilClick = false
    lobbyMusic()
  },
  { once: true },
)
async function full() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    status('Press F11 to use fullscreen')
    announce('Use F11 for fullscreen')
  }
}
$('full').onclick = full
document.onfullscreenchange = () => text('full', document.fullscreenElement ? 'Windowed' : 'Fullscreen')
function requestLock() {
  if (pro && !document.pointerLockElement)
    world.requestPointerLock?.()?.catch(() => announce('Click the arena to aim'))
}
function unlock() {
  if (document.pointerLockElement) document.exitPointerLock()
}
function clear() {
  keys.clear()
  primary = secondary = false
  heldAt = tap = trigger = alt = 0
}
function changeMode() {
  pro = !pro
  mode(pro)
  clear()
  if (id < 0) return
  aim = active()?.yaw ?? aim
  pitch = 0.03
  if (pro) requestLock()
  else unlock()
  announce(pro ? 'Pro Mode' : 'Casual Mode')
}
$('mode').onclick = $('controlMode').onclick = changeMode
$('collapse').onclick = () => $('strip').classList.toggle('fold')
function begin(seat: number) {
  id = seat
  waiting = false
  paused = false
  round = 0
  last = 0
  lag = 0
  lastInput = 0
  dead = false
  clear()
  aim = id < 4 ? 0 : Math.PI
  pitch = 0.03
  pause.close()
  $('lobby').hidden = true
  $('hud').hidden = false
  world.hidden = false
  $('joinRed').hidden = id >= 4
  $('joinBlue').hidden = id < 4
  lastHud = 0
  text('error', '')
  music(false)
  view?.reset()
  mode(pro)
}
$('play').onclick = () => {
  if (waiting) return
  try {
    view ??= new View(world)
  } catch (err) {
    console.error(err)
    status('WebGL 2 unavailable. Enable graphics acceleration.')
    return
  }
  view.fx.enable(audio)
  world.hidden = false
  requestLock()
  if (online) {
    waiting = true
    list()
    status('Joining room…')
    send({ kind: 'join', room, team: side, name: tag.value })
  } else {
    solo = new Match(room % 8)
    const seat = solo.seat(side)
    solo.join(seat, tag.value)
    begin(seat)
  }
}
function lobby() {
  if (online) send({ kind: 'leave' })
  clear()
  id = -1
  waiting = paused = false
  solo = undefined
  net = new Timeline()
  effects = []
  unlock()
  chat.hidden = true
  chat.value = ''
  pause.close()
  help.close()
  world.hidden = $('hud').hidden = true
  $('lobby').hidden = false
  list()
  lobbyMusic()
}
function stop() {
  if (id < 0 || paused) return
  paused = true
  clear()
  unlock()
  chat.hidden = true
  text('pauseTitle', online ? 'Battle menu' : 'Paused')
  text(
    'pauseText',
    (online ? 'Live match continues. ' : '') +
      teamName(id < 4 ? 1 : -1) +
      ' team • ' +
      (active()?.points ?? 0) +
      ' points',
  )
  pause.showModal()
}
function resume() {
  pause.close()
  paused = false
  last = 0
  requestLock()
}
function switchSide(team: number) {
  if (online) {
    requestLock()
    send({ kind: 'join', room, team, name: tag.value })
    return
  }
  if (!solo) return
  const seat = solo.seat(team)
  if (seat < 0) return
  solo.leave(id)
  solo.join(seat, tag.value)
  begin(seat)
  requestLock()
}
$('joinBlue').onclick = () => switchSide(1)
$('joinRed').onclick = () => switchSide(-1)
$('resume').onclick = resume
$('back').onclick = lobby
pause.oncancel = (e) => {
  e.preventDefault()
  resume()
}
function toggleChat(submit: boolean) {
  if (!chat.hidden) {
    if (submit && chat.value.trim()) {
      if (online) send({ kind: 'chat', text: chat.value })
      else solo?.log(active()?.name + ': ' + chat.value.trim())
    }
    chat.hidden = true
    chat.blur()
    chat.value = ''
    requestLock()
  } else {
    clear()
    chat.hidden = false
    unlock()
    chat.focus()
  }
}
document.onpointerlockchange = () => {
  if (!document.pointerLockElement && pro && playing()) stop()
}
window.onblur = () => {
  if (id >= 0) {
    clear()
    if (!online) stop()
  }
}
world.oncontextmenu = (e) => e.preventDefault()
world.onmousedown = (e) => {
  if (!playing() || !pro) return
  requestLock()
  if (e.button === 0) {
    primary = true
    trigger = performance.now() + 68
  }
  if (e.button === 2) {
    secondary = true
    alt = performance.now() + 68
  }
}
onmouseup = (e) => {
  if (e.button === 0) primary = false
  if (e.button === 2) secondary = false
}
onmousemove = (e) => {
  if (playing() && pro) {
    const gain = secondary ? 0.00145 : 0.0032
    aim = angle(aim - e.movementX * gain)
    pitch = clamp(pitch - e.movementY * gain, -0.65, 0.85)
  }
}
onkeydown = (e) => {
  if (help.open || document.activeElement === tag) return
  const k = e.code
  if (id < 0) {
    if (!e.repeat && k === 'KeyF') full()
    return
  }
  if (!chat.hidden) {
    if (['Escape', 'Enter', 'Tab'].includes(k)) {
      e.preventDefault()
      toggleChat(k !== 'Escape')
    }
    return
  }
  if (paused) {
    if (k === 'KeyP' && !e.repeat) resume()
    return
  }
  e.preventDefault()
  if (e.repeat) return
  keys.add(k)
  if (k === 'Space') tap = performance.now() + 76
  if (k === 'ControlLeft' || k === 'ControlRight') {
    heldAt = performance.now()
    trigger = pro ? 0 : heldAt + 75
  }
  if (k === 'Escape' || k === 'KeyP') stop()
  if (k === 'Enter' || k === 'Tab') toggleChat(false)
  if (k === 'KeyM') changeMode()
  if (k === 'KeyC') far = !far
  if (k === 'KeyF') full()
  if (k === 'KeyQ') {
    aim = active()?.yaw ?? aim
    pitch = 0.03
  }
  if (k === 'KeyR') $('radar').hidden = !$('radar').hidden
  if (k === 'KeyH') $('strip').classList.toggle('fold')
}
onkeyup = (e) => {
  keys.delete(e.code)
  if (e.code.startsWith('Control')) heldAt = 0
}
function input(now: number): Input {
  if (!playing()) return neutral()
  const key = (a: string, b: string) => Number(keys.has(pro ? a : b))
  return {
    drive: key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown'),
    steer: key('KeyA', 'ArrowLeft') - key('KeyD', 'ArrowRight'),
    boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    jump: keys.has('Space') || now < tap,
    pro,
    aim,
    pitch,
    shell: keys.has('KeyX'),
    fire: now < trigger || (pro ? primary : !!heldAt),
    secondary: pro ? secondary || now < alt : !!heldAt && now - heldAt > 340,
  }
}
function loop(now: number) {
  requestAnimationFrame(loop)
  if (!view || id < 0) return
  const elapsed = last ? Math.min(0.15, (now - last) / 1000) : dt
  last = now
  const cmd = input(now)
  if (online && now - lastInput >= 24) {
    send({ kind: 'input', ...cmd })
    lastInput = now
  }
  if (paused) return
  let f: Frame | undefined
  if (solo) {
    lag += elapsed
    while (lag >= dt) {
      solo.inputs[id] = cmd
      solo.step()
      lag -= dt
      if (solo.finished) solo = solo.next(room === 8)
    }
    f = solo.frame()
    effects = f.effects
  } else f = net.sample(now)
  if (!f) return
  const me = f.tanks[id]
  if (round !== f.round || (dead && !me.dead)) {
    aim = me.yaw
    pitch = 0.03
    view.distance = 0
    if (round !== f.round) {
      announce(maps[f.map] + ' • ' + teamName(me.team) + ' team', 2)
      round = f.round
    }
  }
  dead = me.dead > 0
  for (const e of effects) {
    view.effect(e, id)
    if (e.kind === 'pickup' && e.owner === id) announce(names[e.weapon])
  }
  effects = []
  if (online && pro && !me.dead) {
    f.tanks[id] = { ...me, gun: aim, elevation: pitch }
  }
  view.render(f, id, elapsed, cmd.secondary, far)
  if (now - lastHud >= 45) {
    hud(f, id, view.map!)
    lastHud = now
  }
}
mode(pro)
selectTeam(0)
list()
text('daily', names[daily()])
connect()
requestAnimationFrame(loop)
