import * as T from 'three'
import { tank } from './tank'
import { scenery } from './arenas/view'
import { mapData } from './arenas/index'
import { ordnance } from './weapons/view'
import { effects } from './audio/effects.js'
import { type Tank, type Frame, type MapData, type Effect, clamp, angle } from './types'
const { cos, sin, hypot, min, max } = Math

function contactTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!,
    g = c.createRadialGradient(32, 32, 1, 32, 32, 32)
  g.addColorStop(0, '#000d')
  g.addColorStop(0.63, '#0008')
  g.addColorStop(1, '#0000')
  c.fillStyle = g
  c.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(canvas)
}
function model(scene: T.Scene, id: number, shadow: T.Texture) {
  const car = tank(id < 4)
  const label = document.createElement('canvas')
  label.width = 512
  label.height = 72
  const tex = new T.CanvasTexture(label)
  tex.colorSpace = T.SRGBColorSpace
  const tag = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }))
  const aura = new T.Mesh(
    new T.CylinderGeometry(2.85, 2.85, 9, 24, 1, true),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.38,
      color: 0xffda00,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  const rim = new T.Mesh(new T.TorusGeometry(2.84, 0.09, 6, 36), new T.MeshBasicMaterial({ color: 0xffff51 }))
  rim.rotation.x = Math.PI / 2
  aura.add(rim)
  const pivot = new T.Group()
  pivot.add(car.body)
  car.body.position.y = -1
  const pool = new T.Mesh(
    new T.PlaneGeometry(5.2, 6.1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: shadow }),
  )
  scene.add(pivot, tag, aura, pool)
  let prev = '',
    dust = 0
  const local = new T.Quaternion(),
    world = new T.Quaternion(),
    euler = new T.Euler()
  return function update(t: Tank, dt: number, fx: ReturnType<typeof effects>, map: MapData, eye: T.Vector3) {
    pivot.visible = pool.visible = !t.dead
    aura.visible = t.super && !t.dead
    tag.visible = !t.cloak && !t.dead
    if (t.dead) return
    const h = map.height(t.x, t.z)
    pool.position.set(t.x, h + 0.073, t.z)
    pool.material.opacity = clamp(1 - (t.y - h) * 0.05, 0.17, 0.92)
    pool.rotation.set(
      Math.atan((map.height(t.x, t.z - 0.45) - map.height(t.x, t.z + 0.45)) / 0.9),
      t.yaw,
      Math.atan((map.height(t.x + 0.45, t.z) - map.height(t.x - 0.45, t.z)) / 0.9),
      'XZY',
    )
    pivot.position.set(t.x, t.y + 1, t.z)
    pivot.rotation.set(t.pitch, t.yaw, t.roll, 'YXZ')
    // Keep the gun aligned with the world aim on slopes but carry it along through flips.
    local.setFromEuler(euler.set(t.grounded ? t.pitch : 0, t.yaw, t.grounded ? t.roll : 0, 'YXZ'))
    world.setFromEuler(euler.set(t.elevation, t.gun, 0, 'YXZ'))
    car.turret.quaternion.copy(local.invert().multiply(world))
    car.roll((-t.vx * sin(t.yaw) - t.vz * cos(t.yaw)) * dt, t.steer, t.wheels)
    if (car.mat.transparent !== t.cloak > 0) {
      car.mat.transparent = t.cloak > 0
      car.mat.opacity = t.cloak > 0 ? 0.24 : 1
      car.mat.needsUpdate = true
    }
    if (t.name !== prev) {
      prev = t.name
      const c = label.getContext('2d')!
      c.clearRect(0, 0, 512, 72)
      c.textAlign = 'center'
      c.font = 'bold 47px Arial'
      c.lineJoin = 'round'
      c.strokeStyle = '#090d18'
      c.lineWidth = 10
      c.strokeText(prev, 256, 51, 496)
      c.fillStyle = t.team === 1 ? '#57aaff' : '#ff5341'
      c.fillText(prev, 256, 51, 496)
      tex.needsUpdate = true
    }
    tag.position.set(t.x, t.y + 3.45, t.z)
    const scale = clamp(eye.distanceTo(tag.position) * 0.017, 0.44, 1.85)
    tag.scale.set(scale * 7.1, scale, 1)
    if (t.super) {
      aura.position.set(t.x, t.y + 4.3, t.z)
      aura.material.opacity = 0.35 + 0.095 * sin(performance.now() * 0.012)
      rim.position.y = ((performance.now() * 0.009) % 9) - 4.5
    }
    dust += dt
    if (t.grounded && hypot(t.vx, t.vz) > 9 && dust > 0.063) {
      dust = 0
      for (const s of [-1, 1])
        fx.dust(
          t.x + sin(t.yaw) * 1.8 + s * cos(t.yaw) * 1.25,
          t.y + 0.34,
          t.z + cos(t.yaw) * 1.8 - s * sin(t.yaw) * 1.25,
          map.index === 6,
        )
    }
  }
}

