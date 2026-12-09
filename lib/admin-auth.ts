import { cookies } from 'next/headers'
import crypto from 'crypto'

export const ADMIN_COOKIE_NAME = 'tt_admin_session'
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/** Read admin auth settings strictly from environment variables (no hardcoded fallbacks). */
export function getAdminAuthConfig() {
  const username = (process.env.ADMIN_USERNAME || '').trim()
  const password = process.env.ADMIN_PASSWORD || ''
  const secret = (process.env.ADMIN_SECRET || '').trim()

  return {
    username,
    password,
    secret,
    isConfigured: Boolean(username && password && secret.length >= 16),
  }
}

/** Constant-time string comparison via SHA-256 digests to prevent timing and length side-channels. */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest()
  const hashB = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(hashA, hashB)
}

export function generateSessionToken(): string {
  const { secret } = getAdminAuthConfig()
  if (!secret || secret.length < 16) {
    throw new Error('ADMIN_SECRET is not configured')
  }

  const nonce = crypto.randomBytes(16).toString('hex')
  const payload = `tt_admin_${Date.now()}_${nonce}`
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex')
  return `${Buffer.from(payload).toString('base64')}.${signature}`
}

export function verifySessionToken(token?: string): boolean {
  const { secret } = getAdminAuthConfig()
  if (!secret || secret.length < 16 || !token || !token.includes('.')) {
    return false
  }

  try {
    const parts = token.split('.')
    if (parts.length !== 2) return false
    const [payloadB64, signature] = parts
    if (!payloadB64 || !signature) return false

    const payload = Buffer.from(payloadB64, 'base64').toString('utf-8')
    const expectedSignature = crypto.createHmac('sha256', secret).update(payload).digest('hex')

    if (!timingSafeEqualStr(signature, expectedSignature)) {
      return false
    }

    const match = payload.match(/^tt_admin_(\d+)_[a-f0-9]{32}$/)
    if (!match) return false

    const tokenTime = parseInt(match[1], 10)
    const age = Date.now() - tokenTime
    if (age < 0 || age > SESSION_MAX_AGE_MS) {
      return false
    }

    return true
  } catch {
    return false
  }
}

export async function isAuthenticatedAdmin(): Promise<boolean> {
  const cookieStore = await cookies()
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value
  return verifySessionToken(token)
}

export async function setAdminSessionCookie(token: string) {
  const cookieStore = await cookies()
  cookieStore.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: SESSION_MAX_AGE_MS / 1000,
    path: '/',
  })
}

export async function clearAdminSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(ADMIN_COOKIE_NAME)
}
