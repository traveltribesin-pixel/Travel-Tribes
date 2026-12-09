import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import os from 'os'
import { getMongoDb } from '@/lib/db'

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ success: false, error: 'No file uploaded' }, { status: 400 })
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { success: false, error: 'File size exceeds 10 MB limit' },
        { status: 400 }
      )
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const cleanName = (file.name || 'image.jpg').replace(/[^a-zA-Z0-9._-]/g, '_')
    const id = `${Date.now()}-${cleanName}`
    const contentType = file.type || 'image/jpeg'

    let savedInMongo = false
    const db = await getMongoDb()
    if (db) {
      try {
        await db.collection('uploaded_media').insertOne({
          id,
          filename: cleanName,
          contentType,
          size: buffer.length,
          data: buffer,
          createdAt: new Date().toISOString(),
        })
        savedInMongo = true
      } catch (err) {
        console.warn('[Upload] MongoDB save failed, using disk fallback:', err)
      }
    }

    if (!savedInMongo) {
      for (const dir of [
        path.join(process.cwd(), 'data', 'uploads'),
        path.join(os.tmpdir(), 'traveltribes-uploads'),
      ]) {
        try {
          if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true })
          }
          fs.writeFileSync(path.join(dir, id), buffer)
        } catch {
          // Ignore read-only filesystem errors
        }
      }
    }

    return NextResponse.json({
      success: true,
      url: `/api/media/${encodeURIComponent(id)}`,
      persistent: savedInMongo,
    })
  } catch (err: any) {
    console.error('File upload error:', err)
    return NextResponse.json({ success: false, error: err.message || 'Upload failed' }, { status: 500 })
  }
}
