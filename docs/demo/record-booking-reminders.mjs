#!/usr/bin/env node
// Records docs/demo/booking-and-reminders.mp4: the owner sets the booking
// hours, a buyer books a real open slot, and the lead, deal, task and reminder
// appear in the app.
//
// The script creates a temporary workspace through the admin API, records a
// real run, and deletes the workspace afterwards. See README.md here.
//
//   bun run dev -- --port 5180
//   PITLANE_ADMIN_EMAIL=you@example.com PITLANE_ADMIN_PASSWORD=... bun run demo:booking-reminders
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const base = (process.env.DEMO_BASE_URL ?? 'http://127.0.0.1:5180').replace(/\/$/, '')
const email = process.env.DEMO_EMAIL ?? 'booking-demo@example.com'
const password = process.env.DEMO_PASSWORD ?? 'demo-booking-1'
const channel = process.env.DEMO_BROWSER ?? 'msedge'
const adminEmail = process.env.PITLANE_ADMIN_EMAIL ?? ''
const adminPassword = process.env.PITLANE_ADMIN_PASSWORD ?? ''
const outFile = path.join(here, 'booking-and-reminders.mp4')
const rawDir = path.join(tmpdir(), `pitlane-booking-demo-${Date.now()}`)
const shotDir = path.join(tmpdir(), `pitlane-booking-shots-${Date.now()}`)
const failureShot = path.join(tmpdir(), 'pitlane-booking-failure.png')

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const log = (line) => console.log(line)

async function api(pathname, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      accept: 'application/json',
      origin: base,
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { raw: text }
  }
  const raw = response.headers.getSetCookie?.() ?? [response.headers.get('set-cookie')]
  const first = raw.find(Boolean)
  return { status: response.status, json, cookie: first ? first.split(';')[0] : '' }
}

async function adminCookie() {
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: { email: adminEmail, password: adminPassword },
  })
  if (login.status !== 200) throw new Error(`Admin login failed with ${login.status}. Check PITLANE_ADMIN_EMAIL and PITLANE_ADMIN_PASSWORD.`)
  return login.cookie
}

async function removeTestAccount(cookie) {
  const list = await api('/api/admin/users', { cookie })
  if (list.status !== 200) throw new Error(`Admin user list failed with ${list.status}.`)
  const match = list.json.items.find((user) => user.email.toLowerCase() === email.toLowerCase())
  if (!match) return
  const removed = await api(`/api/admin/users/${match.id}`, { method: 'DELETE', cookie })
  if (removed.status !== 200) throw new Error(`Could not delete the old test account: ${removed.status}.`)
  log(`Removed the old test account ${email}.`)
}

// The HUD lives outside #root, so it survives the app's re-renders.
const hud = () => {
  const mount = () => {
    if (document.getElementById('__demo_caption')) return
    const style = document.createElement('style')
    style.textContent = `
      #__demo_caption {
        position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%);
        z-index: 2147483646; pointer-events: none;
        display: flex; align-items: center; gap: 8px;
        max-width: min(720px, calc(100vw - 48px));
        padding: 10px 18px; border-radius: 999px;
        background: rgb(18 18 22 / 0.9); color: #fff;
        font: 500 13.5px/1.35 Inter, system-ui, -apple-system, sans-serif;
        letter-spacing: 0.005em; box-shadow: 0 8px 28px rgb(0 0 0 / 0.22);
        opacity: 0; transition: opacity .28s ease;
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
        box-shadow: 0 2px 10px rgb(0 0 0 / 0.35);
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
      #__demo_title h1 { margin: 0; font-size: 44px; font-weight: 600; letter-spacing: -0.03em; }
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
      <h1>Pitlane CRM &mdash; booking &amp; reminders</h1>
      <p>A public link fills the book. One reminder protects it.</p>
    `
    document.body.appendChild(card)
  })
  await wait(3600)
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

