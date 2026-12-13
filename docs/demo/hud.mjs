// The HUD, title card, cursor and input helpers for the demo recorders. This
// lives outside #root, so it survives the app's re-renders and a full page load.
import { chromium } from 'playwright-core'

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export const hud = () => {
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

export async function caption(page, text) {
  await page.evaluate((value) => {
    const el = document.getElementById('__demo_caption')
    if (!el) return
    el.textContent = value
    el.classList.add('on')
  }, text)
}

export async function titleCard(page, heading, subheading, holdMs = 3800) {
  await page.evaluate(
    ({ heading, subheading }) => {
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
      `
      const title = document.createElement('h1')
      title.textContent = heading
      const subtitle = document.createElement('p')
      subtitle.textContent = subheading
      card.append(title, subtitle)
      document.body.appendChild(card)
    },
    { heading, subheading },
  )
  await wait(holdMs)
  await page.evaluate(() => {
    const card = document.getElementById('__demo_title')
    if (!card) return
    card.style.opacity = '0'
    setTimeout(() => card.remove(), 700)
  })
  await wait(750)
}

export async function moveTo(page, locator) {
  const box = await locator.boundingBox()
  if (!box) return
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const current = await page.evaluate(() => {
    const dot = document.getElementById('__demo_cursor')
    if (!dot) return { x: 640, y: 400 }
    const found = /translate\(([-\\d.]+)px, ([-\\d.]+)px\)/.exec(dot.style.transform)
    return found ? { x: Number(found[1]), y: Number(found[2]) } : { x: 640, y: 400 }
  })
  const steps = 14
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(current.x + ((x - current.x) * i) / steps, current.y + ((y - current.y) * i) / steps)
    await wait(18)
  }
  await wait(140)
}

export async function click(page, locator) {
  await moveTo(page, locator)
  await locator.click()
}

// A slow pass over some labels, so the viewer can read the screen.
export async function tour(page, labels) {
  for (const label of labels) {
    const el = page.getByText(label, { exact: true }).first()
    if (await el.count()) {
      await moveTo(page, el)
      await wait(520)
    }
  }
}

export async function type(page, locator, text, timing = {}) {
  await click(page, locator)
  await locator.pressSequentially(text, { delay: timing.delay ?? 72 })
  await wait(timing.after ?? 180)
}

// A Field label can include its hint in the accessible name, so match the
// start of the name.
export function labelPattern(label) {
  return new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
}

export async function fill(page, label, text, timing) {
  await type(page, page.getByLabel(labelPattern(label)), text, timing)
}

export async function launch(channel = 'msedge') {
  const channels = channel === 'chrome' ? ['chrome'] : ['msedge', 'chrome']
  for (const name of channels) {
    try {
      const browser = await chromium.launch({ channel: name, headless: true })
      console.log(`Browser: ${name}`)
      return browser
    } catch {
      console.log(`Browser ${name} is not available.`)
    }
  }
  try {
    const browser = await chromium.launch({ headless: true })
    console.log('Browser: bundled Chromium')
    return browser
  } catch {
    throw new Error('No browser found. Install Chrome or Microsoft Edge, or run: bun x playwright install chromium')
  }
}
