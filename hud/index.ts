import { names, capacities, daily } from '../weapons/index'
import { names as arenas } from '../arenas/index'
import { type Frame, type MapData, rank, ranks, teamName, clamp } from '../types'
export const $ = (id: string) => document.getElementById(id)!
export const text = (id: string, value: string) => {
  const el = $(id)
  if (el.textContent !== value) el.textContent = value
}
export const clock = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
const radar = ($('radar') as HTMLCanvasElement).getContext('2d')!
const color = (team: number) => (team === 1 ? '#3992ff' : team === -1 ? '#ff3e34' : '#fff')
let flash = '',
  until = 0
export function announce(title: string, sec = 1.6) {
  flash = title
  until = performance.now() + sec * 1000
}
export function mode(pro: boolean) {
  text('mode', pro ? 'Pro Mode' : 'Casual Mode')
  text('controlMode', pro ? 'Pro Mode' : 'Casual Mode')
  text(
    'hints',
    (pro
      ? 'WASD   Drive\nMouse   Aim\nLMB      Fire\nRMB      Alt'
      : '↑ ↓ ← →   Drive\nCtrl       Fire\nHold      Alt') +
      '\nSpace    Flip\nM           Mode\nC            View\nR            Radar\nP            Menu',
  )
}
export function hud(f: Frame, id: number, map: MapData) {
  const t = f.tanks[id],
    hp = Math.ceil(t.hp),
    charge = Math.round(t.charge)
  $('hp').style.width = hp + '%'
  $('hp').style.background = hp > 55 ? '#3ae94c' : hp > 25 ? '#ffb10b' : '#f22'
  $('power').style.width = charge + '%'
  $('stats').classList.toggle('super', t.super)
  text('hpText', hp + '%')
  text('powerText', charge + '%')
  text('rank', ranks[rank(t.points)] + '  •  ' + t.kills + ' KO')
  text('pts', 'points: ' + t.points)
  text('red', String(f.score[1]))
  text('blue', String(f.score[0]))
  text('timer', arenas[f.map] + '  •  ' + clock(f.time))
  const posts = $('posts')
  if (posts.childElementCount !== f.towers.length)
    posts.replaceChildren(...f.towers.map(() => document.createElement('i')))
  f.towers.forEach((b, i) => {
    ;(posts.children[i] as HTMLElement).style.background = color(b.owner)
  })
  text('ammo', 'weapon  ' + (t.weapon ? t.ammo + '/' + capacities[t.weapon] : '∞'))
  text('weapon', names[t.weapon])
  $('reload').style.transform = 'scaleX(' + clamp(1 - t.cd * 1.6, 0, 1) + ')'
  const badge = $('badge')
  badge.style.color = color(t.team)
  badge.style.transform = t.team === 1 ? 'scaleX(-1)' : 'none'
  text('featured', 'Today • ' + names[daily()])
  text('feed', f.feed.slice(-5).join('\n'))
  const message = f.winner
    ? (f.winner === 2 ? 'Draw' : teamName(f.winner) + ' wins!') + '\nNext round shortly'
    : t.dead
      ? 'Respawn in ' + Math.ceil(t.dead)
      : performance.now() < until
        ? flash
        : t.super
          ? 'INVINCIBLE'
          : t.cloak
            ? 'STEALTH  ' + Math.ceil(t.cloak)
            : ''
  text('alert', message)
  $('icon').style.transform = 'rotate(' + (t.gun - t.yaw) + 'rad)'
  $('icon').style.fill = hp < 28 ? '#ffae00' : '#e32b20'
  if ($('radar').hidden) return
  const c = radar
  c.clearRect(0, 0, 300, 300)
  c.save()
  c.translate(150, 150)
  c.rotate(t.gun)
  const k = 102 / map.half
  c.strokeStyle = '#ffffff55'
  c.lineWidth = 2
  c.strokeRect(-102, -102, 204, 204)
  for (const p of f.pickups)
    if (!p.cooldown) {
      c.fillStyle = '#dd99ff'
      c.fillRect(k * p.x - 1.6, k * p.z - 1.6, 3.2, 3.2)
    }
  for (const b of f.towers) {
    c.strokeStyle = color(b.owner)
    c.lineWidth = 4
    c.beginPath()
    c.arc(b.x * k, b.z * k, 10, 0, Math.PI * 2)
    c.stroke()
  }
  for (const v of f.tanks)
    if (!v.dead && (!v.cloak || v.id === id)) {
      c.fillStyle = v.id === id ? '#ffde20' : color(v.team)
      c.beginPath()
      c.arc(v.x * k, v.z * k, v.id === id ? 7 : 5, 0, Math.PI * 2)
      c.fill()
    }
  c.translate(t.x * k, t.z * k)
  c.rotate(-t.gun)
  c.fillStyle = '#ffde20'
  c.beginPath()
  c.moveTo(-6, -7)
  c.lineTo(0, -18)
  c.lineTo(6, -7)
  c.fill()
  c.restore()
}
