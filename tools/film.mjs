import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const [board = 'http://127.0.0.1:7777', out = 'docs/public/drainboard.mp4'] = process.argv.slice(2)
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const SIZE = { width: 1360, height: 850 }
const folder = mkdtempSync(join(tmpdir(), 'drainboard-film-'))

const browser = spawn(chrome, [
  '--headless=new',
  '--remote-debugging-port=0',
  `--user-data-dir=${join(folder, 'profile')}`,
  '--no-first-run',
  '--hide-scrollbars',
  'about:blank',
])
const endpoint = await new Promise((resolve) => {
  browser.stderr.on('data', (chunk) => {
    const found = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(String(chunk))
    if (found) resolve(`http://127.0.0.1:${found[1]}`)
  })
})
const [page] = (await (await fetch(`${endpoint}/json/list`)).json()).filter(({ type }) => type === 'page')
const socket = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }))

let serial = 0
const waiting = new Map()
const frames = []
const send = (method, params = {}) =>
  new Promise((resolve) => {
    waiting.set(++serial, resolve)
    socket.send(JSON.stringify({ id: serial, method, params }))
  })
socket.addEventListener('message', ({ data }) => {
  const { id, method, params, result } = JSON.parse(data)
  if (id) waiting.get(id)?.(result)
  if (method !== 'Page.screencastFrame') return
  void send('Page.screencastFrameAck', { sessionId: params.sessionId })
  frames.push({ at: params.metadata.timestamp, data: params.data })
})
const run = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value

const pointer = { x: 1120, y: 780 }
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
async function glide(x, y, ms) {
  const from = { ...pointer }
  const start = performance.now()
  for (let t = 0; t < 1; ) {
    t = Math.min((performance.now() - start) / ms, 1)
    pointer.x = from.x + (x - from.x) * ease(t)
    pointer.y = from.y + (y - from.y) * ease(t)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...pointer })
    await sleep(8)
  }
}
async function click() {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, ...pointer, button: 'left', clickCount: 1 })
  }
}
const scroll = (top, ms) =>
  run(`new Promise((done) => {
    const from = scrollY, start = performance.now()
    const step = (now) => {
      const t = Math.min((now - start) / ${ms}, 1)
      scrollTo(0, from + (${top} - from) * (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2))
      t < 1 ? requestAnimationFrame(step) : done()
    }
    requestAnimationFrame(step)
  })`)

await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 1.5, mobile: false })
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] })
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `addEventListener('DOMContentLoaded', () => {
    const arrow = document.createElement('div')
    arrow.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l14 9-6.5 1.3L7.5 19z" fill="#fff" stroke="#000" stroke-width="1.3"/></svg>'
    arrow.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;pointer-events:none;transform:translate(${pointer.x}px,${pointer.y}px)'
    document.body.append(arrow)
    addEventListener('mousemove', (event) => { arrow.style.transform = 'translate(' + event.clientX + 'px,' + event.clientY + 'px)' }, true)
  })`,
})
await send('Page.navigate', { url: `${board}/queues` })
await sleep(2500)
await run(`document.querySelector('aside a[href="/"]:not([class*="text-base"])').click()`)
await sleep(350)
await send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 })
await sleep(2300)
await glide(430, 430, 900)
await glide(800, 420, 1500)
await glide(1020, 700, 600)
await scroll(620, 1100)
await glide(640, 300, 700)
await glide(700, 420, 900)
await glide(1140, 330, 900)
await glide(1235, 180, 900)
await sleep(300)
await Promise.all([scroll(0, 1100), glide(1205, 38, 1100)])
await click()
await sleep(1900)
await send('Page.stopScreencast')
socket.close()
browser.kill()

const list = frames.map((frame, index) => {
  const file = join(folder, `${String(index).padStart(5, '0')}.jpg`)
  writeFileSync(file, Buffer.from(frame.data, 'base64'))
  return `file '${file}'\nduration ${((frames[index + 1]?.at ?? frame.at + 0.03) - frame.at).toFixed(4)}`
})
writeFileSync(join(folder, 'list.txt'), list.join('\n'))
const seconds = frames.at(-1).at - frames[0].at
console.log(`${frames.length} frames in ${seconds.toFixed(1)} s, ${(frames.length / seconds).toFixed(0)} a second`)
const { status } = spawnSync(
  'ffmpeg',
  ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', join(folder, 'list.txt'), '-vf', 'fps=30,scale=1632:-2:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '27', '-tune', 'animation', '-movflags', '+faststart', out],
  { stdio: 'inherit' },
)
console.log(folder)
process.exit(status)
