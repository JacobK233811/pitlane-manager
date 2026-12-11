// A demo workspace is a random id in a signed cookie. The signature stops a
// visitor from choosing someone else's workspace by editing the cookie.
const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function signature(id: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(id))))
}

/**
 * The signing secret. There is no built-in default: a value in the repo would
 * let anyone forge a workspace cookie. Set PITLANE_SECRET in the environment.
 */
export function workspaceSecret(): string {
  const secret = process.env.PITLANE_SECRET
  if (!secret || secret.length < 16) {
    throw new Error('PITLANE_SECRET is missing or shorter than 16 characters. Set it in the app environment.')
  }
  return secret
}

export async function signWorkspaceId(id: string, secret: string): Promise<string> {
  return `${id}.${await signature(id, secret)}`
}

export async function verifyWorkspaceCookie(value: string | undefined, secret: string): Promise<string | null> {
  if (!value) return null
  const dot = value.lastIndexOf('.')
  if (dot <= 0) return null
  const id = value.slice(0, dot)
  const given = value.slice(dot + 1)
  if (!/^ws_[a-f0-9]{16,64}$/.test(id)) return null
  const expected = await signature(id, secret)
  if (given.length !== expected.length) return null
  let same = 0
  for (let i = 0; i < expected.length; i++) same |= expected.charCodeAt(i) ^ given.charCodeAt(i)
  return same === 0 ? id : null
}

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim())
      } catch {
        // A malformed value is treated as no cookie, not as a server error.
        return undefined
      }
    }
  }
  return undefined
}
