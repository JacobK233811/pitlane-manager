#!/usr/bin/env node
// Records docs/demo/onboarding.mp4: a new customer creates a Pitlane CRM
// account, adds the first lead, and lands back on the dashboard.
//
// The script drives Microsoft Edge (or Chrome) through Playwright, so the
// recording is a real run of the app, not a slideshow. See README.md here.
//
//   bun run dev -- --port 5180
//   bun run demo:onboarding
//
// Environment:
//   DEMO_BASE_URL         app origin             (http://127.0.0.1:5180)
//   DEMO_EMAIL            signup email           (maya.chen@alderauto.example)
//   DEMO_PASSWORD         signup password        (demo-onboarding-1)
//   DEMO_BROWSER          browser channel        (msedge; chrome also works)
//   PITLANE_ADMIN_EMAIL   optional, deletes the test account before recording
//   PITLANE_ADMIN_PASSWORD
import { spawnSync } from 'node:child_process'
import { mkdirSync, existsSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const base = (process.env.DEMO_BASE_URL ?? 'http://127.0.0.1:5180').replace(/\/$/, '')
const email = process.env.DEMO_EMAIL ?? 'maya.chen@alderauto.example'
const password = process.env.DEMO_PASSWORD ?? 'demo-onboarding-1'
const channel = process.env.DEMO_BROWSER ?? 'msedge'
const adminEmail = process.env.PITLANE_ADMIN_EMAIL ?? ''
const adminPassword = process.env.PITLANE_ADMIN_PASSWORD ?? ''
const outFile = path.join(here, 'onboarding.mp4')
const rawDir = path.join(tmpdir(), `pitlane-demo-${Date.now()}`)
const failureShot = path.join(tmpdir(), 'pitlane-demo-failure.png')

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const log = (line) => console.log(line)

// One admin call before recording keeps the run repeatable: the signup email
// must be free, or the form shows "that email already has an account".
async function removeTestAccount() {
  if (!adminEmail || !adminPassword) return
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  })
  if (!login.ok) throw new Error(`Admin login failed with ${login.status}. Check PITLANE_ADMIN_EMAIL and PITLANE_ADMIN_PASSWORD.`)
  const rawCookies = login.headers.getSetCookie?.() ?? [login.headers.get('set-cookie') ?? '']
  const cookie = rawCookies.map((value) => value.split(';')[0]).filter(Boolean).join('; ')
  const list = await fetch(`${base}/api/admin/users`, { headers: { cookie } })
  if (!list.ok) throw new Error(`Admin user list failed with ${list.status}.`)
  const { items } = await list.json()
  const match = items.find((user) => user.email.toLowerCase() === email.toLowerCase())
  if (!match) return
  // Mutations must look same-origin to the API, so send the Origin header.
  const removed = await fetch(`${base}/api/admin/users/${match.id}`, { method: 'DELETE', headers: { cookie, origin: base } })
  if (!removed.ok) throw new Error(`Could not delete the old test account: ${removed.status}.`)
  log(`Removed the old test account ${email}.`)
}

