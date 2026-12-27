import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { boardScrollState } from '../src/app/lib/boardScroll'

const read = (...parts: string[]) => readFileSync(join(import.meta.dir, '..', 'src', 'app', ...parts), 'utf8')

describe('pipeline board scroll hint', () => {
  test('a wide window needs no hint and a laptop window does', () => {
    expect(boardScrollState(0, 1380, 1400).scrollable).toBe(false)
    expect(boardScrollState(0, 1380, 1380).scrollable).toBe(false)
    expect(boardScrollState(0, 1380, 1150).scrollable).toBe(true)
    expect(boardScrollState(0, 1380, 1150).atEnd).toBe(false)
    expect(boardScrollState(1380 - 1150, 1380, 1150).atEnd).toBe(true)
  })

  test('the board shows the hint only when the columns overflow', () => {
    const deals = read('pages/Deals.tsx')
    expect(deals.includes("from '../lib/boardScroll'")).toBe(true)
    expect(deals.includes('boardScrollState(')).toBe(true)
    expect(deals.includes('scroll.scrollable &&')).toBe(true)
    expect(deals.includes('Scroll sideways to see all 7 stages, including Sold and Lost.')).toBe(true)
    expect(deals.includes('ref={scrollerRef}')).toBe(true)
  })
})