export class View {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(60, 1, 0.14, 720)
  renderer: T.WebGLRenderer
  shadow = contactTexture()
  models = Array.from({ length: 8 }, (_, id) => model(this.scene, id, this.shadow))
  fx = effects(this.scene)
  weapons = ordnance(this.scene)
  field?: ReturnType<typeof scenery>
  map?: MapData
  zoom = 0
  distance = 0
  shake = 0
  alt = 0
  slow = 0
  fast = 0
  quality = 0.87
  simTime = 0
  target = new T.Vector3()
  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = false
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.resize()
    addEventListener('resize', () => this.resize())
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(
      this.quality * min(1.2, devicePixelRatio, Math.sqrt(960000 / (innerWidth * innerHeight))),
    )
    this.renderer.setSize(innerWidth, innerHeight, false)
  }
  reset() {
    this.distance = 0
    this.shake = 0
    this.weapons.dispose()
    this.weapons = ordnance(this.scene)
  }
  effect(e: Effect, me: number) {
    this.weapons.effect(e)
    const { x, y, z, kind, owner } = e
    const nearby = this.camera.position.distanceTo(this.target.set(x, y, z)) < 68
    if (kind === 'nuke') this.shake = 0.9
    if (kind === 'boom' || kind === 'nuke') this.fx.boom(x, y, z)
    if (kind === 'pickup' && owner === me) this.fx.pickup()
    if (!nearby) return
    if (kind === 'hit') this.fx.hit(x, y, z)
    if (['shot', 'beam', 'sonic', 'jet'].includes(kind)) this.fx.shot(x, y, z, owner === me)
  }
  render(f: Frame, id: number, dt: number, zoom: boolean, far: boolean) {
    if (this.map?.index !== f.map) {
      this.field?.dispose()
      this.map = mapData(f.map)
      this.field = scenery(this.scene, this.map)
      this.distance = 0
    }
    const me = f.tanks[id],
      cam = this.camera,
      map = this.map
    const speed = hypot(me.vx, me.vz),
      lift = max(0, me.y - map.height(me.x, me.z))
    this.simTime += dt
    this.zoom += ((zoom ? 1 : 0) - this.zoom) * (1 - Math.exp(-13 * dt))
    const length = (far ? 14.8 : 9.6) + min(speed * 0.091, 4) + min(lift * 0.28, 4) - this.zoom * 3
    if (!this.distance) {
      this.distance = length
      this.alt = me.y
    }
    this.distance += (length - this.distance) * (1 - Math.exp(-5 * dt))
    this.alt += (me.y - this.alt) * (1 - Math.exp(-13 * dt))
    const a = me.gun,
      look = me.weapon === 4 ? 0 : clamp(me.elevation, -0.57, 0.79)
    const depth = this.distance * cos(look)
    let cx = me.x + sin(a) * depth,
      cz = me.z + cos(a) * depth
    let cy = max(this.alt + 1.6 + (far ? 0.51 : 0.36) * depth - this.distance * sin(look), me.y + 2.35)
    // Boom clearance over ramps and crests. The camera never rolls with the car.
    for (let i = 1; i <= 10; i++) {
      const u = i * 0.1,
        h = map.height(me.x + (cx - me.x) * u, me.z + (cz - me.z) * u)
      cy = max(cy, me.y + 1.7 + (h + 0.63 - me.y - 1.7) / u)
    }
    this.shake = max(0, this.shake - dt)
    cam.position.set(cx, cy + this.shake * (Math.random() - 0.5), cz)
    cam.fov = 61 + min(5, speed * 0.12) - this.zoom * 24
    cam.updateProjectionMatrix()
    cam.lookAt(me.x - sin(a) * 17, me.y + 1.65 + Math.tan(look) * 17, me.z - cos(a) * 17)
    cam.updateMatrixWorld()
    const range = me.weapon === 4 ? clamp(50 + me.elevation * 57, 12, 95) : 42
    const arc = [0, 1, 10].includes(me.weapon) ? 8 * (range / (me.weapon === 10 ? 52 : 90)) ** 2 : 0
    const cross = this.target
      .set(me.x - sin(a) * range, me.y + 1.72 + Math.tan(look) * range - arc, me.z - cos(a) * range)
      .project(cam)
    const reticle = document.getElementById('reticle')!
    reticle.style.left = clamp(50 + 50 * cross.x, 5, 95) + '%'
    reticle.style.top = clamp(50 - 50 * cross.y, 10, 75) + '%'
    for (const t of f.tanks) this.models[t.id](t, dt, this.fx, map, cam.position)
    this.field!.update(f.towers, f.pickups, this.simTime)
    this.fx.update(dt)
    this.weapons.update(f.shots, dt)
    this.renderer.render(this.scene, cam)
    // Respond to sustained missed refreshes, not a single shader compile.
    this.slow = dt > 0.023 ? this.slow + dt : max(0, this.slow - dt * 0.1)
    this.fast = dt < 0.018 ? this.fast + dt : 0
    if (this.slow > 0.23 && this.quality > 0.62) {
      this.quality = max(0.62, this.quality - 0.1)
      this.slow = 0
      this.resize()
    }
    if (this.fast > 8 && this.quality < 1) {
      this.quality = min(1, this.quality + 0.1)
      this.fast = 0
      this.resize()
    }
  }
}
