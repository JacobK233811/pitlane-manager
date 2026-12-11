import { Hono } from 'hono'

import { authMode, getAuth, requireUser } from './auth'
import { requireDb } from './db'
import type { AppContext, Env } from './env'
import { activities } from './routes/activities'
import { auctions } from './routes/auctions'
import { companies } from './routes/companies'
import { contacts } from './routes/contacts'
import { dealer } from './routes/dealer'
import { deals } from './routes/deals'
import { files } from './routes/files'
import { marketplace } from './routes/marketplace'
import { tasks } from './routes/tasks'
import { workspace } from './routes/workspace'

export const app = new Hono<AppContext>()

// Public: lets the app know how to sign in before any private call.
app.get('/api/auth/status', (c) => {
  const mode = authMode(c.env, c.req.raw)
  c.header('Cache-Control', 'private, no-store')
  return c.json({ mode, database: Boolean(c.env.DB), files: Boolean(c.env.FILES) })
})

app.get('/api/health', (c) => c.json({ ok: true }))

const api = new Hono<AppContext>()
api.use('*', requireUser, requireDb)
api.route('/', workspace)
api.route('/contacts', contacts)
api.route('/companies', companies)
api.route('/', dealer)
api.route('/', auctions)
api.route('/marketplace', marketplace)
api.route('/deals', deals)
api.route('/tasks', tasks)
api.route('/activities', activities)
api.route('/files', files)
app.route('/api', api)

app.onError((error, c) => {
  console.error(error)
  // The demo has no sign-in, so a failed seed is the first thing a new visitor
  // sees. Name the cause there; keep it out of the signed-in app.
  const detail = c.env.DEMO_WORKSPACES ? { detail: error instanceof Error ? error.message : String(error) } : {}
  return c.json({ error: 'Something went wrong.', ...detail }, 500)
})

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.env.ASSETS.fetch(c.req.raw)))

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Sign in with Freebuff owns /auth/freebuff/* and keeps sessions fresh. It
    // wraps the whole app once per isolate; without a client ID the app falls
    // back to the loopback development user (see auth.ts).
    const auth = getAuth(env)
    const handler = (req: Request) => Promise.resolve(app.fetch(req, env, ctx))
    return auth ? auth.wrap(handler)(request) : handler(request)
  },
}