async function fill(page, label, text) {
  const pattern = new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
  const field = page.getByLabel(pattern)
  await click(page, field)
  await field.pressSequentially(text, { delay: 65 })
  await wait(160)
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(shotDir, `${name}.png`) }).catch(() => {})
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
  if (!adminEmail || !adminPassword) throw new Error('Set PITLANE_ADMIN_EMAIL and PITLANE_ADMIN_PASSWORD so the temp workspace can be created and removed.')
  rmSync(failureShot, { force: true })
  rmSync(shotDir, { recursive: true, force: true })
  mkdirSync(rawDir, { recursive: true })
  mkdirSync(shotDir, { recursive: true })

  const admin = await adminCookie()
  await removeTestAccount(admin)

  const created = await api('/api/admin/users', {
    method: 'POST',
    cookie: admin,
    body: { name: 'Avery Cole', dealership: 'Northgate Auto', email, password, role: 'owner' },
  })
  if (created.status !== 201) throw new Error(`Could not create the demo workspace: ${created.status} ${JSON.stringify(created.json)}`)
  log(`Created the temporary workspace ${email}.`)

  // The booking page exists before the sample data loads, with a two-day
  // reminder. The drive is inside that window, so the reminder is due now.
  const owner = await api('/api/auth/login', { method: 'POST', body: { email, password } })
  if (owner.status !== 200) throw new Error(`Demo owner sign-in failed with ${owner.status}.`)
  const booking = await api('/api/booking', {
    method: 'PUT',
    cookie: owner.cookie,
    body: {
      active: true,
      timezone: 'America/New_York',
      weekdays: [1, 2, 3, 4, 5, 6],
      startMin: 9 * 60,
      endMin: 18 * 60,
      slotMin: 45,
      leadMin: 120,
      daysAhead: 14,
      reminderHours: 48,
    },
  })
  if (booking.status !== 200) throw new Error(`Could not prepare the booking page: ${booking.status} ${JSON.stringify(booking.json)}`)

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
  page.setDefaultTimeout(25000)
  let ok = false

  try {
    log('1/8 Title card')
    await page.goto('about:blank')
    await titleCard(page)

    await page.goto(base, { waitUntil: 'networkidle' })
    await page.getByText('Sign in to your desk').waitFor()
    log('2/8 Sign in to the fresh workspace')
    await caption(page, 'A dealer signs in to a fresh workspace')
    await wait(1400)
    await fill(page, 'Email', email)
    await fill(page, 'Password', password)
    await click(page, page.locator('form').getByRole('button', { name: 'Sign in' }))
    await page.getByText('New leads today').waitFor({ timeout: 30000 })
    await wait(1400)

    log('3/8 Set the booking hours')
    await click(page, page.getByRole('link', { name: 'Appointments' }).first())
    await page.getByRole('button', { name: 'Booking link' }).waitFor()
    await wait(700)
    await caption(page, 'Open the booking link settings')
    await wait(1400)
    await click(page, page.getByRole('button', { name: 'Booking link' }))
    await page.getByRole('dialog').waitFor()
    await page.getByText('Send this link to buyers').waitFor()
    await shot(page, 'booking-settings')
    await caption(page, 'Set the days, hours and the reminder lead time')
    await wait(1700)
    await page.getByLabel(/^Open from/).selectOption({ label: '10:00 AM' })
    await wait(350)
    await page.getByLabel(/^Close at/).selectOption({ label: '5:00 PM' })
    await wait(600)
    await page.getByLabel(/^Reminder before the drive/).scrollIntoViewIfNeeded()
    await page.getByLabel(/^Reminder before the drive/).click()
    await wait(700)
    await page.getByLabel(/^Reminder before the drive/).selectOption({ label: '2 days before' })
    await wait(1000)

    await caption(page, 'Save the link. The hours are now real availability.')
    await wait(900)
    await click(page, page.getByRole('button', { name: 'Save settings' }))
    await page.getByText('Send this link to buyers').waitFor()
    await wait(1100)
    const linkText = (await page.locator('p.font-mono').first().textContent()) ?? ''
    const token = /\/book\/([a-z0-9]+)/i.exec(linkText)?.[1]
    if (!token) throw new Error(`Could not read the booking token from "${linkText.trim()}".`)
    await click(page, page.getByRole('button', { name: 'Close' }).last())
    await wait(500)

    log('4/8 Book on the public page')
    await page.goto(`${base}/book/${token}`, { waitUntil: 'networkidle' })
    await page.getByText('Book a test drive').waitFor()
    await page.getByText('Northgate Auto').first().waitFor()
    await shot(page, 'public-booking')
    await caption(page, 'The buyer sees only real open times')
    await wait(2200)
    const timeButton = page.getByRole('button', { name: /^\d{1,2}:\d{2} (AM|PM)$/ }).first()
    await click(page, timeButton)
    await wait(500)
    await fill(page, 'Name', 'Jordan Blake')
    await fill(page, 'Phone', '555-0134')
    await fill(page, 'Email', 'jordan.blake@example.com')
    const car = page.getByLabel(/^Car you want to drive/)
    if ((await car.locator('option').count()) > 1) await car.selectOption({ index: 1 })
    await wait(900)
    await caption(page, 'One name, one phone. The slot is held.')
    await wait(900)
    await click(page, page.getByRole('button', { name: /^Book / }))
    await page.getByText('You are booked').waitFor()
    await wait(900)
    await caption(page, 'No account and no payment. The slot is on the calendar.')
    await wait(2600)

    log('5/8 Show the appointment and its reminder')
    await page.goto(`${base}/appointments`, { waitUntil: 'networkidle' })
    await page.getByText('Jordan Blake').first().waitFor()
    await wait(800)
    await shot(page, 'appointment-reminder')
    await caption(page, 'The booking is an appointment with a reminder queued')
    await wait(2400)
    const bell = page.getByText(/^Reminder /).first()
    if (await bell.count()) {
      await moveTo(page, bell)
      await wait(900)
    }

    log('6/8 Release the reminder into the inbox')
    await click(page, page.getByRole('link', { name: 'Inbox' }).first())
    await page.getByText('Jordan Blake').first().waitFor()
    await page.getByText(/Reply here if you need a different time/).first().waitFor()
    await wait(700)
    await shot(page, 'inbox-reminder')
    await caption(page, 'When due, the reminder lands in the buyer thread')
    await wait(3400)
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByText('Jordan Blake').first().waitFor()
    await wait(900)

    log('7/8 Show the lead, the deal and the task')
    await click(page, page.getByRole('link', { name: 'Leads' }).first())
    await page.getByText('Jordan Blake').first().waitFor()
    await wait(900)
    await shot(page, 'new-lead')
    await caption(page, 'The buyer is a new lead')
    await wait(2000)
    await click(page, page.getByRole('link', { name: 'Pipeline' }).first())
    await page.getByText('Jordan Blake').first().waitFor()
    await wait(900)
    await shot(page, 'new-deal')
    await caption(page, 'A deal waits at Appointment set')
    await wait(2000)
    await click(page, page.getByRole('link', { name: 'Tasks' }).first())
    await page.getByText(/Confirm the online test drive with Jordan Blake/).first().waitFor()
    await wait(900)
    await shot(page, 'confirm-task')
    await caption(page, 'A task keeps the desk on the confirmation')
    await wait(2200)

    log('8/8 Close on the calendar')
    await click(page, page.getByRole('link', { name: 'Appointments' }).first())
    await page.getByText('Jordan Blake').first().waitFor()
    await wait(800)
    await page.evaluate(() => {
      const el = document.getElementById('__demo_caption')
      if (el) el.textContent = 'One link fills the book. One reminder protects it.'
    })
    await wait(3000)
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
  if (mb > 12) log('Warning: the file is over 12 MB. Lower the CRF or shorten the pauses.')
  if (seconds < 60 || seconds > 150) log('Warning: the video is outside the 60 to 150 second target.')
}

async function main() {
  try {
    await run()
  } finally {
    if (adminEmail && adminPassword) {
      try {
        await removeTestAccount(await adminCookie())
      } catch (error) {
        console.error(`Could not remove the test account: ${error.message}`)
      }
    }
  }
}

main().catch((error) => {
  console.error(`Recording failed: ${error.message}`)
  if (existsSync(failureShot)) console.error(`Last frame: ${failureShot}`)
  process.exit(1)
})
