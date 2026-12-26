#!/usr/bin/env node
// Records docs/demo/amplify-entry-demo.mp4 for the AWS Amplify Your Ideas
// hackathon entry. It drives the live site with Playwright, shows large burned-in
// captions, adds a real voiceover made with Windows text-to-speech, and muxes
// the result to 1080p MP4.
//
//   node docs/demo/record-amplify-entry.mjs
//
// The run uses the shared demo workspace on the live site, then restores the
// sample data and the 24-hour reminder lead time. It never changes app code.
// See docs/demo/amplify-entry-demo-script.md for the captions and lines.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import { chromium } from 'playwright-core'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const base = (process.env.DEMO_BASE_URL ?? 'https://preview-ohvl--pitlane.amplify.app').replace(/\/$/, '')
const channel = process.env.DEMO_BROWSER ?? 'msedge'
const voice = process.env.DEMO_VOICE ?? 'Microsoft Zira Desktop'
const HOLD_PAD_MS = 1800
const outFile = path.join(here, 'amplify-entry-demo.mp4')
const ffmpeg = ffmpegInstaller.path
const awsCli = 'C:\\Users\\jacob\\awscli-portable\\Amazon\\AWSCLIV2\\aws.exe'

const workDir = path.join(tmpdir(), `pitlane-entry-demo-${Date.now()}`)
const voiceDir = path.join(workDir, 'voice')
const rawDir = path.join(workDir, 'raw')
const shotDir = path.join(workDir, 'shots')

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const log = (line) => console.log(line)
const escapeHtml = (value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// The caption and voiceover lines. Each one is short enough to read on a phone.
const BEATS = [
  { id: 's01', text: 'This is Pitlane CRM, built for the AWS Amplify Your Ideas Competition.' },
  { id: 's02a', text: 'A small car lot runs from a phone and a notebook.' },
  { id: 's02b', text: 'Pitlane puts the conversations, the cars, the money and the vendors on one desk.' },
  { id: 's03', text: 'Buyer texts and emails land in one thread list. The desk replies from the page.' },
  { id: 's04', text: 'Leads keep the source and the trade-in. The pipeline moves each deal from new lead to sold.' },
  { id: 's05', text: 'Inventory, and auction buys with fees and floorplan loans. The page builds the full payment schedule.' },
  { id: 's06', text: 'Jupiter is the AI receptionist. It answers from the dealer\u2019s own facts, captures the lead, and hands the chat to a person.' },
  { id: 's07', text: 'A marketplace connects the lot to vendors for tires, glass, detail and repairs.' },
  { id: 's08a', text: 'The dealer sets the reminder lead time in Settings.' },
  { id: 's08b', text: 'This lot uses two days.' },
  { id: 's09a', text: 'The booking link offers only real open times from the lot\u2019s hours.' },
  { id: 's09b', text: 'The dialog shows the lead time from Settings.' },
  { id: 's10a', text: 'A buyer picks a real open slot, enters a name and a phone, and books.' },
  { id: 's10b', text: 'No account, no login, no payment.' },
  { id: 's11a', text: 'The booking is on the calendar with a reminder queued.' },
  { id: 's11b', text: 'When due, the reminder lands in the buyer\u2019s thread.' },
  { id: 's12', text: 'The buyer becomes a lead, a deal at Appointment set, and a task to confirm.' },
  { id: 's13a', text: 'I deployed Pitlane on AWS Amplify Gen 3 and used the aws-amplify skill from the AWS Agent Toolkit.' },
  { id: 's13b', text: 'It guided the security headers. The proof is in the repo.' },
  { id: 's14', text: 'Pitlane CRM is live at preview-ohvl--pitlane.amplify.app, on the Amplify free tier. Thanks for watching.' },
]

// --- HUD: large caption pill and slow cursor, injected into every page ---
function injectHud() {
  const mount = () => {
    if (document.getElementById('__demo_caption')) return
    const style = document.createElement('style')
    style.textContent = `
      #__demo_caption {
        position: fixed; left: 50%; bottom: 38px; transform: translateX(-50%);
        z-index: 2147483646; pointer-events: none;
        max-width: 1620px; width: max-content;
        padding: 18px 40px; border-radius: 30px;
        background: rgb(16 16 20 / 0.93); color: #fff;
        font: 600 31px/1.34 Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
        letter-spacing: 0.002em; text-align: center;
        box-shadow: 0 12px 42px rgb(0 0 0 / 0.34);
        corner-shape: round; opacity: 0; transition: opacity .2s ease;
      }
      #__demo_caption.on { opacity: 1; }
      #__demo_cursor {
        position: fixed; left: 0; top: 0; width: 26px; height: 26px;
        margin: -13px 0 0 -13px; border-radius: 50%;
        background: rgb(20 20 24 / 0.8); border: 3px solid #fff;
        box-shadow: 0 3px 12px rgb(0 0 0 / 0.4); corner-shape: round;
        z-index: 2147483647; pointer-events: none;
        transition: width .1s ease, height .1s ease, margin .1s ease;
      }
      #__demo_cursor.down { width: 19px; height: 19px; margin: -10px 0 0 -10px; }
    `
    document.head.appendChild(style)
    const caption = document.createElement('div')
    caption.id = '__demo_caption'
    document.body.appendChild(caption)
    const cursor = document.createElement('div')
    cursor.id = '__demo_cursor'
    cursor.style.transform = 'translate(960px, 600px)'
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

async function showCaption(page, text) {
  await page.evaluate((value) => {
    const el = document.getElementById('__demo_caption')
    if (!el) return
    el.textContent = value
    el.classList.add('on')
  }, text)
}

async function moveTo(page, locator) {
  const box = await locator.boundingBox().catch(() => null)
  if (!box) return
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const current = await page.evaluate(() => {
    const dot = document.getElementById('__demo_cursor')
    if (!dot) return { x: 960, y: 600 }
    const found = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(dot.style.transform)
    return found ? { x: Number(found[1]), y: Number(found[2]) } : { x: 960, y: 600 }
  })
  const steps = 22
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(current.x + ((x - current.x) * i) / steps, current.y + ((y - current.y) * i) / steps)
    await wait(20)
  }
  await wait(220)
}

async function click(page, locator) {
  await locator.scrollIntoViewIfNeeded().catch(() => {})
  await moveTo(page, locator)
  await locator.click()
}

async function moveToText(page, text) {
  const el = page.getByText(text, { exact: false }).first()
  if (await el.count()) await moveTo(page, el).catch(() => {})
}

async function slowFill(page, locator, text) {
  await click(page, locator)
  await locator.fill('')
  await locator.pressSequentially(text, { delay: 55 })
  await wait(160)
}

function run(command, args, options = {}) {
  return spawnSync(command, args, { encoding: 'utf8', ...options })
}

function ffmpegInfo(file) {
  const result = run(ffmpeg, ['-i', file])
  const text = `${result.stdout}\n${result.stderr}`
  const duration = /Duration: (\d+):(\d+):([\d.]+)/.exec(text)
  const seconds = duration ? Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]) : 0
  const video = /Video:.*?(\d{2,5})x(\d{2,5})/.exec(text)
  const audio = /Audio: ([^,\n]+).*?(\d+) Hz/.exec(text)
  return {
    seconds,
    width: video ? Number(video[1]) : 0,
    height: video ? Number(video[2]) : 0,
    audio: audio ? `${audio[1].trim()} ${audio[2]} Hz` : null,
  }
}

