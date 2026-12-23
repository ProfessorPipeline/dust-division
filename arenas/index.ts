import type { MapData, XZ } from '../types'

export const names = [
  'Grass 1',
  'Grass 2',
  'Pyramids 1',
  'Pyramids 2',
  'Canyon 1',
  'Canyon 2',
  'Arctic 1',
  'Techno 1',
]
const { abs, min, max, cos, sin, hypot, floor, exp } = Math
const clamp = (t: number) => min(1, max(0, t))
const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export const cells = (m: { half: number }) => m.half

// A rounded staircase preserves traction at the vertical courses.
function terraces(y: number, step: number) {
  const u = y / step
  return step * (floor(u) + smooth(u - floor(u)))
}
function relief(i: number, x: number, z: number) {
  const a = abs(x),
    b = abs(z)
  switch (i) {
    case 0:
      return (
        4 + 2.25 * cos(x / 12) * sin(z / 14) + 1.55 * sin(x / 9) * sin(z / 9) + 0.7 * cos(x / 6) * cos(z / 10)
      )
    case 1:
      return (
        8 + 6 * sin(x / 18) * sin(z / 17) + 2 * cos(x / 8) * cos(z / 18) + 7 * exp(-((z / 14) ** 2)) * cos(x / 26)
      )
    case 2:
      return 1 + terraces(max(0, 22 - 0.68 * max(a, b), 15 - 0.56 * max(abs(a - 51), abs(b - 43))), 2.1)
    case 3:
      return (
        1 +
        terraces(max(0, 19 - 0.65 * max(abs(a - 36), abs(b - 23)), 13 - 0.58 * max(abs(x), abs(b - 61))), 2.65)
      )
    case 4: {
      // Two canyon floors, three land bridges and tall cliffs on the perimeter.
      const ridge = abs(b - 29 - 4 * sin(x / 16) * Math.sign(z))
      const cliff = 1 + 11 * smooth((ridge - 4) / 16) + 9 * smooth((a - 58) / 18)
      const span = max(0, 1 - smooth((min(a, abs(a - 52)) - 4) / 11)) * 12
      return terraces(max(cliff, span), 2)
    }
    case 5: {
      const channel = min(abs(a - 31 - 9 * cos(z / 14)), abs(b - 37 - 6 * sin(x / 12) * Math.sign(z)))
      const crest = 16 * smooth((channel - 4) / 23)
      return 2 + terraces(max(crest, 12 * smooth((a - 61) / 18)), 2.3)
    }
    case 6:
      return (
        1 +
        0.55 * cos(z / 12) * cos(x / 9) +
        9 * smooth((hypot(x, z) - 34) / 44) * (1 + 0.5 * cos(x / 8) * cos(z / 10))
      )
    default:
      return (
        1 +
        max(
          8 * clamp((26 - max(a, b)) / 15),
          12 * clamp((24 - max(abs(a - 49), abs(b - 34))) / 19),
          6 * clamp((a - 60) / 10),
        )
      )
  }
}

