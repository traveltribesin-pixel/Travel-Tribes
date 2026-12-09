import { NextResponse } from 'next/server'
import { isAuthenticatedAdmin } from '@/lib/admin-auth'
import { checkThriviaCRMConnection } from '@/lib/thrivia-crm'

export async function GET() {
  const isAuth = await isAuthenticatedAdmin()
  if (!isAuth) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const status = await checkThriviaCRMConnection()
    return NextResponse.json({ success: status.connected, ...status })
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to ping Thrivia CRM' },
      { status: 500 }
    )
  }
}

export async function POST() {
  return GET()
}
