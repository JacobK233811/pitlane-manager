// Screens that only make sense for a car lot. The admin account runs the
// platform, not a store, so these are hidden from its console and its URLs
// redirect home. One list here keeps the nav, the routes and the search
// palette from drifting apart.
import type { UserRole } from './auth'

export const DEALER_ONLY_PATHS = ['/inventory', '/auctions', '/marketplace', '/jobs'] as const

export function isDealerOnly(path: string): boolean {
  const clean = path.split('?')[0]
  return DEALER_ONLY_PATHS.some((base) => clean === base || clean.startsWith(`${base}/`))
}

export function isCrmOnly(role: UserRole | undefined): boolean {
  return role === 'admin'
}
