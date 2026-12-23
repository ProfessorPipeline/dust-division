import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const url = process.env.GAME_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=gl',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
})
const errors = []
async function open(width = 1280, height = 720) {
  const p = await browser.newPage({ viewport: { width, height } })
  p.setDefaultTimeout(11000)
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await p.goto(url)
  await p.evaluate(() => document.fonts.ready)
  return p
}
async function bench() {
  const p = await open()
  console.log(
    'Chrome',
    browser.version(),
    await p.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  for (let i = 0; i < 8; i++) {
    await p.locator('.arena').nth(i).click()
    await p.click('#play')
    await p.waitForTimeout(2100)
    const result = await p.evaluate(async () => {
      let n = 0,
        t = performance.now(),
        last = t,
        max = 0
      while (performance.now() - t < 4000) {
        await new Promise(requestAnimationFrame)
        const now = performance.now()
        n++
        max = Math.max(max, now - last)
        last = now
      }
      return [
        document.querySelector('#timer').innerText,
        ((n / (performance.now() - t)) * 1000).toFixed(2),
        Math.round(max),
        document.querySelector('#world').width,
      ]
    })
    console.log(result[0], result[1] + ' FPS', result[2] + ' ms max frame', result[3] + ' px render width')
    await p.keyboard.press('p')
    await p.click('#back')
  }
  await p.close()
}
async function stunt() {
  const p = await open(1200, 750)
  await p.click('#full')
  await p.waitForFunction(() => document.fullscreenElement)
  await p.keyboard.press('f')
  await p.waitForFunction(() => !document.fullscreenElement)
  await p.click('#play')
  await p.waitForTimeout(600)
  await p.keyboard.down('a')
  for (let j = 0; j < 3; j++) {
    await p.keyboard.down('Space')
    await p.waitForTimeout(580)
    await p.keyboard.up('Space')
    if (j < 2) await p.waitForTimeout(j ? 1200 : 950)
  }
  await p.waitForSelector('#stats.super')
  assert.match(await p.innerText('#rank'), /Gunner|Ace|Commander/)
  await p.keyboard.up('a')
  await p.waitForSelector('#stats.super', { state: 'detached' })
  console.log('Fullscreen, stunt chain, promotion, supercharge and drain passed')
  await p.close()
}
async function clients() {
  const p = await open(1024, 640),
    q = await open(1024, 640)
  const seen = [[], []]
  async function setup(page, index) {
    page.setDefaultTimeout(7500)
    page.on('pageerror', (err) => errors.push(err))
    page.on('websocket', (s) =>
      s.on('framereceived', ({ payload }) => {
        let msg = JSON.parse(payload)
        if (msg.frame) seen[index].push(msg.frame)
      }),
    )
    await page.reload()
    await page.fill('#tag', index ? 'Viper' : 'Runner')
    await page.click('#multi')
    await page.click(index ? '[data-side="-1"]' : '[data-side="1"]')
    await page.click('#controlMode')
    await page.click('#play')
    await page.waitForSelector('#hud')
  }
  await setup(p, 0)
  await setup(q, 1)
  await p.bringToFront()
  const key = p.keyboard
  await key.press('Tab')
  await p.fill('#chat', 'take right')
  await key.press('Enter')
  await q.waitForFunction(() => document.querySelector('#feed').textContent.includes('Runner: take right'))
  console.log('chat ok')
  await key.down('ArrowUp')
  await key.down('ControlLeft')
  await p.waitForTimeout(380)
  await key.down('Space')
  await p.waitForTimeout(1400)
  await key.up('ControlLeft')
  await key.up('ArrowUp')
  await key.up('Space')
  for (const frames of seen) {
    assert(frames.some((f) => f.tanks[0].name === 'Runner' && f.tanks[4].name === 'Viper'))
    assert(frames.some((f) => f.shots.some((s) => s.owner === 0)))
    assert(frames.some((f) => Math.abs(f.tanks[0].pitch) > 1))
    assert(frames.some((f) => f.tanks[0].charge > 5))
  }
  console.log('casual jump, charge, fire ok')
  await key.press('m')
  await p.mouse.move(350, 150)
  await p.mouse.move(550, 250)
  await p.mouse.down()
  await p.waitForTimeout(900)
  await p.mouse.up()
  console.log('pointer locked', await p.evaluate(() => !!document.pointerLockElement))
  await key.down('a')
  await key.down('w')
  await p.waitForTimeout(800)
  await key.up('a')
  await key.up('w')
  for (const frames of seen) {
    assert(frames.slice(-15).some((f) => Math.abs(f.tanks[0].gun - f.tanks[0].yaw) > 0.3))
    assert(frames.some((f) => f.towers.some((t) => t.progress !== 0)))
  }
  console.log('pro steer and aim, tower ok')
  await key.press('p')
  await p.click('#joinRed')
  await p.waitForFunction(() => document.querySelector('#feed').textContent.includes('Runner joined Red'))
  await key.press('p')
  await p.click('#back')
  console.log('team switch ok')
  await p.close()
  await q.close()
}
try {
  if (!process.argv.includes('--quick')) await bench()
  await stunt()
  await clients()
  assert.deepEqual(errors, [])
  console.log('Browser checks passed')
} finally {
  await browser.close()
}
