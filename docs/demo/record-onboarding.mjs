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
import { caption, click, fill, hud, launch, labelPattern, titleCard, tour, wait } from './hud.mjs'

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

// The HUD, title card, cursor and input helpers are shared with the booking
// recorder in ./hud.mjs.

async function run() {
  // Do not show a frame from an earlier failed run in this run's error.
  rmSync(failureShot, { force: true })
  await removeTestAccount()
  mkdirSync(rawDir, { recursive: true })

  const browser = await launch(channel)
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
    await titleCard(page, 'Pitlane CRM — onboarding', 'Create an account, add your first lead, land on the dashboard.', 3800)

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
