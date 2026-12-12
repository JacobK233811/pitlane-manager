import type { FreebuffUser } from '@freebuff/auth'

export type UserRole = 'admin' | 'owner' | 'demo'

export interface Env {
  ASSETS: Fetcher
  // Attached by Freebuff Sites once provisioned (sites_add_storage). Optional so
  // the app can explain what is missing instead of crashing.
  DB?: D1Database
  FILES?: R2Bucket
  // Sign in with Freebuff, used only when a client ID and origin are set and
  // AUTH_MODE does not force the built-in password login.
  FREEBUFF_CLIENT_ID?: string
  FREEBUFF_ISSUER?: string
  APP_ORIGIN?: string
  // 'password' turns on the built-in email and password login on any host.
  AUTH_MODE?: 'password' | 'freebuff'
  // First admin. Created once, on the first request, when no admin exists.
  PITLANE_ADMIN_EMAIL?: string
  PITLANE_ADMIN_PASSWORD?: string
  // Escape hatch for the first run on a public host: without this, the setup
  // form only works from localhost.
  PITLANE_SETUP_TOKEN?: string
  // Set to 'closed' to stop new customer sign-ups.
  PITLANE_SIGNUPS?: string
  // Set to 'off' to remove the demo login.
  DEMO_LOGIN?: string
  // The AI receptionist talks to any OpenAI-compatible endpoint. Without a key
  // it answers from the knowledge base alone.
  AI_API_KEY?: string
  AI_BASE_URL?: string
  AI_MODEL?: string
}

/** The signed-in user, with the role that guards the admin area. */
export interface AppUser extends FreebuffUser {
  role: UserRole
}

export type Variables = {
  user: AppUser
  db: D1Database
}

export type AppContext = { Bindings: Env; Variables: Variables }
