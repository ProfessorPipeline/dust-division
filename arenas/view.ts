import * as T from 'three'
import { cells } from './index'
import type { MapData, Tower, Pickup } from '../types'

const { sin, cos, abs, min, max, PI, hypot } = Math
const TAU = 2 * PI
const skyColors = [
  [0xb4e3fb, 0x2965bc, 0x65a645, 0xaec453, 0x487436],
  [0xffe6c6, 0x438cc7, 0x569b40, 0xb7bf50, 0x627343],
  [0xffe7b5, 0x2074c2, 0xdfa457, 0xffd789, 0x9e5735],
  [0xffb871, 0x61348f, 0xdb7e3a, 0xffbe64, 0x873a2e],
  [0xffe3ab, 0x499aaa, 0xb16532, 0xfbba4e, 0x84472d],
  [0xffc096, 0xa72d32, 0xb24d28, 0xee8b3c, 0x742e2c],
  [0xd6f6ff, 0x355ab0, 0x6bbdd8, 0xf2fbff, 0x739bbd],
  [0x293262, 0x08061c, 0x32304e, 0x443d63, 0x151637],
]
const weapon = [
  '73 mm',
  'Twin 73s',
  'Guided missile',
  'Laser cannon',
  'Mortar',
  'Proximity mine',
  'Remote mines',
  'S.H.A.R.K.',
  'Sonic blaster',
  'Combat drone',
  'Nuclear device',
  'Jet pack',
  'Stealth shield',
  'Repair',
]
type P = [number, number, number]

