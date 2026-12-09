import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const ADMIN_COOKIE_NAME = 'tt_admin_session'
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const PUBLIC_ADMIN_PATHS = new Set([
  '/admin/login',
  '/api/admin/auth/login',
  '/api/admin/auth/logout',
  '/api/admin/auth/check',
])

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function verifyAdminCookie(token?: string): Promise<boolean> {
  const secret = (process.env.ADMIN_SECRET || '').trim()
  if (!secret || secret.length < 16 || !token || !token.includes('.')) {
    return false
  }

  try {
    const parts = token.split('.')
    if (parts.length !== 2) return false
    const [payloadB64, signature] = parts
    if (!payloadB64 || !signature) return false

    const payload = atob(payloadB64)
    const match = payload.match(/^tt_admin_(\d+)_[a-f0-9]{32}$/)
    if (!match) return false

    const tokenTime = parseInt(match[1], 10)
    const age = Date.now() - tokenTime
    if (age < 0 || age > SESSION_MAX_AGE_MS) {
      return false
    }

    const enc = new TextEncoder()
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    )
    const sigBuffer = await crypto.subtle.sign('HMAC', key, enc.encode(payload))
    const expectedSignature = Array.from(new Uint8Array(sigBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')

    return timingSafeHexEqual(signature, expectedSignature)
  } catch {
    return false
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value
  const isValid = await verifyAdminCookie(token)

  if (PUBLIC_ADMIN_PATHS.has(pathname)) {
    if (pathname === '/admin/login' && isValid) {
      return NextResponse.redirect(new URL('/admin', request.url))
    }
    return NextResponse.next()
  }

  if (!isValid) {
    if (pathname.startsWith('/api/admin')) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const loginUrl = new URL('/admin/login', request.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
}
