import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import os from 'os'
import { getMongoDb } from '@/lib/db'

function inferContentType(filename: string): string {
  const ext = path.extname(filename).toLowerCase()
  if (ext === '.png') return 'image/png'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.gif') return 'image/gif'
  if (ext === '.svg') return 'image/svg+xml'
  return 'image/jpeg'
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const safeId = path.basename(decodeURIComponent(id))

    const db = await getMongoDb()
    if (db) {
      const doc = await db.collection('uploaded_media').findOne({ id: safeId })
      if (doc && doc.data) {
        const raw = doc.data.buffer ? Buffer.from(doc.data.buffer) : Buffer.from(doc.data)
        return new NextResponse(new Uint8Array(raw), {
          status: 200,
          headers: {
            'Content-Type': doc.contentType || inferContentType(safeId),
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        })
      }
    }

    for (const dir of [
      path.join(process.cwd(), 'data', 'uploads'),
      path.join(os.tmpdir(), 'traveltribes-uploads'),
      path.join(process.cwd(), 'public', 'uploads'),
    ]) {
      const filePath = path.join(dir, safeId)
      if (fs.existsSync(filePath)) {
        const buffer = fs.readFileSync(filePath)
        return new NextResponse(new Uint8Array(buffer), {
          status: 200,
          headers: {
            'Content-Type': inferContentType(safeId),
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        })
      }
    }

    return NextResponse.json({ success: false, error: 'Media not found' }, { status: 404 })
  } catch (err: any) {
    console.error('Media serve error:', err)
    return NextResponse.json({ success: false, error: 'Failed to serve media' }, { status: 500 })
  }
}
