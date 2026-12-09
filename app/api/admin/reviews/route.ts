import { NextRequest, NextResponse } from 'next/server'
import { isAuthenticatedAdmin } from '@/lib/admin-auth'
import {
  getAllReviewsAsync,
  saveReviewAsync,
  reorderReviewsAsync,
} from '@/lib/cms-store'

export async function GET() {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const items = await getAllReviewsAsync()
    return NextResponse.json({ success: true, items, total: items.length })
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid review payload' }, { status: 400 })
    }
    const result = await saveReviewAsync(body)
    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 })
    }
    return NextResponse.json({ success: true, item: result.item, mongoSynced: result.mongoSynced })
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await req.json().catch(() => null)
    if (!body || !Array.isArray(body.orderedIds)) {
      return NextResponse.json({ success: false, error: 'orderedIds array is required' }, { status: 400 })
    }
    const result = await reorderReviewsAsync(body.orderedIds.map(String))
    return NextResponse.json({ success: true, items: result.items, mongoSynced: result.mongoSynced })
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 })
  }
}
