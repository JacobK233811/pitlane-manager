// Values shared by the worker that creates the session and the app that shows
// the demo login. Keep them here so the two cannot drift apart.

export const SESSION_COOKIE = 'pitlane_session'
export const SESSION_DAYS = 30

export const DEMO_EMAIL = 'demo@pitlane.app'
export const DEMO_PASSWORD = 'demo1234'
export const DEMO_NAME = 'Demo Dealer'

export type AuthMode = 'password' | 'freebuff'
export type UserRole = 'admin' | 'owner' | 'demo'

export interface AuthStatus {
  mode: AuthMode
  database: boolean
  setup: boolean
  signups: boolean
  demo: boolean
}

export interface AdminUser {
  id: string
  email: string
  name: string
  role: UserRole
  createdAt: number
  disabledAt: number | null
  workspaceName: string | null
  seededAt: number | null
}
