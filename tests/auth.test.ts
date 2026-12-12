import { expect, test } from 'bun:test'
import { Hono } from 'hono'

import { authMode, currentUser, originAllowed, requireUser } from '../src/worker/auth'
import { hashPassword, passwordProblem, verifyPassword } from '../src/shared/password'
import type { AppContext, Env } from '../src/worker/env'

const stored = await hashPassword('correct horse battery')
const request = new Request('http://localhost:5173/')

test('password hashes verify and never store the password', async () => {
  expect(stored.startsWith('pbkdf2-sha256$100000$')).toBe(true)
  expect(stored).not.toContain('correct horse')
  expect(await verifyPassword('correct horse battery', stored)).toBe(true)
  expect(await verifyPassword('correct horse batterY', stored)).toBe(false)
  expect(await verifyPassword('', stored)).toBe(false)
  expect(await verifyPassword('anything', 'plaintext')).toBe(false)
  expect(await verifyPassword('anything', 'pbkdf2-sha256$1$abc$def')).toBe(false)
})

test('each hash gets its own salt, so two equal passwords differ', async () => {
  const again = await hashPassword('correct horse battery')
  expect(again).not.toBe(stored)
  expect(await verifyPassword('correct horse battery', again)).toBe(true)
})

test('weak passwords are refused with a reason', () => {
  expect(passwordProblem('short')).toContain('8')
  expect(passwordProblem('longenough')).toBeNull()
  expect(passwordProblem('x'.repeat(201))).toContain('200')
})

test('password login is the default, Freebuff only when configured', () => {
  expect(authMode({} as Env)).toBe('password')
  expect(authMode({ FREEBUFF_CLIENT_ID: 'client' } as Env)).toBe('password')
  expect(authMode({ FREEBUFF_CLIENT_ID: 'client', APP_ORIGIN: 'https://app.test' } as Env)).toBe('freebuff')
  expect(authMode({ AUTH_MODE: 'password', FREEBUFF_CLIENT_ID: 'client', APP_ORIGIN: 'https://app.test' } as Env)).toBe('password')
  expect(authMode({ AUTH_MODE: 'freebuff', FREEBUFF_CLIENT_ID: 'client', APP_ORIGIN: 'https://app.test' } as Env)).toBe('freebuff')
})

test('no session and no database means no user', async () => {
  expect(await currentUser({} as Env, request)).toBeNull()
  expect(await currentUser({ AUTH_MODE: 'password' } as Env, new Request('https://app.test/'))).toBeNull()
})

test('mutations from another site are refused', () => {
  const post = (headers: Record<string, string>) => new Request('https://app.test/api/users', { method: 'POST', headers })
  expect(originAllowed(post({ host: 'app.test', origin: 'https://app.test' }))).toBe(true)
  expect(originAllowed(post({ host: 'app.test', origin: 'https://evil.test' }))).toBe(false)
  expect(originAllowed(post({ host: 'app.test', origin: 'null' }))).toBe(false)
  expect(originAllowed(post({ 'x-forwarded-host': 'app.test', origin: 'https://app.test' }))).toBe(true)
  expect(originAllowed(post({ host: 'app.test' }))).toBe(true)
  expect(originAllowed(post({ origin: 'https://app.test' }))).toBe(false)
})

test('private routes refuse anonymous requests without caching them', async () => {
  const app = new Hono<AppContext>()
  app.use('*', requireUser)
  app.all('*', (c) => c.json({ user: c.get('user').sub }))

  const anonymous = await app.request('https://app.test/private', {}, {} as Env)
  expect(anonymous.status).toBe(401)
  expect(anonymous.headers.get('Cache-Control')).toBe('private, no-store')

  const foreign = await app.request(
    'https://app.test/private',
    { method: 'POST', headers: { Origin: 'https://foreign.test' } },
    {} as Env,
  )
  expect(foreign.status).toBe(403)

  // Same origin but still no session: the guard answers 401, not 200.
  const own = await app.request(
    'https://app.test/private',
    { method: 'POST', headers: { Origin: 'https://app.test' } },
    {} as Env,
  )
  expect(own.status).toBe(401)
})
