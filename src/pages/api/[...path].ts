import type { APIRoute } from 'astro'

import { app } from '../../worker'
import type { Env } from '../../worker/env'
import { getDatabase } from '../../worker/pg'

export const prerender = false

const assets = {
  fetch: async () => new Response('Not found.', { status: 404 }),
} as unknown as Fetcher

// The Amplify host always uses the built-in login; Freebuff does not issue
// sessions for it. AUTH_MODE=freebuff is the only way back to the SDK path.
const env: Env = {
  ASSETS: assets,
  DB: getDatabase() as unknown as D1Database,
  AUTH_MODE: process.env.AUTH_MODE === 'freebuff' ? 'freebuff' : 'password',
  PITLANE_ADMIN_EMAIL: process.env.PITLANE_ADMIN_EMAIL,
  PITLANE_ADMIN_PASSWORD: process.env.PITLANE_ADMIN_PASSWORD,
  PITLANE_SETUP_TOKEN: process.env.PITLANE_SETUP_TOKEN,
  PITLANE_SIGNUPS: process.env.PITLANE_SIGNUPS,
  DEMO_LOGIN: process.env.DEMO_LOGIN,
}

export const ALL: APIRoute = async ({ request }) => {
  const response = await app.fetch(request, env, {
    waitUntil: () => undefined,
    passThroughOnException: () => undefined,
  } as unknown as ExecutionContext)
  return response
}
