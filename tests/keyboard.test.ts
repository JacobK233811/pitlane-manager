import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { isActivateKey, nextTabIndex } from '../src/app/lib/keyboard'

const read = (...parts: string[]) => readFileSync(join(import.meta.dir, '..', 'src', 'app', ...parts), 'utf8')

describe('keyboard helpers', () => {
  test('Enter and Space activate a row; other keys do not', () => {
    expect(isActivateKey('Enter')).toBe(true)
    expect(isActivateKey(' ')).toBe(true)
    expect(isActivateKey('Spacebar')).toBe(true)
    expect(isActivateKey('Tab')).toBe(false)
    expect(isActivateKey('Escape')).toBe(false)
    expect(isActivateKey('a')).toBe(false)
  })

  test('Left and Right move through tabs and wrap around', () => {
    expect(nextTabIndex('ArrowRight', 0, 2)).toBe(1)
    expect(nextTabIndex('ArrowRight', 1, 2)).toBe(0)
    expect(nextTabIndex('ArrowLeft', 0, 2)).toBe(1)
    expect(nextTabIndex('ArrowLeft', 1, 2)).toBe(0)
  })

  test('Home and End jump to the first and last tab', () => {
    expect(nextTabIndex('Home', 2, 3)).toBe(0)
    expect(nextTabIndex('End', 0, 3)).toBe(2)
  })

  test('other keys and an empty list return null', () => {
    expect(nextTabIndex('Enter', 0, 2)).toBeNull()
    expect(nextTabIndex('ArrowRight', 0, 0)).toBeNull()
  })

  test('the rows and sign-in tabs use the helpers', () => {
    for (const file of ['pages/Inventory.tsx', 'pages/AuctionBuys.tsx']) {
      const source = read(file)
      expect({ file, wired: source.includes('isActivateKey(') && source.includes('tabIndex={0}') }).toEqual({ file, wired: true })
    }
    const signIn = read('pages/SignIn.tsx')
    expect(signIn.includes('nextTabIndex(')).toBe(true)
    expect(signIn.includes('tabIndex={mode === key ? 0 : -1}')).toBe(true)
  })
})