function makeVoiceover() {
  mkdirSync(voiceDir, { recursive: true })
  const linesFile = path.join(workDir, 'lines.json')
  writeFileSync(linesFile, JSON.stringify(BEATS.map((beat) => ({ id: beat.id, text: beat.text })), null, 2))
  const ps1 = path.join(workDir, 'tts.ps1')
  writeFileSync(
    ps1,
    [
      'param([string]$JsonPath, [string]$OutDir, [string]$VoiceName)',
      'Add-Type -AssemblyName System.Speech',
      '$lines = Get-Content -Raw -Encoding UTF8 $JsonPath | ConvertFrom-Json',
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
      '$s.SelectVoice($VoiceName)',
      '$s.Rate = 0',
      'foreach ($l in $lines) {',
      '  $out = Join-Path $OutDir ($l.id + ".wav")',
      '  $s.SetOutputToWaveFile($out)',
      '  $s.Speak($l.text)',
      '  $s.SetOutputToNull()',
      '}',
      '$s.Dispose()',
    ].join('\r\n'),
  )
  const result = run('powershell.exe', [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    ps1,
    '-JsonPath',
    linesFile,
    '-OutDir',
    voiceDir,
    '-VoiceName',
    voice,
  ])
  if (result.status !== 0) throw new Error(`Text-to-speech failed: ${result.stderr || result.stdout}`)
  const clips = {}
  for (const beat of BEATS) {
    const file = path.join(voiceDir, `${beat.id}.wav`)
    if (!existsSync(file)) throw new Error(`Missing voice clip for ${beat.id}`)
    const info = ffmpegInfo(file)
    if (!info.seconds) throw new Error(`Could not read duration for ${beat.id}`)
    clips[beat.id] = { file, durMs: Math.round(info.seconds * 1000), text: beat.text }
  }
  return clips
}

