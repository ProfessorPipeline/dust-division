// A short two-voice tracker pattern. The browser unlocks Web Audio on user input.
let ctx: AudioContext | undefined, bus: GainNode, clock: number | undefined
export function music(play: boolean) {
  if (!play) {
    if (ctx) {
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.02)
      clearInterval(clock)
      clock = undefined
    }
    return
  }
  if (clock !== undefined || !window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    bus = ctx.createGain()
    bus.gain.value = 0
    bus.connect(ctx.destination)
  }
  const ac = ctx
  ac.resume().catch(() => {})
  bus.gain.setTargetAtTime(0.055, ac.currentTime, 0.08)
  let next = ac.currentTime,
    beat = 0
  function note(n: number, length: number, kind: OscillatorType, volume: number, kick = false) {
    const o = ac.createOscillator(),
      gain = ac.createGain()
    o.connect(gain)
    gain.connect(bus)
    o.type = kind
    o.frequency.value = 440 * 2 ** ((n - 69) / 12)
    if (kick) o.frequency.exponentialRampToValueAtTime(32, next + 0.1)
    gain.gain.setValueAtTime(0.001, next)
    gain.gain.linearRampToValueAtTime(volume, next + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.001, next + length)
    o.start(next)
    o.stop(next + length + 0.01)
  }
  function fill() {
    next = Math.max(next, ac.currentTime)
    while (next < ac.currentTime + 0.14) {
      const base = [38, 34, 41, 36][Math.floor(beat / 16) % 4]
      if (beat % 4 === 0) note(53, 0.2, 'sine', 2, true)
      if (beat % 2 === 0) note(base + (beat % 8 === 6 ? 12 : 0), 0.21, 'sawtooth', 0.7)
      if (beat % 4 !== 0) note(base + [24, 31, 36, 39, 24, 31, 43, 36][beat % 8], 0.18, 'square', 0.28)
      if (beat % 4 === 2) note(104, 0.042, 'triangle', 0.28)
      beat++
      next += 0.122
    }
  }
  fill()
  clock = window.setInterval(fill, 80)
}
