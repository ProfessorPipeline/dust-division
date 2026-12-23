import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
export function tank(blue: boolean) {
  const body = new T.Group(),
    turret = new T.Group(),
    wheels: T.Group[] = []
  const color = blue ? 0x143bea : 0xde090e,
    armor = 0x50513b,
    black = 0x171717
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  type Part = (g: T.BufferGeometry, c: number, x: number, y: number, z: number, rx?: number, rz?: number) => void
  type Box = (c: number, x: number, y: number, z: number, w: number, h: number, d: number, r?: number) => void
  function assemble(group: T.Group, draw: (box: Box, part: Part) => void) {
    let pieces: T.BufferGeometry[] = []
    const part: Part = (geo, c, x, y, z, rx = 0, rz = 0) => {
      let g = geo.toNonIndexed()
      g.rotateX(rx).rotateZ(rz).translate(x, y, z)
      const a = new Float32Array(g.attributes.position.count * 3),
        rgb = new T.Color(c)
      for (let i = 0; i < a.length; i += 3) rgb.toArray(a, i)
      g.setAttribute('color', new T.BufferAttribute(a, 3))
      pieces.push(g)
    }
    draw((c, x, y, z, w, h, d, r = 0) => part(new T.BoxGeometry(w, h, d), c, x, y, z, r), part)
    const m = new T.Mesh(mergeGeometries(pieces), mat)
    m.castShadow = m.receiveShadow = true
    group.add(m)
  }
  assemble(body, (box, part) => {
    box(armor, 0, 0.89, 0, 2.4, 0.61, 3.8)
    box(armor, 0, 0.83, -1.9, 2.25, 0.42, 0.55, -0.48)
    for (const s of [-1, 1]) {
      box(color, s * 1.12, 1.14, 0, 0.84, 0.42, 3.96)
      box(color, s * 1.12, 0.96, -1.98, 0.83, 0.37, 0.57, -0.6)
      box(0xffffff, s * 0.89, 1.357, 0, 0.135, 0.02, 3.97)
      box(black, s * 1.15, 1.39, 1.35, 0.67, 0.085, 0.65)
      for (let i = 0; i < 5; i++) box(0x484848, s * 1.15, 1.442, 1.1 + i * 0.12, 0.58, 0.02, 0.055)
      box(black, s * 0.86, 0.85, 1.93, 0.62, 0.22, 0.11)
      box(0xff3514, s * 0.86, 0.85, 2, 0.48, 0.12, 0.04)
      box(0xffeeac, s * 1.15, 1.31, -1.99, 0.28, 0.13, 0.09)
    }
    part(new T.CylinderGeometry(0.63, 0.75, 0.22, 10), black, 0, 1.3, 0)
  })
  const wheel = new T.Group()
  assemble(wheel, (box, part) => {
    for (let [r, d, c] of [
      [0.63, 0.8, black],
      [0.42, 0.84, 0x353535],
      [0.32, 0.86, 0x101010],
      [0.17, 0.9, armor],
    ])
      part(new T.CylinderGeometry(r, r, d, 18), c, 0, 0, 0, 0, Math.PI / 2)
    for (let i = 0; i < 16; i++) {
      let a = (i * Math.PI) / 8
      box(0x292929, 0, 0.63 * Math.cos(a), 0.63 * Math.sin(a), 0.8, 0.075, 0.16, a)
    }
  })
  for (let x of [-1.32, 1.32])
    for (let z of [-1.22, 1.22]) {
      let w = wheel.clone()
      w.position.set(x, 0.66, z)
      body.add(w)
      wheels.push(w)
    }
  turret.position.y = 1.65
  body.add(turret)
  assemble(turret, (box, part) => {
    part(new T.CylinderGeometry(0.58, 0.8, 0.33, 8), armor, 0, -0.11, 0)
    box(armor, 0, 0.12, -0.38, 0.54, 0.52, 1.22)
    box(black, 0, 0.07, -1.82, 0.31, 0.31, 1.86)
    box(color, 0, 0.07, -2.87, 0.6, 0.54, 0.68)
    box(black, 0, 0.07, -3.22, 0.39, 0.33, 0.04)
    box(color, 0, 0.15, 0.25, 0.44, 0.28, 0.28)
  })
  const spring = new T.Group()
  assemble(spring, (box, part) => {
    for (let i = 0; i < 6; i++)
      part(new T.CylinderGeometry(0.13, 0.13, 0.057, 7), i % 2 ? black : 0xffcb22, 0, -0.05 * i, 0)
  })
  const shocks = wheels.map((w) => {
    const s = spring.clone()
    s.position.set(w.position.x, 1.18, w.position.z)
    body.add(s)
    return s
  })
  return {
    body,
    turret,
    mat,
    roll(d: number, steer: number, offsets: number[]) {
      wheels.forEach((w, i) => {
        w.rotation.order = 'YXZ'
        w.rotation.x -= d / 0.66
        w.rotation.y = i % 2 ? 0 : steer * 0.46
        w.position.y = 0.66 + offsets[i]
        shocks[i].scale.y = 1.5 - offsets[i] * 3
      })
    },
  }
}
