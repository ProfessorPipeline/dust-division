import * as T from 'three'
import type { Effect, Shot, Pos } from '../types'

const { cos, sin, PI, max, min, pow } = Math
const TAU = 2 * PI
type Kind = 'shard' | 'ball' | 'glow' | 'halo' | 'ring' | 'tube' | 'crate' | 'dome'
type Batch = T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial>
type Pulse = { e: Effect; age: number; life: number }

/** Each primitive is drawn once per frame, even when several explosions overlap. */
export function ordnance(scene: T.Scene) {
  const root = new T.Group()
  scene.add(root)
  const color = new T.Color(),
    up = new T.Vector3(0, 0, 1)
  const direction = new T.Vector3(),
    v = new T.Vector3()
  const transform = new T.Object3D(),
    basis = new T.Object3D()
  function batch(g: T.BufferGeometry, capacity: number, opacity = 1, additive = false): Batch {
    const m = new T.MeshBasicMaterial({
      transparent: opacity !== 1,
      opacity,
      depthWrite: opacity === 1,
      fog: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
      side: T.FrontSide,
    })
    const mesh = new T.InstancedMesh(g, m, capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0, color)
    mesh.instanceColor?.setUsage(T.DynamicDrawUsage)
    mesh.count = 0
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  const batches: Record<Kind, Batch> = {
    shard: batch(new T.OctahedronGeometry(1), 450),
    ball: batch(new T.IcosahedronGeometry(1, 0), 800),
    glow: batch(new T.IcosahedronGeometry(1), 350, 0.5, true),
    halo: batch(new T.IcosahedronGeometry(1), 260, 0.2, true),
    ring: batch(new T.TorusGeometry(1, 0.033, 5, 32), 100, 0.88, true),
    tube: batch(new T.CylinderGeometry(1, 1, 1, 8).rotateX(PI / 2), 180),
    crate: batch(new T.BoxGeometry(), 220),
    dome: batch(new T.SphereGeometry(1, 28, 12, 0, TAU, 0, PI / 2), 10, 0.23, true),
  }
  const meshes = Object.values(batches)
  const parallel = new T.Quaternion(),
    flat = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), PI / 2)
  function draw(kind: Kind, c: number, x: number, y: number, z: number, w: number, h = w, d = w, q = parallel) {
    const m = batches[kind]
    if (m.count >= m.instanceMatrix.count) return
    transform.position.set(x, y, z)
    transform.quaternion.copy(q)
    transform.scale.set(w, h, d)
    transform.updateMatrix()
    m.setMatrixAt(m.count, transform.matrix)
    m.setColorAt(m.count++, color.setHex(c))
  }
  function part(kind: Kind, c: number, x: number, y: number, z: number, w: number, h = w, d = w) {
    v.set(x, y, z).applyQuaternion(basis.quaternion).add(basis.position)
    draw(kind, c, v.x, v.y, v.z, w, h, d, basis.quaternion)
  }
  const flash = typeof document === 'undefined' ? null : document.createElement('div')
  if (flash) {
    flash.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:#fffbd1;opacity:0;z-index:900'
    document.body.appendChild(flash)
  }
  let flashTime = 0,
    time = 0
  const pulses: Pulse[] = []
  const trails = new Map<number, { x: number; y: number; z: number; age: number }[]>()
  function effect(e: Effect) {
    if (e.kind === 'nuke') flashTime = 0.55
    const life =
      e.kind === 'nuke'
        ? 4.5
        : e.kind === 'boom'
          ? 2.15
          : e.kind === 'hit'
            ? 0.58
            : e.kind === 'sonic'
              ? 0.52
              : e.kind === 'jet'
                ? 0.76
                : e.kind === 'pickup' || e.kind === 'cloak'
                  ? 0.5
                  : e.kind === 'beam'
                    ? 0.2
                    : 0.105
    pulses.push({ e, life, age: 0 })
    if (pulses.length > 100) pulses.shift()
  }

  function projectile(s: Shot, dt: number) {
    const { weapon: w, x, y, z } = s
    basis.position.set(x, y, z)
    direction.set(s.vx, s.vy, s.vz).normalize()
    basis.quaternion.setFromUnitVectors(up, direction)
    if (w === 5 || w === 6) {
      const c = w === 5 ? 0xff322c : 0x50caff
      draw('tube', 0x1d2128, x, y, z, 0.77, 0.77, 0.42, flat)
      draw('tube', c, x, y + 0.24, z, 0.42, 0.42, 0.12, flat)
      draw('ring', c, x, y, z, 1.05, 1.05, 1.4, flat)
      draw('glow', c, x, y + 0.36, z, 0.33 + sin(time * 10) * 0.21)
      return
    }
    if (w === 9) {
      basis.rotation.set(0, time * 9, 0)
      part('ball', 0x272d42, 0, 0, 0, 0.95, 0.42, 0.95)
      part('glow', 0xffcc18, 0, -0.18, 0, 0.68, 0.45, 0.68)
      part('crate', 0xffc72a, 0, 0.36, 0, 0.64, 0.26, 0.64)
      part('crate', 0x606a81, 0, 0.07, 0, 0.26, 0.12, 3.8)
      part('crate', 0x606a81, 0, 0.07, 0, 3.8, 0.12, 0.26)
      for (let i of [-1, 1]) {
        draw('ring', 0xffbe28, x + i * 1.25, y, z, 0.55, 0.55, 1.9, flat)
      }
      return
    }
    if (w === 7) {
      part('crate', 0xbf152c, 0, 0, 0, 1.38, 0.68, 2.4)
      part('crate', 0x262633, 0, 0.42, -0.24, 0.88, 0.25, 1.05)
      part('crate', 0xfff7f4, 0, 0.05, 0.97, 1.45, 0.63, 0.36)
      for (let i of [-1, 1]) {
        part('ball', 0xffd923, i * 0.33, 0.23, 1.2, 0.15)
        for (let side of [-1, 1]) part('crate', 0x171820, i * 0.85, -0.13, side * 0.73, 0.47, 0.86, 0.75)
      }
      part('glow', 0x21ddff, 0, 0, -1.69, 0.55, 0.47, 1.05)
      return
    }
    const rocket = w === 2,
      artillery = w === 4,
      nuke = w === 10
    const c = rocket ? 0x40bfff : nuke ? 0xd4ff00 : artillery ? 0xff4230 : 0xff8318
    if (rocket || nuke) {
      const size = nuke ? 0.48 : 0.24
      part('tube', nuke ? 0x314525 : 0xe8ecf1, 0, 0, 0, size, size, 2.1)
      part('shard', nuke ? 0xf9cb22 : 0xf62020, 0, 0, 1.05, size, size, 0.7)
      part('crate', 0xd32722, 0, 0, -0.79, size * 3.4, 0.15, 0.65)
      part('crate', 0xd32722, 0, 0, -0.79, 0.15, size * 3.4, 0.65)
      part('glow', c, 0, 0, -1.6, size * 1.7, size * 1.7, 1.3)
    } else {
      const r = artillery ? 0.44 : w === 1 ? 0.175 : 0.23
      part('shard', 0xfffbd6, 0, 0, 0, r, r, r * 2)
      part('glow', c, 0, 0, -0.28, r * 2, r * 2, 1.6)
      part('halo', c, 0, 0, -0.93, r * 2.7, r * 2.7, 2.5)
    }
    let history = trails.get(s.id)
    if (!history) {
      history = []
      trails.set(s.id, history)
    }
    const ttl = rocket || nuke ? 0.45 : 0.14
    for (const p of history) {
      p.age += dt
      const f = p.age / ttl
      if (f >= 1) continue
      if (rocket || nuke)
        draw(
          'ball',
          0xb3ada4,
          p.x - 1.6 * direction.x,
          p.y - 1.6 * direction.y + f,
          p.z - 1.6 * direction.z,
          (0.22 + f * 0.42) * (1 - f * f),
        )
      else draw('glow', c, p.x, p.y, p.z, 0.23 * (1 - f))
    }
    while (history.length && history[0].age >= ttl) history.shift()
    if (!history.length || history[history.length - 1].age > 0.014) history.push({ x, y, z, age: 0 })
  }

  // Deterministic directions keep each ember on a smooth parabolic path.
  function fireball(e: Effect, f: number, scale: number, nuke: boolean) {
    const { x, y, z } = e
    const rise = 1 - (1 - f) ** 2
    const radius = scale * (nuke ? 5 : 3)
    const capY = y + rise * scale * (nuke ? 16 : 13)
    for (let i = 0; i < 32; i++) {
      const phase = i * 2.39996
      const u = (i + 1) / 32
      const r = (0.18 + 0.26 * u) * radius * (0.5 + rise)
      const sz = radius * (0.25 + 0.4 * u) * (1 - pow(f, 3))
      const h = y + (capY - y) * u
      const burning = f < 0.37 + 0.19 * sin(i)
      draw(
        'ball',
        burning ? (i % 2 ? 0xff3900 : 0xffac20) : i % 3 === 0 ? 0x4a4240 : 0x393435,
        x + cos(phase) * r + scale * f * 2 * u,
        h,
        z + sin(phase) * r,
        sz * 0.8,
        sz,
        sz * 0.81,
      )
      if (burning) draw('halo', 0xff5d07, x + cos(phase) * r, h, z + sin(phase) * r, sz * 1.6)
    }
    if (nuke) {
      const expand = 1 - (1 - min(1, f * 3)) ** 2
      if (f < 0.33) {
        draw('dome', 0xffdb79, x, y, z, 55 * expand, 40 * expand, 55 * expand)
        draw('ring', 0xffbd3d, x, y + 0.75, z, 55 * expand, 55 * expand, 15, flat)
      }
      for (let i = 0; i < 44; i++) {
        const a = i * 2.39996
        const r = scale * (i % 2 ? 3 : 6) * expand
        const size = scale * (2.9 + 0.75 * sin(i * 1.829)) * (1 - f ** 3)
        draw(
          'ball',
          f < 0.23 ? 0xffcf46 : i % 3 ? 0x544d4b : 0x716964,
          x + r * cos(a) + scale * f * 2,
          capY + (i % 2 ? scale : 0),
          z + r * sin(a),
          size,
          size * 0.68,
          size,
        )
      }
    }
    if (f < 0.45) {
      for (let i = 0; i < 24; i++) {
        const a = i * 2.92,
          d = (5 + 5 * cos(a * 3.18)) * f * scale * 2
        const h = scale * (15 + sin(i) * 10) * f - 46 * scale * f * f
        if (h > 0) draw('shard', i % 2 ? 0xffef99 : 0xff7900, x + d * cos(a), y + h, z + d * sin(a), 0.21 * scale)
      }
    }
  }

  function pulse({ e, age, life }: Pulse) {
    const f = age / life,
      r = 1 - f,
      { x, y, z, kind, weapon: w } = e
    if (kind === 'nuke' || kind === 'boom') {
      fireball(e, f, kind === 'nuke' ? 3.2 : 1, kind === 'nuke')
      return
    }
    if ((kind === 'beam' || kind === 'sonic') && e.end) {
      const end = e.end
      basis.position.set(x, y, z)
      direction.set(end.x - x, end.y - y, end.z - z)
      const d = direction.length()
      basis.quaternion.setFromUnitVectors(up, direction.normalize())
      if (kind === 'beam') {
        const c = w === 9 ? 0xffae0a : 0x21eaff
        part('tube', 0xffffff, 0, 0, d * 0.5, 0.1 * r, 0.1 * r, d)
        part('glow', c, 0, 0, d * 0.5, 0.35 * r, 0.35 * r, d * 0.84)
        draw('glow', c, end.x, end.y, end.z, 1.6 * r)
      } else {
        for (let i = 0; i < 6; i++) {
          const q = f * 1.28 - i * 0.058
          if (q > 0 && q < 1) part('ring', i % 2 ? 0xb769ff : 0x66ecff, 0, 0, q * d, 1 + q * 10, 1 + q * 10, 6)
        }
      }
      return
    }
    if (kind === 'percussion') {
      draw('glow', 0xfffdcc, x, y, z, 1.08 * r)
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8
        draw('shard', 0xffb122, x + f * cos(a) * 2, y + f, z + f * sin(a) * 2, 0.1, 0.24, 0.1)
      }
      return
    }
    if (kind === 'hit') {
      const size = w === 4 || w === 7 ? 12 : w === 5 || w === 6 ? 8 : w === 2 ? 6 : 3
      draw('ring', 0xffcb34, x, y + 0.25, z, size * (1 - r * r), size * (1 - r * r), size * r, flat)
      draw('glow', 0xffbc28, x, y + f, z, r * size * 0.48)
      for (let i = 0; i < 8; i++) {
        const a = i * 2.39996,
          b = f * size * 0.42
        draw(
          'ball',
          i % 2 ? 0xff682a : 0x847b71,
          x + b * cos(a),
          y + size * f * (0.4 + i * 0.09),
          z + b * sin(a),
          r * size * 0.21,
        )
      }
      return
    }
    if (kind === 'jet') {
      for (let i of [-1, 1]) draw('glow', 0x66bcff, x + i * 0.94, y + f * 7, z, r * 0.9, r * 6, r * 0.9)
      draw('ring', 0x80e8ff, x, y + 0.2, z, f * 6, f * 6, r, flat)
    } else if (kind === 'cloak' || kind === 'pickup') {
      const c = w === 13 ? 0x6fff98 : w === 12 ? 0x51edff : 0xbc5aff
      for (let i = 0; i < 3; i++) draw('ring', c, x, y - 1 + 4 * f + i * 0.6, z, 2.36 * r, 2.36 * r, 3, flat)
    } else if (kind === 'shot') draw('glow', 0xff9629, x, y, z, r * 1.12)
  }

  function update(shots: Shot[], dt: number) {
    time += dt
    flashTime = max(0, flashTime - dt)
    if (flash && (flashTime > 0 || flash.style.opacity !== '0'))
      flash.style.opacity = String((flashTime / 0.55) ** 2 * 0.94)
    for (const mesh of meshes) mesh.count = 0
    for (const id of trails.keys()) if (!shots.some((s) => s.id === id)) trails.delete(id)
    for (const s of shots) projectile(s, dt)
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i]
      pulse(p)
      p.age += dt
      if (p.age >= p.life) pulses.splice(i, 1)
    }
    for (const m of meshes)
      if (m.count) {
        m.instanceMatrix.clearUpdateRanges()
        m.instanceMatrix.addUpdateRange(0, m.count * 16)
        m.instanceMatrix.needsUpdate = true
        if (m.instanceColor) {
          m.instanceColor.clearUpdateRanges()
          m.instanceColor.addUpdateRange(0, m.count * 3)
          m.instanceColor.needsUpdate = true
        }
      }
  }

  function dispose() {
    root.removeFromParent()
    for (const m of meshes) {
      m.geometry.dispose()
      m.material.dispose()
      m.dispose()
    }
    flash?.remove()
  }

  return { update, effect, dispose }
}
