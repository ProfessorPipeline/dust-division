import * as THREE from 'three'

export function effects(scene) {
  const capacity = 520
  const bits = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial(),
    capacity,
  )
  const waves = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.94, 1, 44).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xffe6a3,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    18,
  )
  for (const mesh of [bits, waves]) {
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(mesh)
  }
  const temp = new THREE.Object3D(),
    color = new THREE.Color()
  bits.setColorAt(0, color)
  const live = [],
    rings = [],
    pool = []
  const rand = Math.random
  function burst(x, y, z, n, speed, radius, seconds, gravity, start, end, kind = 'spark') {
    for (let i = 0; i < n; i++) {
      if (live.length >= capacity) return
      const a = rand() * Math.PI * 2,
        v = speed * (0.28 + rand() * 0.72)
      const p = pool.pop() || { from: new THREE.Color(), to: new THREE.Color() }
      Object.assign(p, {
        x,
        y,
        z,
        dx: v * Math.cos(a),
        dz: v * Math.sin(a),
        dy: speed * (rand() * 1.25 + 0.06),
        gravity,
        radius: radius * (0.6 + rand() * 0.65),
        life: seconds * (0.65 + rand() * 0.5),
        t: 0,
        kind,
        a,
      })
      p.from.setHex(start)
      p.to.setHex(end)
      live.push(p)
    }
  }
  function update(dt) {
    let count = 0
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i],
        f = (p.t += dt) / p.life
      if (f >= 1) {
        live[i] = live[live.length - 1]
        live.pop()
        pool.push(p)
        continue
      }
      p.x += dt * p.dx
      p.z += dt * p.dz
      p.y += dt * p.dy
      p.dy -= dt * p.gravity
      if (p.y < 0.08 && p.dy < 0) {
        p.y = 0.08
        p.dy *= -0.42
      }
      temp.position.set(p.x, p.y, p.z)
      temp.rotation.set(p.a + p.t * 4, p.a, p.t * 3)
      if (p.kind === 'spark') {
        temp.quaternion.setFromUnitVectors(up, dir.set(p.dx, p.dy, p.dz).normalize())
        const s = p.radius * (1 - f * f)
        temp.scale.set(s, 4.2 * s, s)
      } else {
        const s = p.radius * (1 - f) * (p.kind === 'smoke' ? 0.08 + 3 * f : 1 + 1.6 * f)
        temp.scale.set(s, s * 0.88, s)
      }
      temp.updateMatrix()
      bits.setMatrixAt(count, temp.matrix)
      bits.setColorAt(count++, color.copy(p.from).lerp(p.to, f))
    }
    bits.count = count
    if (count) {
      bits.instanceMatrix.needsUpdate = true
      bits.instanceColor.needsUpdate = true
    }
    temp.rotation.set(0, 0, 0)
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]
      if ((r.t += dt) > 0.32) rings.splice(i, 1)
    }
    rings.forEach((r, i) => {
      temp.position.set(r.x, r.y + 0.15, r.z)
      temp.scale.setScalar(1 + 8 * (1 - (1 - r.t / 0.32) ** 2))
      temp.updateMatrix()
      waves.setMatrixAt(i, temp.matrix)
    })
    waves.count = rings.length
    if (waves.count) waves.instanceMatrix.needsUpdate = true
  }
  const up = new THREE.Vector3(0, 1, 0),
    dir = new THREE.Vector3()

  let ctx,
    noise,
    master,
    enabled = false
  function enable(on) {
    enabled = on
    if (on && !ctx && window.AudioContext) {
      ctx = new AudioContext()
      master = ctx.createGain()
      const limiter = ctx.createDynamicsCompressor()
      master.connect(limiter).connect(ctx.destination)
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1
    }
    if (!ctx) return
    if (on) ctx.resume().catch(() => {})
    master.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.01)
  }
  function sound(freq, end, duration, volume, rough = false, delay = 0) {
    if (!enabled || !ctx) return
    const t = ctx.currentTime + delay,
      env = ctx.createGain()
    let src, pitch
    if (rough) {
      src = ctx.createBufferSource()
      src.buffer = noise
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      src.connect(filter).connect(env)
      pitch = filter.frequency
    } else {
      src = ctx.createOscillator()
      src.connect(env)
      pitch = src.frequency
    }
    pitch.setValueAtTime(freq, t)
    pitch.exponentialRampToValueAtTime(end, t + duration * 0.75)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + 0.004)
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    env.connect(master)
    src.start(t)
    src.stop(t + duration)
  }
  return {
    update,
    enable,
    dust(x, y, z, snow = false) {
      if (live.length < 300)
        burst(x, y, z, 1, 1.3, 0.37, 0.53, 0.2, snow ? 0xf9fcff : 0xdfae78, snow ? 0xbfe5ff : 0xffdfa4, 'smoke')
    },
    boom(x, y, z) {
      if (rings.length < 18) rings.push({ x, y, z, t: 0 })
      burst(x, y, z, 15, 4, 1.72, 1.15, 0.8, 0x483e40, 0x938074, 'smoke')
      burst(x, y, z, 13, 6.2, 1.52, 0.47, 8, 0xfff288, 0xff4004, 'fire')
      burst(x, y, z, 30, 15, 0.126, 0.73, 30, 0xfffdd1, 0xff6700)
      sound(120, 26, 0.76, 0.78)
      sound(4200, 100, 0.9, 1.1, true)
      sound(670, 140, 0.67, 0.68, true, 0.14)
    },
    hit(x, y, z) {
      burst(x, y, z, 10, 10, 0.08, 0.32, 20, 0xfffbb6, 0xff7500)
      burst(x, y, z, 3, 2, 0.61, 0.18, 4, 0xffffda, 0xff6111, 'fire')
      sound(2400, 330, 0.18, 0.27, true)
      sound(360, 62, 0.13, 0.14)
    },
    shot(x, y, z, isPlayer) {
      burst(x, y, z, 3, 2, 0.73, 0.106, 0, 0xffffde, 0xff9813, 'fire')
      burst(x, y, z, 4, 1.8, 0.51, 0.33, 0.2, 0xaaa19b, 0xf2d5a5, 'smoke')
      const v = isPlayer ? 0.7 : 0.13
      sound(187, 40, 0.31, v)
      sound(5200, 184, 0.32, v, true)
    },
    pickup() {
      ;[660, 880, 1320].forEach((hz, i) => sound(hz, hz, 0.19, 0.3, false, i * 0.064))
    },
  }
}