export function scenery(scene: T.Scene, map: MapData) {
  const { index, half, base } = map,
    n = cells(map),
    snow = index === 6,
    neon = index === 7,
    grass = index < 2
  const [skyLow, skyHigh, low, high, rock] = skyColors[index]
  const root = new T.Group()
  scene.add(root)
  let seed = 87361 + index
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const textures: T.Texture[] = []
  function texture(canvas: HTMLCanvasElement) {
    const t = new T.CanvasTexture(canvas)
    textures.push(t)
    t.colorSpace = T.SRGBColorSpace
    return t
  }
  scene.background = new T.Color(skyLow)
  scene.fog = new T.Fog(skyLow, half * 0.89, half * 3.1)
  const sun = new T.DirectionalLight(neon ? 0x9bafff : snow ? 0xfffaff : 0xfff2d5, neon ? 1.7 : 1.9)
  sun.position.set(-half * 0.59, half * 1.35, -half * 0.79)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  const b = half * 1.36
  Object.assign(sun.shadow.camera, { left: -b, right: b, bottom: -b, top: b, near: 0.1, far: half * 3.25 })
  sun.shadow.normalBias = 0.09
  sun.shadow.bias = -0.0002
  root.add(
    sun,
    new T.HemisphereLight(neon ? 0xbfc6ff : 0xf7fbff, snow ? 0xabc7ed : neon ? 0xcc86ff : 0xdbb685, 1.72),
  )
  const dome = new T.Mesh(
    new T.SphereGeometry(325, 32, 16),
    new T.ShaderMaterial({
      uniforms: { a: { value: new T.Color(skyLow) }, b: { value: new T.Color(skyHigh) }, neon: { value: +neon } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);}',
      fragmentShader: `varying vec3 v;uniform vec3 a,b;uniform float neon;
      void main(){vec3 ray=normalize(v);
      vec3 c=mix(a,b,smoothstep(.03,.61,ray.y));
      float s=max(0.,dot(ray,normalize(vec3(-.6,.5,-1.))));
      c+=mix(vec3(1.,.82,.47),vec3(.69,.06,.36),neon)*(.55*pow(s,31.)+1.6*smoothstep(.996,.9963,s));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }`,
    }),
  )
  root.add(dome)
  // Matching triangle split with the authoritative ground sampler.
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = neon ? '#dedede' : '#ededed'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 16500; i++) {
    ctx.fillStyle = rand() < 0.52 ? '#fff9' : '#18120c23'
    ctx.fillRect(rand() * 256, rand() * 256, rand() * 3 + 1, rand() * 2 + 1)
  }
  if (neon || index === 2 || index === 3) {
    ctx.lineWidth = neon ? 2 : 1
    ctx.strokeStyle = neon ? 'white' : '#51362346'
    for (let i = 0; i < 4; i++)
      for (let j = -1; j < 4; j++) ctx.strokeRect(j * 64 + (neon ? 0 : (i % 2) * 32), i * 64, 64, 64)
  }
  const soil = texture(tile)
  soil.wrapS = soil.wrapT = T.RepeatWrapping
  soil.anisotropy = 2
  const terrain = new T.PlaneGeometry(half * 2, half * 2, n, n).rotateX(-PI / 2)
  const pos = terrain.attributes.position,
    uv = terrain.attributes.uv
  const colors = new Float32Array(pos.count * 3)
  const ca = new T.Color(low),
    cb = new T.Color(high),
    cr = new T.Color(rock),
    c = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      h = base(x, z)
    pos.setY(i, h)
    uv.setXY(i, x / 12, z / 12)
    const steep = hypot(base(x + 0.6, z) - base(x - 0.6, z), base(x, z + 0.6) - base(x, z - 0.6))
    const noise = sin(x * 0.36) * cos(z * 0.31) * 0.17 + sin(z * 0.15) * cos(x * 0.14) * 0.23
    let tint = grass
      ? 0.34 + noise
      : snow
        ? 0.18 + min(0.84, (h - 0.8) * 0.51) + noise * 0.38
        : h / 18 + noise * 0.42
    if (!grass && !snow && !neon) tint += 0.22 * cos(h * 2.7)
    c.copy(ca)
      .lerp(cb, max(0, min(1, tint)))
      .lerp(cr, min(0.8, steep * 0.64))
      .multiplyScalar(0.96 + 0.08 * rand())
    if (neon && (abs(x) % 6 === 0 || abs(z) % 6 === 0)) c.multiplyScalar(1.48)
    c.toArray(colors, 3 * i)
  }
  terrain.setAttribute('color', new T.BufferAttribute(colors, 3))
  terrain.computeVertexNormals()
  const floor = new T.Mesh(terrain, new T.MeshLambertMaterial({ map: soil, vertexColors: true }))
  floor.receiveShadow = true
  root.add(floor)

  // Batch all opaque detail into vertex-coloured geometry, one call per material.
  let verts: number[] = [],
    rgb: number[] = []
  function tri(color: number, a: P, b: P, d: P) {
    verts.push(...a, ...b, ...d)
    c.setHex(color)
    for (let i = 0; i < 3; i++) rgb.push(c.r, c.g, c.b)
  }
  function quad(col: number, a: P, b: P, d: P, e: P) {
    tri(col, a, b, d)
    tri(col, a, d, e)
  }
  function bake(glow = false, shadow = false) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geo.computeVertexNormals()
    const mat = { vertexColors: true, side: T.DoubleSide }
    const m = new T.Mesh(geo, glow ? new T.MeshBasicMaterial(mat) : new T.MeshLambertMaterial(mat))
    m.castShadow = shadow
    m.receiveShadow = shadow
    root.add(m)
    verts = []
    rgb = []
  }
  // Polygonal truncated cones, boxes and desert buttes.
  function spire(
    col: number,
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    h: number,
    n = 7,
    a = 0,
    w = 1,
  ) {
    const pt = (i: number, u: number, v: number): P => [
      x + cos((i * TAU) / n + a) * u * w,
      v,
      z + sin((i * TAU) / n + a) * u,
    ]
    for (let i = 0; i < n; i++) {
      const lo = pt(i, r, y),
        hi = pt(i, t, y + h),
        lo2 = pt(i + 1, r, y),
        hi2 = pt(i + 1, t, y + h)
      tri(col, lo, hi, lo2)
      if (t) {
        tri(col, hi, hi2, lo2)
        tri(col, hi2, hi, [x, y + h, z])
      }
    }
  }
  const dark = 0x252835,
    steel = 0x58596b,
    gold = neon ? 0x29f2ff : 0xffbc28
  for (let k = 0; k < 64; k++) {
    const a = (TAU * k) / 64,
      r = ((1.03 + rand() * 0.19) * half) / max(abs(cos(a)), abs(sin(a))) + 21
    const x = r * cos(a),
      z = r * sin(a),
      h = 27 + rand() * 39
    if (grass || snow) {
      const foot = 25 + rand() * 19
      const mid = foot * 0.36 + 2
      const cap = snow || h > 54
      spire(snow ? 0x6d94bb : 0x688854, x, -6, z, foot, cap ? mid : 3, cap ? h * 0.64 : h, 7)
      if (cap) spire(snow ? 0xe5faff : 0xb8c9b9, x, h * 0.64 - 6, z, mid, 2, h * 0.36, 7)
      for (let j = 0; j < 3; j++) {
        const d = (half * (1.015 + rand() * 0.08)) / max(abs(cos(a)), abs(sin(a)))
        const u = (d + rand() * 4) * cos(a),
          v = (d + rand() * 4) * sin(a),
          y = base(u, v) - 1
        const height = 6 + rand() * 10
        spire(0x563925, u, y - 3, v, 0.55, 0.44, 6, 5)
        spire(snow ? 0x436b7f : 0x286347, u, y + 1, v, 2.5, 0, height * 0.68, 6)
        spire(snow ? 0xecffff : 0x347a42, u, y + height * 0.31, v, 2.15, 0, height * 0.73, 6)
      }
    } else if (neon) {
      spire(dark, x, -5, z, 11, 11, h, 4, PI / 4)
      spire(0x10c7ff, x, h - 5, z, 11.1, 11.1, 0.4, 4, PI / 4)
      for (let j = 7; j < h - 9; j += 7) spire(k % 2 ? 0x2981aa : 0x60479b, x, j, z, 11.05, 11.05, 1, 4, PI / 4)
    } else if (index < 4) {
      if (k % 3 === 0) spire(0xd49a53, x, -5, z, 54, 1, h, 4, PI / 4)
      if (k % 4 === 0) {
        const u = x * 0.88,
          v = z * 0.88
        spire(0xb98040, u, 0, v, 4, 2, 26, 4, PI / 4)
        spire(0xffcd46, u, 26, v, 2, 0, 5, 4, PI / 4)
      }
    } else {
      const radius = 11 + rand() * 11
      spire(rock, x, -6, z, radius + 8, radius, h + 6)
      spire(0xdd7a43, x, h * 0.62, z, radius + 4, radius + 3, 4)
      spire(0xfbad4e, x, h, z, radius + 1, radius + 1, 3)
    }
  }
  bake()
  if (!neon)
    for (let k = 0; k < 20; k++) {
      const a = (k * TAU) / 20,
        r = half * 1.9,
        y = 58 + rand() * 54
      for (let j = -2; j <= 2; j++) {
        const x = r * cos(a) + j * 10 * sin(a),
          z = r * sin(a) - j * 10 * cos(a)
        spire(0xfff8ea, x, y, z, 14, 10, (3 - abs(j)) * 3.5, 7)
      }
    }
  // Retaining walls trace the playable boundary.
  for (let s of [-1, 1])
    for (let u = -half; u < half; u += 4) {
      for (let f of [true, false]) {
        const pt = (v: number, dy: number): P => {
          const x = f ? u + v : s * half,
            z = f ? s * half : u + v
          return [x, base(x, z) + dy, z]
        }
        quad(dark, pt(0, -2), pt(4, -2), pt(4, 1.04), pt(0, 1.04))
        const accent = neon ? 0x78edff : f ? (s === 1 ? 0x2050d1 : 0xdd302a) : 0xdfad56
        quad(u % 8 === 0 ? 0xfef5d6 : accent, pt(0, 1.04), pt(4, 1.04), pt(4, 1.56), pt(0, 1.56))
      }
    }
  bake(true)
  if (index === 4)
    for (const path of [-52, 0, 52])
      for (const direction of [-1, 1]) {
        for (let s = 12; s < 46; s += 2) {
          const road = (dx: number, dz: number): P => [
            path + dx,
            base(path + dx, (s + dz) * direction) + 0.085,
            direction * (s + dz),
          ]
          quad(s % 4 ? steel : dark, road(-4, 0), road(4, 0), road(4, 2), road(-4, 2))
          for (let side of [-1, 1]) {
            const stripe = side * 4
            quad(
              s % 4 ? gold : dark,
              road(stripe, 0),
              road(stripe + 0.52 * side, 0),
              road(stripe + 0.52 * side, 2),
              road(stripe, 2),
            )
          }
        }
      }
  for (const ramp of map.ramps) {
    const { x, z, w, d, h, dir } = ramp
    const point = (u: number, v: number, dy = 0): P => [x + u, base(x, z) + h * v + dy, z + dir * (v - 0.5) * d]
    const strip = (col: number, l: number, r: number, a: number, b: number, y = 0.05) =>
      quad(col, point(l, a, y), point(r, a, y), point(r, b, y), point(l, b, y))
    const q = w / 2
    strip(0x393d50, -q, q, 0, 1, 0.028)
    for (let i = 1; i < d; i++) strip(steel, -q, q, i / d, (i + 0.08) / d)
    for (const s of [-1, 1]) {
      tri(dark, point(q * s, 0), point(q * s, 1), point(q * s, 1, -h - 1))
      // Riveted side rails and hazard slashes distinguish the launch direction.
      const rail = (v: number, depth: number): P => point((q + 0.022) * s, v, -depth)
      quad(steel, rail(0.1, 0.12), rail(1, 0.12), rail(1, 0.42), rail(0.1, 0.42))
      quad(gold, rail(0.28, 0.5), rail(1, 0.5), rail(1, 0.62), rail(0.28, 0.62))
      for (let j = 2; j < 8; j++) {
        const v = j / 8
        quad(steel, rail(v, 0.65), rail(v + 0.018, 0.65), rail(v + 0.018, (v + 0.018) * h), rail(v, v * h))
      }
      strip(gold, s * q, s * (q - 0.84), 0, 1, 0.081)
      for (let j = 0; j < 10; j++) strip(dark, s * q, s * (q - 0.84), j / 10, j / 10 + 0.048, 0.101)
      for (let j = 0; j < 3; j++) {
        const a = 0.1 + j * 0.29,
          b = a + 0.13
        quad(
          neon ? 0x14eaf3 : 0xffde73,
          point(0, b, 0.1),
          point(q * 0.6 * s, a, 0.1),
          point(q * 0.6 * s, a + 0.075, 0.1),
          point(0, b + 0.075, 0.1),
        )
      }
    }
    quad(dark, point(q, 1), point(-q, 1), point(-q, 1, -h - 1), point(q, 1, -h - 1))
    const back = (u: number, v: number): P => [x + u, base(x, z) + h * v, z + dir * (d / 2 + 0.025)]
    for (let i = 0; i < 8; i++) {
      const l = -q + (w * i) / 8,
        r = l + w / 8
      quad(steel, back(l, 0), back(l + 0.12, 0), back(l + 0.12, 0.84), back(l, 0.84))
      quad(i % 2 ? gold : steel, back(l, 0.84), back(r, 0.84), back(r, 0.97), back(l, 0.97))
    }
  }
  for (const { x, z } of map.towers) {
    const y = base(x, z)
    spire(dark, x, y - 0.22, z, 1.8, 1.4, 0.65, 8)
    spire(steel, x, y + 0.43, z, 0.36, 0.25, 8.5, 8)
    spire(dark, x, y + 7.7, z, 0.45, 1.3, 1, 8)
    spire(steel, x, y + 8.7, z, 1.3, 1.3, 0.24, 8)
  }
  bake(false, true)
  function beamMaterial(color: number, opacity: number) {
    return new T.ShaderMaterial({
      uniforms: { tint: { value: new T.Color(color) }, opacity: { value: opacity } },
      vertexShader: `varying vec2 vUV;
      void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 tint;uniform float opacity;varying vec2 vUV;
      void main(){float y=vUV.y;
        gl_FragColor=vec4(tint,opacity*(1.-smoothstep(.15,1.,y))*(.8+.2*cos(vUV.x*100.53)));
        #include <colorspace_fragment>
      }`,
      transparent: true,
      depthWrite: false,
    })
  }
  function place<G extends T.BufferGeometry, M extends T.Material>(
    geo: G,
    mat: M,
    x: number,
    y: number,
    z: number,
  ) {
    const obj = new T.Mesh(geo, mat)
    obj.position.set(x, y, z)
    root.add(obj)
    return obj
  }
  const ownerColor = (value: number) => (value > 0 ? 0x206aff : value < 0 ? 0xff2121 : 0xfffefa)
  const towers = map.towers.map(({ x, z }) => {
    const ground = base(x, z)
    const lamp = new T.MeshBasicMaterial({ color: 0xffffff })
    const core = place(new T.OctahedronGeometry(1.42), lamp, x, ground + 10.2, z)
    const beam = beamMaterial(0xffffff, 0.82)
    place(new T.CylinderGeometry(0.75, 0.44, 66, 8, 1, true), beam, x, ground + 43, z)
    const glow = beamMaterial(0xffffff, 0.24)
    place(new T.CylinderGeometry(2.4, 1.4, 69, 12, 1, true), glow, x, ground + 44, z)
    function circle(radius: number, width: number, offset: number, mat: T.MeshBasicMaterial) {
      const geo = new T.RingGeometry(radius - width, radius, 80, 1, PI / 2).rotateX(-PI / 2)
      const attr = geo.attributes.position
      for (let j = 0; j < attr.count; j++)
        attr.setY(j, base(x + attr.getX(j), z + attr.getZ(j)) - ground + offset)
      place(geo, mat, x, ground, z)
      return geo
    }
    circle(7, 0.25, 0.135, lamp)
    const progress = new T.MeshBasicMaterial({ color: 0xffffff })
    const arc = circle(6.6, 0.62, 0.155, progress)
    const halo = place(new T.TorusGeometry(1.81, 0.1, 4, 32), lamp, x, ground + 10.2, z)
    return (t: Tower, time: number) => {
      core.rotation.y = time * 2
      halo.rotation.x = PI / 2 + 0.24 * sin(time * 2)
      halo.rotation.y = 0.27 * cos(time * 2)
      const tint = ownerColor(t.owner)
      lamp.color.setHex(tint)
      beam.uniforms.tint.value.setHex(tint)
      glow.uniforms.tint.value.setHex(tint)
      glow.uniforms.opacity.value = 0.38 + 0.12 * sin(time * 5)
      progress.color.setHex(ownerColor(t.progress))
      arc.setDrawRange(0, 6 * Math.floor(80 * min(1, abs(t.progress))))
    }
  })
  const count = map.pickups.length
  const labels = new Map<number, T.SpriteMaterial>()
  function label(id: number) {
    let mat = labels.get(id)
    if (!mat) {
      const cn = document.createElement('canvas')
      cn.width = 256
      cn.height = 48
      const ctxt = cn.getContext('2d')!
      ctxt.font = 'bold 25px Arial'
      ctxt.textAlign = 'center'
      ctxt.fillStyle = '#100934dd'
      ctxt.fillRect(0, 1, 256, 46)
      ctxt.fillStyle = '#f6e8ff'
      ctxt.fillText(weapon[id] || 'Pickup', 128, 33, 241)
      mat = new T.SpriteMaterial({ map: texture(cn), depthWrite: false })
      labels.set(id, mat)
    }
    return mat
  }
  const ringBatch = new T.InstancedMesh(
    new T.TorusGeometry(1, 0.071, 4, 20).rotateX(PI / 2),
    new T.MeshBasicMaterial(),
    count * 5,
  )
  ringBatch.frustumCulled = false
  const column = new T.InstancedMesh(
    new T.CylinderGeometry(1.08, 1.08, 4.2, 12, 1, true),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.23,
      color: 0x6239ff,
      depthWrite: false,
    }),
    count,
  )
  column.frustumCulled = false
  root.add(ringBatch, column)
  const tmp = new T.Object3D()
  const tags = map.pickups.map((p) => {
    const lod = new T.LOD()
    const spr = new T.Sprite(label(0))
    spr.scale.set(4.5, 0.84, 1)
    lod.addLevel(spr, 0)
    lod.addLevel(new T.Object3D(), 29, 0.06)
    lod.position.set(p.x, p.y + 2.55, p.z)
    root.add(lod)
    return { spr, lod }
  })
  const tint = new T.Color()
  function update(current: Tower[], pickups: Pickup[], time: number) {
    for (let i = 0; i < towers.length; i++) {
      if (current[i]) towers[i](current[i], time)
    }
    let used = 0
    for (let i = 0; i < tags.length; i++) {
      const p = pickups[i],
        tag = tags[i]
      tag.lod.visible = !!p && p.cooldown <= 0
      if (!tag.lod.visible) continue
      tag.spr.material = label(p.weapon)
      const bob = 0.15 * sin(time * 3 + i)
      tmp.position.set(p.x, p.y + 0.62, p.z)
      tmp.scale.setScalar(1)
      tmp.updateMatrix()
      column.setMatrixAt(used, tmp.matrix)
      for (let k = 0; k < 5; k++) {
        tmp.scale.setScalar(1.1 + 0.19 * sin(time * 3 + i + k * 0.85))
        tmp.position.y = p.y - 0.96 + k * 0.6 + bob
        tmp.updateMatrix()
        ringBatch.setMatrixAt(used * 5 + k, tmp.matrix)
        ringBatch.setColorAt(used * 5 + k, tint.set(k % 2 === 0 ? 0xa35fff : 0x68ddff))
      }
      used++
    }
    ringBatch.count = used * 5
    column.count = used
    ringBatch.instanceMatrix.needsUpdate = column.instanceMatrix.needsUpdate = true
    if (ringBatch.instanceColor) ringBatch.instanceColor.needsUpdate = true
  }
  function dispose() {
    scene.remove(root)
    const materials = new Set<T.Material>(labels.values())
    root.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        obj.geometry.dispose()
        materials.add(obj.material)
      }
      if (obj instanceof T.InstancedMesh) obj.dispose()
    })
    materials.forEach((m) => m.dispose())
    textures.forEach((t) => t.dispose())
    sun.shadow.dispose()
    scene.background = null
    scene.fog = null
  }
  return { update, dispose }
}
