import type { APIRoute } from 'astro'

import { app } from '../../worker'
import type { Env } from '../../worker/env'
import { getDatabase } from '../../worker/pg'
import { readCookie, verifyWorkspaceCookie } from '../../shared/workspace-cookie'

export const prerender = false

const secret = process.env.PITLANE_SECRET ?? 'pitlane-local-development-secret'

const assets = {
  fetch: async () => new Response('Not found.', { status: 404 }),
} as unknown as Fetcher

export const ALL: APIRoute = async ({ request }) => {
  const workspace = await verifyWorkspaceCookie(readCookie(request.headers.get('cookie'), 'pitlane_ws'), secret)
  const headers = new Headers(request.headers)
  // Only this handler may set the workspace header. Incoming copies are dropped.
  headers.delete('x-pitlane-ws')
  if (workspace) headers.set('x-pitlane-ws', workspace)

  const env: Env = {
    ASSETS: assets,
    DB: getDatabase() as unknown as D1Database,
    DEMO_WORKSPACES: '1',
  }

  const forwarded = new Request(request, { headers })
  const response = await app.fetch(forwarded, env, {
    waitUntil: () => undefined,
    passThroughOnException: () => undefined,
  } as unknown as ExecutionContext)
  return response
}