// The HUD lives outside #root, so it survives the app's re-renders. A full
// page load (the signup form does one) runs this script again.
const hud = () => {
  const mount = () => {
    if (document.getElementById('__demo_caption')) return
    const style = document.createElement('style')
    style.textContent = `
      #__demo_caption {
        position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%);
        z-index: 2147483646; pointer-events: none;
        display: flex; align-items: center; gap: 8px;
        max-width: min(680px, calc(100vw - 48px));
        padding: 10px 18px; border-radius: 999px;
        background: rgb(18 18 22 / 0.9); color: #fff;
        font: 500 13.5px/1.35 Inter, system-ui, -apple-system, sans-serif;
        letter-spacing: 0.005em; box-shadow: 0 8px 28px rgb(0 0 0 / 0.22);
        corner-shape: round; opacity: 0; transition: opacity .28s ease;
      }
      #__demo_caption.on { opacity: 1; }
      #__demo_caption::before {
        content: ""; width: 6px; height: 6px; border-radius: 50%;
        background: #8f8bff; flex: none;
      }
      #__demo_cursor {
        position: fixed; left: 0; top: 0; width: 18px; height: 18px;
        margin: -9px 0 0 -9px; border-radius: 50%;
        background: rgb(20 20 24 / 0.82); border: 2px solid #fff;
        box-shadow: 0 2px 10px rgb(0 0 0 / 0.35); corner-shape: round;
        z-index: 2147483647; pointer-events: none;
        transition: transform .06s linear, width .12s ease, height .12s ease, margin .12s ease;
      }
      #__demo_cursor.down { width: 14px; height: 14px; margin: -7px 0 0 -7px; }
      #__demo_title {
        position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
        background: #0a0a0c; color: #fff; transition: opacity .55s ease;
        font-family: Inter, system-ui, -apple-system, sans-serif;
      }
      #__demo_title h1 { margin: 0; font-size: 44px; font-weight: 600; letter-spacing: -0.03em; corner-shape: round; }
      #__demo_title p { margin: 0; font-size: 15px; color: rgb(255 255 255 / 0.62); }
      #__demo_title .mark {
        width: 34px; height: 34px; border-radius: 10px; background: #fff;
        display: grid; place-items: center; margin-bottom: 4px;
      }
      #__demo_title .mark svg { width: 20px; height: 20px; }
    `
    document.head.appendChild(style)

    const caption = document.createElement('div')
    caption.id = '__demo_caption'
    document.body.appendChild(caption)

    const cursor = document.createElement('div')
    cursor.id = '__demo_cursor'
    cursor.style.transform = 'translate(640px, 400px)'
    document.body.appendChild(cursor)

    document.addEventListener('mousemove', (event) => {
      cursor.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`
    })
    document.addEventListener('mousedown', () => cursor.classList.add('down'))
    document.addEventListener('mouseup', () => cursor.classList.remove('down'))
  }
  if (document.body) mount()
  else document.addEventListener('DOMContentLoaded', mount)
}

async function caption(page, text) {
  await page.evaluate((value) => {
    const el = document.getElementById('__demo_caption')
    if (!el) return
    el.textContent = value
    el.classList.add('on')
  }, text)
}

async function titleCard(page) {
  await page.evaluate(() => {
    if (document.getElementById('__demo_title')) return
    const card = document.createElement('div')
    card.id = '__demo_title'
    card.innerHTML = `
      <div class="mark">
        <svg viewBox="0 0 24 24" fill="#111" aria-hidden="true">
          <circle cx="9" cy="9" r="3.2" />
          <path d="M3.5 19c.8-3.6 3.2-5.5 5.5-5.5s4.7 1.9 5.5 5.5z" />
          <circle cx="17" cy="8" r="2.2" />
          <path d="M14 14.5c.5-2 1.8-3 3-3s2.5 1 3 3z" />
        </svg>
      </div>
      <h1>Pitlane CRM &mdash; onboarding</h1>
      <p>Create an account, add your first lead, land on the dashboard.</p>
    `
    document.body.appendChild(card)
  })
  await wait(3800)
  await page.evaluate(() => {
    const card = document.getElementById('__demo_title')
    if (!card) return
    card.style.opacity = '0'
    setTimeout(() => card.remove(), 700)
  })
  await wait(750)
}

async function moveTo(page, locator) {
  const box = await locator.boundingBox()
  if (!box) return
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const current = await page.evaluate(() => {
    const dot = document.getElementById('__demo_cursor')
    if (!dot) return { x: 640, y: 400 }
    const found = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(dot.style.transform)
    return found ? { x: Number(found[1]), y: Number(found[2]) } : { x: 640, y: 400 }
  })
  const steps = 14
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(current.x + ((x - current.x) * i) / steps, current.y + ((y - current.y) * i) / steps)
    await wait(18)
  }
  await wait(140)
}

async function click(page, locator) {
  await moveTo(page, locator)
  await locator.click()
}

// A slow pass over some labels, so the viewer can read the screen.
async function tour(page, labels) {
  for (const label of labels) {
    const el = page.getByText(label, { exact: true }).first()
    if (await el.count()) {
      await moveTo(page, el)
      await wait(520)
    }
  }
}

async function type(page, locator, text) {
  await click(page, locator)
  await locator.pressSequentially(text, { delay: 72 })
  await wait(180)
}

// A Field label can include its hint in the accessible name, so match the
// start of the name.
const labelPattern = (label) => new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)

async function fill(page, label, text) {
  await type(page, page.getByLabel(labelPattern(label)), text)
}

async function launch() {
  const channels = channel === 'chrome' ? ['chrome'] : ['msedge', 'chrome']
  for (const name of channels) {
    try {
      const browser = await chromium.launch({ channel: name, headless: true })
      log(`Browser: ${name}`)
      return browser
    } catch {
      log(`Browser ${name} is not available.`)
    }
  }
  try {
    const browser = await chromium.launch({ headless: true })
    log('Browser: bundled Chromium')
    return browser
  } catch {
    throw new Error('No browser found. Install Chrome or Microsoft Edge, or run: bun x playwright install chromium')
  }
}

async function run() {
  // Do not show a frame from an earlier failed run in this run's error.
  rmSync(failureShot, { force: true })
  await removeTestAccount()
  mkdirSync(rawDir, { recursive: true })

  const browser = await launch()
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    recordVideo: { dir: rawDir, size: { width: 1280, height: 720 } },
  })
  await context.addInitScript(hud)
  const page = await context.newPage()
  const video = page.video()
  page.setDefaultTimeout(20000)
  let ok = false

  try {
    log('1/5 Title card')
    await page.goto('about:blank')
    await titleCard(page)

    await page.goto(base, { waitUntil: 'networkidle' })
    await page.getByText('Sign in to your desk').waitFor()
    log('2/5 Create the account')
    await caption(page, 'Create your Pitlane CRM account')
    await wait(2100)
    await click(page, page.getByRole('tab', { name: 'Create account' }))
    await wait(900)
    await fill(page, 'Your name', 'Maya Chen')
    await fill(page, 'Dealership', 'Alder Auto')
    await fill(page, 'Email', email)
    await fill(page, 'Password', password)
    await wait(900)
    await caption(page, 'One form and the workspace is ready')
    await wait(500)
    await click(page, page.locator('form').getByRole('button', { name: 'Create account' }))
    await wait(1600)
    const alert = page.getByRole('alert')
    if (await alert.isVisible().catch(() => false)) throw new Error(`Signup failed: ${(await alert.textContent())?.trim()}`)
    await page.getByText('New leads today').waitFor({ timeout: 25000 })
    await wait(1200)
    log('3/5 Show the empty dashboard')
    await caption(page, 'Your dashboard starts clean')
    await tour(page, ['New leads today', 'Appointments today', 'Sold this month', 'Speed to lead'])
    await wait(2900)
    await click(page, page.getByRole('link', { name: 'Leads' }).first())
    await page.getByRole('button', { name: 'New lead' }).first().waitFor()
    await wait(2200)

    log('4/5 Add the first lead')
    await caption(page, 'Add your first customer')
    await wait(900)
    await click(page, page.getByRole('button', { name: 'New lead' }).first())
    await page.getByLabel(labelPattern('First name')).waitFor()
    await caption(page, 'The first customer record')
    await wait(1100)
    await fill(page, 'First name', 'Jordan')
    await fill(page, 'Last name', 'Bell')
    await fill(page, 'Phone', '555-0142')
    await fill(page, 'Email', 'jordan.bell@example.com')
    await page.getByLabel(labelPattern('Source')).selectOption({ label: 'Facebook' })
    await wait(400)
    await fill(page, 'Vehicle of interest', '2022 Honda Civic EX')
    await fill(page, 'Trade-in', '2015 Mazda3, 96k miles')
    await wait(1000)
    await caption(page, 'Save the record')
    await wait(500)
    await click(page, page.getByRole('button', { name: 'Add lead' }))
    await page.waitForURL(/\/contacts\/[^/]+$/, { timeout: 20000 })
    await page.getByText('Jordan Bell').first().waitFor()
    await caption(page, 'Your first customer record')
    await wait(3800)
    log('5/5 Back to the dashboard')
    await caption(page, 'Back to the dashboard')
    await wait(600)
    await click(page, page.getByRole('link', { name: 'Dashboard' }).first())
    await page.getByText('New leads today').waitFor()
    await caption(page, 'Back on the dashboard with the first lead saved')
    await page
      .waitForFunction(() => /New leads today\s+1\b/.test(document.body.innerText), null, { timeout: 8000 })
      .catch(() => {})
    await wait(2600)
    await page.mouse.move(1120, 640, { steps: 12 })
    await wait(400)
    await page.evaluate(() => {
      const el = document.getElementById('__demo_caption')
      if (el) el.textContent = 'Pitlane CRM — one desk for the whole store'
    })
    await wait(3000)
    // Fade the caption so the video ends on the clean dashboard.
    await page.evaluate(() => document.getElementById('__demo_caption')?.classList.remove('on'))
    await wait(1200)
    ok = true
  } catch (error) {
    await page.screenshot({ path: failureShot }).catch(() => {})
    throw error
  } finally {
    await page.close()
    await context.close()
    await browser.close()
    if (ok && video) {
      const raw = await video.path()
      if (raw && existsSync(raw)) {
        log(`Raw recording: ${raw}`)
        convert(raw)
      }
    }
    rmSync(rawDir, { recursive: true, force: true })
  }
}

function convert(raw) {
  const ffmpeg = ffmpegInstaller.path
  const result = spawnSync(
    ffmpeg,
    ['-y', '-i', raw, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outFile],
    { stdio: 'inherit' },
  )
  if (result.status !== 0) throw new Error('ffmpeg could not convert the recording to MP4.')

  const probe = spawnSync(ffmpeg, ['-i', outFile], { encoding: 'utf8' })
  const found = /Duration: (\d+):(\d+):([\d.]+)/.exec(probe.stderr ?? '')
  const seconds = found ? Number(found[1]) * 3600 + Number(found[2]) * 60 + Number(found[3]) : 0
  const mb = statSync(outFile).size / 1024 / 1024
  log(`Wrote ${path.relative(root, outFile)} — ${seconds.toFixed(1)}s, ${mb.toFixed(2)} MB`)
  if (mb > 10) log('Warning: the file is over 10 MB. Lower the CRF or shorten the pauses.')
  if (seconds < 60 || seconds > 90) log('Warning: the video is outside the 60 to 90 second target.')
}

run().catch((error) => {
  console.error(`Recording failed: ${error.message}`)
  if (existsSync(failureShot)) console.error(`Last frame: ${failureShot}`)
  process.exit(1)
})