function proofPageHtml(addOutput, listOutput) {
  const addText = addOutput
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .map((line) => line.replace(/^/u, '  '))
    .join('\n')
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0b0c10;color:#f4f4f5;font-family:Inter,"Segoe UI",system-ui,sans-serif;}
    .wrap{padding:54px 96px 200px;height:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:18px;}
    .kicker{font-size:22px;letter-spacing:.16em;text-transform:uppercase;color:#9a96ff;font-weight:700;}
    h1{margin:0;font-size:52px;letter-spacing:-0.02em;font-weight:650;}
    .sub{font-size:26px;color:#c7c7d1;line-height:1.4;}
    .term{margin-top:4px;background:#111318;border:1px solid #2a2d36;border-radius:20px;padding:24px 32px;font:500 19px/1.42 Consolas,"Cascadia Mono",monospace;color:#e6e6ee;white-space:pre-wrap;overflow:hidden;}
    .foot{font-size:22px;color:#a6a6b2;}
  </style></head><body><div class="wrap">
    <div class="kicker">AWS Agent Toolkit</div>
    <h1>aws-amplify skill \u00b7 v3</h1>
    <div class="sub">Used for the security headers in <b>src/middleware.ts</b> (commit 8615027), deployed and checked with curl.</div>
    <div class="term">$ aws agent-toolkit add-skill --skill-name aws-amplify
${escapeHtml(addText)}

$ aws agent-toolkit list-installed-skills
${escapeHtml(listOutput.trimEnd())}</div>
    <div class="foot">Proof: docs/agent-toolkit-proof.md \u00b7 live app: preview-ohvl--pitlane.amplify.app</div>
  </div></body></html>`
}

function endCardHtml() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0b0c10;color:#f4f4f5;font-family:Inter,"Segoe UI",system-ui,sans-serif;}
    .wrap{padding:120px 110px 230px;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:30px;}
    .kicker{font-size:24px;letter-spacing:.16em;text-transform:uppercase;color:#9a96ff;font-weight:700;}
    h1{margin:0;font-size:104px;letter-spacing:-0.035em;font-weight:680;line-height:1;}
    .url{margin-top:6px;font:600 50px/1.2 Consolas,"Cascadia Mono",monospace;color:#fff;background:#151821;border:1px solid #2c303c;border-radius:22px;padding:24px 34px;letter-spacing:-0.01em;}
    .sub{font-size:32px;color:#c7c7d1;}
    .chips{display:flex;gap:16px;flex-wrap:wrap;margin-top:6px;}
    .chip{font-size:24px;color:#e9e9f1;background:#151821;border:1px solid #2c303c;border-radius:999px;padding:12px 24px;}
    .foot{font-size:23px;color:#a6a6b2;}
  </style></head><body><div class="wrap">
    <div class="kicker">Built for the AWS Amplify Your Ideas Competition</div>
    <h1>Pitlane CRM</h1>
    <div class="url">https://preview-ohvl--pitlane.amplify.app</div>
    <div class="sub">The operating desk for independent car dealers.</div>
    <div class="chips">
      <span class="chip">AWS Amplify Gen 3 \u00b7 PostgreSQL</span>
      <span class="chip">Amplify free tier</span>
      <span class="chip">aws-amplify skill \u00b7 v3</span>
      <span class="chip">Demo: demo@pitlane.app / demo1234</span>
    </div>
    <div class="foot">Leads, inventory, auction buys, booking and reminders, Jupiter, vendors \u2014 in one place.</div>
  </div></body></html>`
}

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

async function restoreDemoWorkspace() {
  try {
    const login = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'demo@pitlane.app', password: 'demo1234' },
    })
    if (login.status !== 200) throw new Error(`demo login ${login.status}`)
    const resetReminder = await api('/api/workspace', { method: 'PATCH', cookie: login.cookie, body: { reminderHours: 24 } })
    const resetData = await api('/api/workspace/reset', { method: 'POST', cookie: login.cookie })
    log(`Demo restore: reminderHours ${resetReminder.status}, sample data ${resetData.status}.`)
  } catch (error) {
    log(`Demo restore failed: ${error.message}`)
  }
}

async function main() {
  if (!existsSync(ffmpeg)) throw new Error(`ffmpeg not found at ${ffmpeg}`)
  rmSync(workDir, { recursive: true, force: true })
  mkdirSync(rawDir, { recursive: true })
  mkdirSync(shotDir, { recursive: true })

  log('1/5 Making the voiceover with Windows text-to-speech...')
  const clips = makeVoiceover()
  const speechMs = Object.values(clips).reduce((sum, clip) => sum + clip.durMs, 0)
  log(`Voice: ${voice}. ${BEATS.length} clips, ${(speechMs / 1000).toFixed(1)}s of speech.`)

  log('2/5 Reading the real Agent Toolkit output for the proof card...')
  const addResult = run(awsCli, ['agent-toolkit', 'add-skill', '--skill-name', 'aws-amplify'])
  const listResult = run(awsCli, ['agent-toolkit', 'list-installed-skills'])
  const addOutput = (addResult.stdout || addResult.stderr || '').trim()
  const listOutput = (listResult.stdout || listResult.stderr || '').trim()
  if (!addOutput.includes('aws-amplify') || !listOutput.includes('aws-amplify')) {
    throw new Error('Could not read the Agent Toolkit output for the proof card.')
  }

  log('Preparing a clean demo workspace...')
  await restoreDemoWorkspace()

  log('3/5 Recording the live app...')
  const browser = await chromium.launch({ channel, headless: true })
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    recordVideo: { dir: rawDir, size: { width: 1920, height: 1080 } },
  })
  await context.addInitScript(injectHud)
  const page = await context.newPage()
  page.setDefaultTimeout(35000)
  const video = page.video()
  const t0 = Date.now()
  const timeline = []
  let recordingOk = false
  let closeAt = 0

  async function beat(id, action) {
    const clip = clips[id]
    if (!clip) throw new Error(`No clip for beat ${id}`)
    await showCaption(page, clip.text)
    const startMs = Date.now() - t0
    timeline.push({ id, text: clip.text, startMs, durMs: clip.durMs })
    const began = Date.now()
    if (action) await action()
    const spent = Date.now() - began
    // Let the voice line finish, then hold the frame so the caption is easy to read.
    if (spent < clip.durMs) await wait(clip.durMs - spent)
    await wait(HOLD_PAD_MS)
  }

  try {
    // Shot 1: sign-in page and one-click demo login.
    await page.goto(base, { waitUntil: 'networkidle' })
    await page.getByText('Sign in to your desk').waitFor()
    await beat('s01', async () => {
      await moveToText(page, 'demo@pitlane.app')
      await wait(500)
      await click(page, page.getByRole('button', { name: 'Open the demo workspace' }))
      await page.getByText('New leads today').waitFor({ timeout: 35000 })
      await page.waitForLoadState('networkidle').catch(() => {})
      await wait(700)
    })

    // Shot 2: dashboard.
    await beat('s02a', async () => {
      for (const label of ['New leads today', 'Appointments today', 'Sold this month', 'Speed to lead']) {
        const el = page.getByText(label, { exact: true }).first()
        if (await el.count()) {
          await moveTo(page, el).catch(() => {})
          await wait(420)
        }
      }
    })
    await beat('s02b', async () => {
      for (const label of ['Pipeline', 'Today at the store', 'Inbox', 'Up next']) {
        const el = page.getByText(label, { exact: true }).first()
        if (await el.count()) {
          await moveTo(page, el).catch(() => {})
          await wait(480)
        }
      }
    })

    // Shot 3: inbox.
    await beat('s03', async () => {
      await click(page, page.getByRole('link', { name: 'Inbox', exact: true }).first())
      await page.getByText('Marcus Whitfield').first().waitFor()
      await wait(600)
      await moveToText(page, 'Also, does it have the tow package?')
      await page.screenshot({ path: path.join(shotDir, 'inbox.png') }).catch(() => {})
    })

    // Shot 4: leads, then pipeline.
    await beat('s04', async () => {
      await click(page, page.getByRole('link', { name: 'Leads', exact: true }).first())
      await page.getByRole('button', { name: 'New lead' }).first().waitFor()
      await wait(900)
      await moveToText(page, 'buyers')
      await wait(650)
      await click(page, page.getByRole('link', { name: 'Pipeline', exact: true }).first())
      await page.getByRole('button', { name: 'New deal' }).first().waitFor()
      await wait(1100)
      await moveToText(page, 'open deals')
      await page.screenshot({ path: path.join(shotDir, 'pipeline.png') }).catch(() => {})
    })

    // Shot 5: inventory, then an auction purchase and its payment schedule.
    await beat('s05', async () => {
      await click(page, page.getByRole('link', { name: 'Inventory', exact: true }).first())
      await page.getByRole('button', { name: 'Add vehicle' }).first().waitFor()
      await wait(800)
      await moveToText(page, 'in stock')
      await wait(450)
      await click(page, page.getByRole('link', { name: 'Auction buys', exact: true }).first())
      await page.getByRole('button', { name: 'Add purchase' }).first().waitFor()
      await wait(650)
      await click(page, page.getByText('2022 BMW X3').first())
      await wait(1500)
      const schedule = page.getByText(/Amortization schedule|Monthly payment|Balance|Payment schedule/i).first()
      if (await schedule.count()) {
        await schedule.scrollIntoViewIfNeeded().catch(() => {})
        await moveTo(page, schedule).catch(() => {})
      }
      await page.screenshot({ path: path.join(shotDir, 'auction.png') }).catch(() => {})
      // Close the purchase drawer so the next nav click is not blocked.
      await page.keyboard.press('Escape')
      await wait(450)
    })

    // Shot 6: Jupiter.
    await beat('s06', async () => {
      await click(page, page.getByRole('link', { name: 'Jupiter', exact: true }).first())
      await page.getByText('The AI receptionist', { exact: false }).first().waitFor()
      await wait(800)
      await moveToText(page, 'Put Jupiter on the website')
      await wait(450)
      await moveToText(page, 'Answers from your facts, not guesses')
      await page.screenshot({ path: path.join(shotDir, 'jupiter.png') }).catch(() => {})
    })

    // Shot 7: vendors.
    await beat('s07', async () => {
      await click(page, page.getByRole('link', { name: 'Vendors', exact: true }).first())
      await page.getByText('Vendors taking work').first().waitFor()
      await wait(800)
      await moveToText(page, 'Amara Diallo')
      await page.screenshot({ path: path.join(shotDir, 'vendors.png') }).catch(() => {})
    })

    // Shot 8: Settings reminders.
    await beat('s08a', async () => {
      await click(page, page.getByRole('link', { name: 'Settings', exact: true }).first())
      await page.getByRole('heading', { name: 'Settings' }).waitFor()
      const reminderSection = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Reminders' }) })
      await reminderSection.getByLabel('Reminder before the test drive').scrollIntoViewIfNeeded()
      await wait(450)
      await moveTo(page, reminderSection.getByLabel('Reminder before the test drive')).catch(() => {})
    })
    await beat('s08b', async () => {
      const reminderSection = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Reminders' }) })
      await reminderSection.getByLabel('Reminder before the test drive').selectOption({ label: '2 days before' })
      await wait(450)
      await click(page, reminderSection.getByRole('button', { name: 'Save' }))
      await page.getByText('Reminder saved').waitFor({ timeout: 20000 })
      await wait(250)
      await page.screenshot({ path: path.join(shotDir, 'settings.png') }).catch(() => {})
    })

    // Shot 9: booking link dialog.
    let token = ''
    await beat('s09a', async () => {
      await click(page, page.getByRole('link', { name: 'Appointments', exact: true }).first())
      await page.getByRole('button', { name: 'Booking link' }).waitFor()
      await wait(600)
      await click(page, page.getByRole('button', { name: 'Booking link' }))
      await page.getByRole('dialog').waitFor()
      await page.getByText(/Create the link once|Send this link to buyers/).first().waitFor()
      await wait(500)
      await moveTo(page, page.getByLabel(/^Open from/)).catch(() => {})
    })
    await beat('s09b', async () => {
      await page.getByLabel(/^Open from/).selectOption({ label: '10:00 AM' })
      await wait(300)
      await page.getByLabel(/^Close at/).selectOption({ label: '5:00 PM' })
      await wait(400)
      const createBtn = page.getByRole('button', { name: 'Create booking link' })
      if (await createBtn.count()) {
        await click(page, createBtn)
        await page.getByText('Send this link to buyers').waitFor({ timeout: 25000 })
      } else {
        await page.getByText('Send this link to buyers').waitFor({ timeout: 8000 }).catch(() => {})
      }
      await wait(700)
      const linkText = (await page.locator('p.font-mono').first().textContent()) ?? ''
      token = /\/book\/([a-z0-9]+)/i.exec(linkText)?.[1] ?? ''
      if (!token) throw new Error(`Could not read the booking token from "${linkText.trim()}"`)
      await moveTo(page, page.locator('p.font-mono').first()).catch(() => {})
      await wait(450)
      await page.screenshot({ path: path.join(shotDir, 'booking-dialog.png') }).catch(() => {})
    })
    await page.getByRole('button', { name: 'Close' }).last().click()
    await wait(450)

    // Shot 10: public booking page.
    await page.goto(`${base}/book/${token}`, { waitUntil: 'networkidle' })
    await page.getByText('Book a test drive').first().waitFor()
    await beat('s10a', async () => {
      await page.screenshot({ path: path.join(shotDir, 'booking-page.png') }).catch(() => {})
      await wait(500)
      const timeButton = page.getByRole('button', { name: /^\d{1,2}:\d{2} (AM|PM)$/ }).first()
      await click(page, timeButton)
      await wait(350)
      await slowFill(page, page.getByLabel(/^Name/), 'Jordan Blake')
      await slowFill(page, page.getByLabel(/^Phone/), '555-0134')
      await slowFill(page, page.getByLabel(/^Email/), 'jordan.blake@example.com')
      const car = page.getByLabel(/^Car you want to drive/)
      if ((await car.locator('option').count()) > 1) await car.selectOption({ index: 1 })
      await wait(550)
    })
    await beat('s10b', async () => {
      await click(page, page.getByRole('button', { name: /^Book / }))
      await page.getByText('You are booked').waitFor({ timeout: 25000 })
      await wait(450)
      await moveToText(page, 'You are booked')
      await page.screenshot({ path: path.join(shotDir, 'booked.png') }).catch(() => {})
    })

    // Shot 11: appointment and the reminder in the inbox.
    await beat('s11a', async () => {
      await page.goto(`${base}/appointments`, { waitUntil: 'networkidle' })
      await page.getByText('Jordan Blake').first().waitFor({ timeout: 25000 })
      await wait(600)
      const row = page.getByText('Jordan Blake').first().locator('xpath=ancestor::div[contains(@class,"border-b")][1]')
      await row.scrollIntoViewIfNeeded().catch(() => {})
      const bell = row.getByText(/^Reminder /).first()
      if (await bell.count()) await moveTo(page, bell).catch(() => {})
      else await moveToText(page, 'Jordan Blake')
      await page.screenshot({ path: path.join(shotDir, 'appointment.png') }).catch(() => {})
    })
    await beat('s11b', async () => {
      await click(page, page.getByRole('link', { name: 'Inbox', exact: true }).first())
      await page.getByText('Jordan Blake').first().waitFor({ timeout: 25000 })
      await page.getByText(/Reply here if you need a different time/).first().waitFor({ timeout: 20000 })
      await wait(500)
      await moveToText(page, 'Reply here if you need a different time')
      await page.screenshot({ path: path.join(shotDir, 'inbox-reminder.png') }).catch(() => {})
    })

    // Shot 12: lead, deal, task.
    await beat('s12', async () => {
      await click(page, page.getByRole('link', { name: 'Leads', exact: true }).first())
      await page.getByText('Jordan Blake').first().waitFor({ timeout: 20000 })
      await wait(800)
      await click(page, page.getByRole('link', { name: 'Pipeline', exact: true }).first())
      await page.getByText('Jordan Blake').first().waitFor({ timeout: 20000 })
      await wait(800)
      await click(page, page.getByRole('link', { name: 'Tasks', exact: true }).first())
      await page.getByText(/Confirm the online test drive with Jordan Blake/).first().waitFor({ timeout: 20000 })
      await wait(750)
      await moveToText(page, 'Confirm the online test drive with Jordan Blake')
      await page.screenshot({ path: path.join(shotDir, 'tasks.png') }).catch(() => {})
    })

    // Shot 13: Agent Toolkit proof card with the real CLI output.
    await page.setContent(proofPageHtml(addOutput, listOutput), { waitUntil: 'load' })
    await page.evaluate(injectHud)
    await beat('s13a', async () => {
      await wait(350)
      await moveToText(page, 'aws agent-toolkit add-skill')
      await wait(500)
      await page.screenshot({ path: path.join(shotDir, 'proof.png') }).catch(() => {})
    })
    await beat('s13b', async () => {
      await moveToText(page, 'src/middleware.ts')
      await wait(850)
    })

    // Shot 14: live URL end card.
    await page.setContent(endCardHtml(), { waitUntil: 'load' })
    await page.evaluate(injectHud)
    await beat('s14', async () => {
      await wait(400)
      await moveToText(page, 'preview-ohvl--pitlane.amplify.app')
      await wait(600)
      await page.screenshot({ path: path.join(shotDir, 'endcard.png') }).catch(() => {})
    })
    await wait(900)
    recordingOk = true
  } catch (error) {
    await page.screenshot({ path: path.join(shotDir, 'failure.png') }).catch(() => {})
    await restoreDemoWorkspace()
    throw error
  } finally {
    closeAt = Date.now()
    await page.close().catch(() => {})
    await context.close().catch(() => {})
    await browser.close().catch(() => {})
  }

  const elapsedMs = closeAt - t0
  let raw = ''
  if (recordingOk && video) raw = (await video.path()) ?? ''
  if (!raw || !existsSync(raw)) throw new Error('No raw video was written.')
  const rawInfo = ffmpegInfo(raw)
  log(`Raw video: ${rawInfo.seconds.toFixed(2)}s, ${rawInfo.width}x${rawInfo.height}; elapsed ${(elapsedMs / 1000).toFixed(2)}s.`)

  // Playwright can start the video a little before or after t0. Shift the audio
  // by that difference when it is small and positive.
  const offsetMs = Math.max(0, Math.min(2000, Math.round(rawInfo.seconds * 1000 - elapsedMs)))
  log(`Video/audio offset: ${offsetMs} ms.`)

  log('4/5 Building the audio track and the MP4...')
  const ordered = [...timeline].sort((a, b) => a.startMs - b.startMs)
  const starts = ordered.map((entry) => Math.round(entry.startMs + offsetMs))
  const filterParts = []
  const concatLabels = []
  let prevEnd = 0
  for (let i = 0; i < ordered.length; i += 1) {
    const entry = ordered[i]
    const start = starts[i]
    const gapSec = Math.max(0.05, (start - prevEnd) / 1000)
    filterParts.push(`anullsrc=r=48000:cl=stereo,atrim=0:${gapSec.toFixed(3)}[g${i}]`)
    filterParts.push(`[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`)
    concatLabels.push(`[g${i}]`, `[a${i}]`)
    prevEnd = start + entry.durMs
  }
  filterParts.push(`${concatLabels.join('')}concat=n=${concatLabels.length}:v=0:a=1[aout]`)
  const args = ['-y', '-i', raw]
  for (const entry of ordered) args.push('-i', clips[entry.id].file)
  args.push(
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '0:v',
    '-map',
    '[aout]',
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '24',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
    outFile,
  )
  const converted = spawnSync(ffmpeg, args, { stdio: 'inherit' })
  if (converted.status !== 0) throw new Error('ffmpeg could not build the MP4.')

  const info = ffmpegInfo(outFile)
  const mb = statSync(outFile).size / 1024 / 1024
  const timelineFile = path.join(workDir, 'timeline.json')
  writeFileSync(timelineFile, JSON.stringify({ beats: ordered, startsMs: starts, offsetMs, info }, null, 2))
  log(`Wrote ${path.relative(root, outFile)}: ${info.seconds.toFixed(1)}s, ${info.width}x${info.height}, audio: ${info.audio ?? 'none'}, ${mb.toFixed(2)} MB.`)
  if (info.seconds > 180) log('WARNING: over 3:00.')
  log('Timeline (seconds):')
  ordered.forEach((entry, i) => log(`  ${(starts[i] / 1000).toFixed(1).padStart(6)}  ${entry.id}  ${entry.text}`))
  log(`Screenshots for review: ${shotDir}`)
  log(`Timeline JSON: ${timelineFile}`)

  log('5/5 Restoring the demo workspace...')
  await restoreDemoWorkspace()
  log('Done.')
}

main().catch((error) => {
  console.error(`Recording failed: ${error.message}`)
  process.exit(1)
})
