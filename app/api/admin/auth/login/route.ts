import { NextRequest, NextResponse } from 'next/server'
import {
  getAdminAuthConfig,
  generateSessionToken,
  setAdminSessionCookie,
  timingSafeEqualStr,
} from '@/lib/admin-auth'

const MAX_FAILED_ATTEMPTS = 5
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000

interface AttemptRecord {
  count: number
  windowStart: number
}

const failedAttemptsByIp = new Map<string, AttemptRecord>()

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    return forwarded.split(',')[0].trim()
  }
  return req.headers.get('x-real-ip') || 'unknown'
}

function getLockoutRemainingSeconds(ip: string): number {
  const record = failedAttemptsByIp.get(ip)
  if (!record) return 0

  const elapsed = Date.now() - record.windowStart
  if (elapsed > LOCKOUT_WINDOW_MS) {
    failedAttemptsByIp.delete(ip)
    return 0
  }

  if (record.count >= MAX_FAILED_ATTEMPTS) {
    return Math.ceil((LOCKOUT_WINDOW_MS - elapsed) / 1000)
  }

  return 0
}

function recordFailedAttempt(ip: string) {
  const now = Date.now()
  const existing = failedAttemptsByIp.get(ip)
  if (!existing || now - existing.windowStart > LOCKOUT_WINDOW_MS) {
    failedAttemptsByIp.set(ip, { count: 1, windowStart: now })
    return
  }
  existing.count += 1
}

export async function POST(req: NextRequest) {
  try {
    const config = getAdminAuthConfig()
    if (!config.isConfigured) {
      return NextResponse.json(
        { success: false, error: 'Admin authentication is not configured on the server.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const clientIp = getClientIp(req)
    const lockoutSeconds = getLockoutRemainingSeconds(clientIp)
    if (lockoutSeconds > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many failed login attempts. Try again in ${Math.ceil(lockoutSeconds / 60)} minute(s).`,
        },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(lockoutSeconds),
          },
        }
      )
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Invalid request' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const submittedUser = String(body.username || '').trim().toLowerCase()
    const submittedPass = String(body.password || '')

    const validUsername =
      submittedUser.length > 0 &&
      timingSafeEqualStr(submittedUser, config.username.toLowerCase())
    const validPassword =
      submittedPass.length > 0 &&
      timingSafeEqualStr(submittedPass, config.password)

    if (!validUsername || !validPassword) {
      recordFailedAttempt(clientIp)
      return NextResponse.json(
        { success: false, error: 'Invalid admin username or password.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    failedAttemptsByIp.delete(clientIp)

    const token = generateSessionToken()
    await setAdminSessionCookie(token)

    return NextResponse.json(
      {
        success: true,
        message: 'Logged in successfully',
        user: {
          username: config.username,
          role: 'SUPER_ADMIN',
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('Admin Login Error:', error)
    return NextResponse.json(
      { success: false, error: 'Server error during login' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
