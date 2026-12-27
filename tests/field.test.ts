import { describe, expect, test } from 'bun:test'
import { createElement, type ComponentPropsWithoutRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { Field, Input, Select, useFieldId } from '../src/app/components/ui'

// A wrapped label takes a select's option text into its name, and an input's
// hint too. Field keeps the label a sibling and links it with htmlFor.
describe('Field labels', () => {
  test('a select is named by its label alone, not by its options or hint', () => {
    const html = renderToStaticMarkup(
      createElement(
        Field,
        { label: 'Source', hint: 'Where the buyer came from.' },
        createElement(Select, { defaultValue: 'walk-in' }, createElement('option', { value: '' }, 'Unknown'), createElement('option', { value: 'walk-in' }, 'Walk-in')),
      ),
    )
    const label = html.match(/<label for="([^"]+)"[^>]*>([\s\S]*?)<\/label>/)
    expect(label).not.toBeNull()
    expect(label![2]).toBe('Source')
    const selectId = html.match(/<select[^>]*id="([^"]+)"/)?.[1]
    expect(selectId).toBe(label![1])
    expect(html.indexOf('Where the buyer')).toBeGreaterThan(html.indexOf('</label>'))
  })

  test('a direct input gets the label id and keeps the hint out of the name', () => {
    const html = renderToStaticMarkup(createElement(Field, { label: 'Password', hint: 'At least 8 characters.' }, createElement(Input, { type: 'password' })))
    const label = html.match(/<label for="([^"]+)"[^>]*>([\s\S]*?)<\/label>/)
    expect(label).not.toBeNull()
    expect(label![2]).toBe('Password')
    expect(html.match(/<input[^>]*id="([^"]+)"/)?.[1]).toBe(label![1])
    expect(html.indexOf('At least 8')).toBeGreaterThan(html.indexOf('</label>'))
  })

  test('a control inside a wrapper span gets the id once and the label points to it', () => {
    function FieldInput(props: ComponentPropsWithoutRef<'input'>) {
      const id = useFieldId()
      return createElement(Input, { id, ...props })
    }
    const html = renderToStaticMarkup(
      createElement(Field, { label: 'Hammer price' }, createElement('span', { className: 'relative block' }, createElement(FieldInput, { defaultValue: '100' }))),
    )
    const label = html.match(/<label for="([^"]+)"[^>]*>([\s\S]*?)<\/label>/)
    expect(label).not.toBeNull()
    expect(label![2]).toBe('Hammer price')
    expect(html.match(/id="/g)?.length).toBe(1)
    expect(html.match(/<input[^>]*id="([^"]+)"/)?.[1]).toBe(label![1])
  })
})