export function mapData(index: number): MapData {
  if (!Number.isInteger(index) || index < 0 || index >= names.length) throw Error('Unknown arena')
  const half = [80, 104, 96, 98, 90, 88, 92, 86][index]
  const grip = [1, 0.94, 1.26, 1.21, 0.96, 0.85, 0.24, 0.87][index]
  const towers: XZ[] = [],
    ramps: MapData['ramps'] = []
  const tower = (x: number, z: number) => towers.push({ x, z })
  function sites(x: number, z: number) {
    tower(x, z)
    tower(-x, -z)
  }
  function pair(x: number, z: number, d: number, h: number, w = 12, dir = -1) {
    for (const s of [-1, 1]) ramps.push({ x: s * x, z: s * z, w, d, h, dir: s * dir })
  }
  switch (index) {
    case 0:
      tower(0, 0)
      sites(45, 5)
      pair(9, 34, 16, 6)
      pair(-21, 32, 14, 6)
      pair(59, 19, 17, 8)
      pair(-46, 49, 12, 5, 11, 1)
      break
    case 1:
      tower(0, 0)
      sites(63, 0)
      sites(30, 53)
      pair(7, 49, 25, 10, 15)
      pair(-32, 33, 24, 9)
      pair(62, 41, 20, 7)
      pair(-86, 10, 26, 12, 14, 1)
      break
    case 2:
      tower(0, 0)
      sites(51, 43)
      sites(49, -10)
      pair(7, 47, 18, 8)
      pair(-20, 46, 16, 9)
      pair(-66, 21, 15, 7, 13, 1)
      pair(76, 29, 20, 10)
      break
    case 3:
      tower(0, 0)
      sites(36, 23)
      sites(36, -23)
      pair(-20, 50, 17, 6)
      pair(5, 25, 18, 8)
      pair(65, 13, 18, 8)
      pair(-65, 58, 16, 9, 14, 1)
      break
    case 4:
      tower(0, 0)
      sites(51, 32)
      pair(20, 50, 16, 7)
      pair(-23, 48, 16, 9)
      pair(52, 12, 14, 7, 12, 1)
      pair(-68, 21, 18, 8)
      break
    case 5:
      tower(0, 0)
      sites(60, 12)
      sites(-23, 38)
      pair(7, 53, 16, 7)
      pair(-45, 20, 16, 8)
      pair(53, 45, 22, 10)
      pair(-13, 26, 16, 7, 10, 1)
      break
    case 6:
      tower(0, 0)
      sites(60, 18)
      pair(7, 40, 18, 9)
      pair(-23, 37, 17, 8)
      pair(40, 8, 19, 9, 14, 1)
      pair(-61, 48, 18, 10)
      break
    case 7:
      tower(0, 0)
      sites(49, 34)
      sites(-49, 34)
      pair(7, 40, 24, 12, 14)
      pair(-19, 41, 21, 10, 15)
      pair(40, 8, 18, 10, 12, 1)
      pair(-67, 15, 18, 9)
      break
  }
  // Sample the surface once. The server and renderer share the exact same
  // piecewise-planar triangles, including climbable steps and flattened pads.
  const n = cells({ half }),
    stride = n + 1,
    grid = new Float32Array(stride * stride)
  const pads = [
    ...[-1, 1].flatMap((s) => [-21, -7, 7, 21].map((x) => ({ x, z: s * half * 0.78, w: 2.5, d: 2.5, fade: 6 }))),
    ...towers.map((t) => ({ ...t, w: 6, d: 6, fade: 10 })),
    ...ramps.map((t) => ({ ...t, w: t.w / 2 + 1.6, d: t.d / 2 + 1.6, fade: 10 })),
  ]
  const flat = pads.map((p) => ({ ...p, y: relief(index, p.x, p.z) }))
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = 2 * i - half,
        z = 2 * j - half
      const y = relief(index, x, z)
      let influence = 0,
        weight = 0,
        target = 0
      for (const p of flat) {
        const edge = max(abs(x - p.x) - p.w, abs(z - p.z) - p.d)
        if (edge >= p.fade) continue
        const amount = smooth(1 - max(0, edge) / p.fade)
        const importance = amount / (0.04 + max(0, edge))
        target += importance * p.y
        weight += importance
        influence = max(influence, amount)
      }
      grid[j * stride + i] = weight ? y + influence * (target / weight - y) : y
    }
  function base(x: number, z: number) {
    const u = min(n, max(0, (x + half) / 2)),
      v = min(n, max(0, (z + half) / 2))
    const i = min(n - 1, floor(u)),
      j = min(n - 1, floor(v)),
      s = u - i,
      t = v - j,
      k = i + j * stride
    return s + t <= 1
      ? grid[k] * (1 - s - t) + grid[k + 1] * s + grid[k + stride] * t
      : grid[k + stride + 1] * (s + t - 1) + grid[k + stride] * (1 - s) + grid[k + 1] * (1 - t)
  }
  function height(x: number, z: number) {
    const y = base(x, z)
    for (const r of ramps) {
      if (abs(x - r.x) <= r.w / 2 && abs(z - r.z) <= r.d / 2) return y + r.h * (0.5 + (r.dir * (z - r.z)) / r.d)
    }
    return y
  }
  const pickups: MapData['pickups'] = []
  function cache(x: number, z: number, extra = 0) {
    for (const s of [1, -1]) pickups.push({ x: s * x, z: s * z, y: height(s * x, s * z) + 1.35 + extra })
  }
  cache(7, half * 0.61)
  cache(-21, half * 0.62)
  cache(half * 0.78, half * 0.7)
  cache(-half * 0.73, half * 0.59)
  cache(half * 0.87, -3)
  cache(30, 0)
  cache(0, half * 0.34)
  cache(-half * 0.43, half * 0.25)
  cache(half * 0.43, half * 0.32, index === 3 ? 4 : 0)
  const jump = ramps[0]
  cache(jump.x, jump.z + jump.dir * (jump.d / 2 + 5), jump.h + 1)
  return { index, half, grip, towers, ramps, pickups, height, base }
}
