import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

// The app's text colours live in src/styles.css. Small text and status chips
// must reach WCAG AA contrast (4.5:1). This guards the tokens, so a later
// design change cannot quietly make faint labels or chips hard to read.

const css = readFileSync(join(import.meta.dir, '..', 'src', 'styles.css'), 'utf8')

function token(name: string): string {
  const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))
  if (!match) throw new Error(`Missing colour token --color-${name}`)
  return match[1]
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const linear = channels.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

const surfaces = { white: token('surface'), bg: token('bg'), raised: token('surface-2') }

describe('text colour contrast', () => {
  test('faint, muted and body text pass AA on every page background', () => {
    for (const name of ['fg', 'muted', 'faint']) {
      for (const [place, bg] of Object.entries(surfaces)) {
        const ratio = contrast(token(name), bg)
        expect({ name, place, ratio: ratio >= 4.5 }).toEqual({ name, place, ratio: true })
      }
    }
  })

  test('status chip text passes AA on its soft background', () => {
    for (const tone of ['accent', 'success', 'warning', 'danger', 'info']) {
      const ratio = contrast(token(tone), token(`${tone}-soft`))
      expect({ tone, ratio: ratio >= 4.5 }).toEqual({ tone, ratio: true })
    }
  })

  test('status and accent text passes AA on white', () => {
    for (const tone of ['accent', 'success', 'warning', 'danger', 'info']) {
      const ratio = contrast(token(tone), token('surface'))
      expect({ tone, ratio: ratio >= 4.5 }).toEqual({ tone, ratio: true })
    }
  })

  test('white text on the danger button passes AA', () => {
    expect(contrast('#ffffff', token('danger'))).toBeGreaterThanOrEqual(4.5)
  })
})
