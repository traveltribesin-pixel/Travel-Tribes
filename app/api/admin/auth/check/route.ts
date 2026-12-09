import { NextResponse } from 'next/server'
import { isAuthenticatedAdmin, getAdminAuthConfig } from '@/lib/admin-auth'

export async function GET() {
  const isAuth = await isAuthenticatedAdmin()
  if (!isAuth) {
    return NextResponse.json({ authenticated: false }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }
  const { username } = getAdminAuthConfig()
  return NextResponse.json(
    {
      authenticated: true,
      user: {
        username,
        role: 'SUPER_ADMIN',
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
