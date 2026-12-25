import type { MiddlewareHandler } from 'astro'

// Security headers for every page and API response, applied from the framework
// because amplify.jsonc has no headers setting. The AWS Amplify skill's web
// surface rule asks for CSP, HSTS and X-Frame-Options here.
//
// Astro's client:only hydration uses small inline scripts and React uses inline
// style attributes, so both need 'unsafe-inline'. The policy still limits every
// other source to this origin and blocks framing and plugins.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export const onRequest: MiddlewareHandler = async (context, next) => {
  const response = await next()
  response.headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY)
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
  if (new URL(context.request.url).protocol === 'https:') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  return response
}
