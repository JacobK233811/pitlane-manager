import { Hono } from 'hono'

import { getAuth, requireUser } from './auth'
import { requireDb } from './db'
import type { AppContext, Env } from './env'
import { activities } from './routes/activities'
import { admin } from './routes/admin'
import { ai } from './routes/ai'
import { auctions } from './routes/auctions'
import { authRoutes } from './routes/auth'
import { booking, publicBooking } from './routes/booking'
import { companies } from './routes/companies'
import { contacts } from './routes/contacts'
import { dealer } from './routes/dealer'
import { deals } from './routes/deals'
import { files } from './routes/files'
import { marketplace } from './routes/marketplace'
import { tasks } from './routes/tasks'
import { widget } from './routes/widget'
import { workspace } from './routes/workspace'

export const app = new Hono<AppContext>()

// Public: login, sign-up, the demo, first-run setup and the mode the app needs
// before any private call.
app.route('/api/auth', authRoutes)

// Public: the website chat widget. It proves itself with a widget key, not a
// session, and routes/widget.ts scopes every read and write to that key.
app.route('/api/widget', widget)

// Public: the booking page. A workspace's random token is the key; every read
// and write is scoped to it, and it can only add one appointment per open slot.
app.route('/api/public/booking', publicBooking)

app.get('/api/health', (c) => c.json({ ok: true }))

const api = new Hono<AppContext>()
// The database comes first: the session check reads it.
api.use('*', requireDb, requireUser)
api.route('/', workspace)
api.route('/admin', admin)
api.route('/booking', booking)
api.route('/contacts', contacts)
api.route('/companies', companies)
api.route('/', dealer)
api.route('/', auctions)
api.route('/marketplace', marketplace)
api.route('/deals', deals)
api.route('/tasks', tasks)
api.route('/activities', activities)
api.route('/files', files)
api.route('/ai', ai)
app.route('/api', api)

app.onError((error, c) => {
  console.error(error)
  return c.json({ error: 'Something went wrong.' }, 500)
})

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.env.ASSETS.fetch(c.req.raw)))

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Sign in with Freebuff owns /auth/freebuff/* and keeps sessions fresh. It
    // wraps the whole app once per isolate. With the password login there is no
    // SDK to wrap.
    const auth = getAuth(env)
    const handler = (req: Request) => Promise.resolve(app.fetch(req, env, ctx))
    return auth ? auth.wrap(handler)(request) : handler(request)
  },
}
