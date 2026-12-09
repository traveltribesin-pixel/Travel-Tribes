import fs from 'fs'
import path from 'path'
import os from 'os'
import { revalidatePath } from 'next/cache'
import { getMongoDb } from './db'
import { galleryRow1, galleryRow2, testimonials } from './travel-data'
import type { GalleryItem, TripReview } from './travel-data'

export interface AdminGalleryItem extends GalleryItem {
  id: string
  row: 1 | 2
  status: 'published' | 'draft'
  order: number
  createdAt: string
  updatedAt: string
}

export interface AdminReviewItem extends TripReview {
  id: string
  status: 'published' | 'draft'
  order: number
  createdAt: string
  updatedAt: string
}

const DATA_DIR = path.join(process.cwd(), 'data')
const GALLERY_FILE = path.join(DATA_DIR, 'gallery-cms.json')
const TMP_GALLERY_FILE = path.join(os.tmpdir(), 'traveltribes-gallery-cms.json')
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews-cms.json')
const TMP_REVIEWS_FILE = path.join(os.tmpdir(), 'traveltribes-reviews-cms.json')

function seedGalleryItems(): AdminGalleryItem[] {
  const now = new Date().toISOString()
  const row1Seed: AdminGalleryItem[] = galleryRow1.map((item, idx) => ({
    ...item,
    id: `gallery-r1-${idx + 1}`,
    title: item.title || item.alt || `Gallery Photo ${idx + 1}`,
    location: item.location || '',
    widthClass: item.widthClass || 'w-[340px] sm:w-[420px]',
    row: 1,
    status: 'published',
    order: idx,
    createdAt: now,
    updatedAt: now,
  }))
  const row2Seed: AdminGalleryItem[] = galleryRow2.map((item, idx) => ({
    ...item,
    id: `gallery-r2-${idx + 1}`,
    title: item.title || item.alt || `Gallery Photo ${row1Seed.length + idx + 1}`,
    location: item.location || '',
    widthClass: item.widthClass || 'w-[340px] sm:w-[420px]',
    row: 2,
    status: 'published',
    order: row1Seed.length + idx,
    createdAt: now,
    updatedAt: now,
  }))
  return [...row1Seed, ...row2Seed]
}

function seedReviewItems(): AdminReviewItem[] {
  const now = new Date().toISOString()
  return testimonials.map((item, idx) => ({
    ...item,
    id: `review-${idx + 1}`,
    rating: item.rating ?? 5,
    status: 'published',
    order: idx,
    createdAt: now,
    updatedAt: now,
  }))
}

function readJsonFile<T>(primaryPath: string, tmpPath: string): T[] | null {
  for (const filePath of [tmpPath, primaryPath]) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8')
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
        }
      }
    } catch {
      // Ignore corrupt or inaccessible cache file
    }
  }
  return null
}

function writeJsonFile<T>(primaryPath: string, tmpPath: string, items: T[]) {
  const serialized = JSON.stringify(items, null, 2)
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true })
    }
    fs.writeFileSync(primaryPath, serialized, 'utf-8')
  } catch {
    // Ignore read-only filesystem errors
  }
  try {
    fs.writeFileSync(tmpPath, serialized, 'utf-8')
  } catch {
    // Ignore tmp errors
  }
}

export function revalidateCmsPublicPages() {
  for (const p of ['/', '/upcoming-trips']) {
    try {
      revalidatePath(p)
    } catch {
      // Ignore outside Next.js request context
    }
  }
}

// ==================== GALLERY CMS ====================

function normalizeGalleryOrder(items: AdminGalleryItem[]): AdminGalleryItem[] {
  return [...items]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((item, idx) => ({ ...item, order: idx }))
}

export async function getAllGalleryItemsAsync(): Promise<AdminGalleryItem[]> {
  const db = await getMongoDb()
  if (db) {
    try {
      const col = db.collection<AdminGalleryItem>('gallery_items')
      const docs = await col.find({}, { projection: { _id: 0 } }).sort({ order: 1 }).toArray()
      if (docs.length > 0) {
        const normalized = normalizeGalleryOrder(docs)
        writeJsonFile(GALLERY_FILE, TMP_GALLERY_FILE, normalized)
        return normalized
      }
      // First-time seed into MongoDB
      const seeded = readJsonFile<AdminGalleryItem>(GALLERY_FILE, TMP_GALLERY_FILE) || seedGalleryItems()
      if (seeded.length > 0) {
        await col.insertMany(seeded.map((item) => ({ ...item })))
        writeJsonFile(GALLERY_FILE, TMP_GALLERY_FILE, seeded)
      }
      return normalizeGalleryOrder(seeded)
    } catch (err) {
      console.warn('[GalleryCMS] Mongo read fallback:', err)
    }
  }

  const local = readJsonFile<AdminGalleryItem>(GALLERY_FILE, TMP_GALLERY_FILE)
  if (local) return normalizeGalleryOrder(local)

  const seeded = seedGalleryItems()
  writeJsonFile(GALLERY_FILE, TMP_GALLERY_FILE, seeded)
  return seeded
}

export async function getPublicGalleryAsync(): Promise<{ row1: GalleryItem[]; row2: GalleryItem[] }> {
  const all = await getAllGalleryItemsAsync()
  const published = all.filter((item) => item.status === 'published')
  const row1 = published.filter((item) => item.row === 1)
  const row2 = published.filter((item) => item.row === 2)
  return {
    row1: row1.length > 0 ? row1 : published,
    row2: row2.length > 0 ? row2 : published,
  }
}

export async function saveGalleryItemAsync(
  input: Partial<AdminGalleryItem>
): Promise<{ success: boolean; item?: AdminGalleryItem; mongoSynced: boolean; error?: string }> {
  const image = (input.image || '').trim()
  if (!image) {
    return { success: false, mongoSynced: false, error: 'Image URL is required' }
  }

  const all = await getAllGalleryItemsAsync()
  const now = new Date().toISOString()
  const existingIdx = input.id ? all.findIndex((i) => i.id === input.id) : -1

  const item: AdminGalleryItem = {
    id: existingIdx >= 0 ? all[existingIdx].id : `gallery-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    image,
    alt: (input.alt || input.title || 'Travel Tribes Memory').trim(),
    title: (input.title || input.alt || 'Travel Tribes Memory').trim(),
    location: (input.location || '').trim(),
    widthClass: input.widthClass || 'w-[340px] sm:w-[420px]',
    row: input.row === 2 ? 2 : 1,
    status: input.status === 'draft' ? 'draft' : 'published',
    order: typeof input.order === 'number' ? input.order : existingIdx >= 0 ? all[existingIdx].order : all.length,
    createdAt: existingIdx >= 0 ? all[existingIdx].createdAt : now,
    updatedAt: now,
  }

  const next = existingIdx >= 0
    ? all.map((prev, idx) => (idx === existingIdx ? item : prev))
    : [...all, item]

  const normalized = normalizeGalleryOrder(next)
  writeJsonFile(GALLERY_FILE, TMP_GALLERY_FILE, normalized)

  let mongoSynced = false
  const db = await getMongoDb()
  if (db) {
    try {
      const col = db.collection<AdminGalleryItem>('gallery_items')
      await col.updateOne({ id: item.id }, { $set: item }, { upsert: true })
      mongoSynced = true
    } catch (err) {
      console.warn('[GalleryCMS] Mongo save failed:', err)
    }
  }

  revalidateCmsPublicPages()
  return { success: true, item, mongoSynced }
}

export async function deleteGalleryItemAsync(id: string): Promise<{ success: boolean; mongoSynced: boolean }> {
  const all = await getAllGalleryItemsAsync()
  const next = normalizeGalleryOrder(all.filter((item) => item.id !== id))
  writeJsonFile(GALLERY_FILE, TMP_GALLERY_FILE, next)

  let mongoSynced = false
  const db = await getMongoDb()
  if (db) {
    try {
      const col = db.collection<AdminGalleryItem>('gallery_items')
      await col.deleteOne({ id })
      mongoSynced = true
    } catch (err) {
      console.warn('[GalleryCMS] Mongo delete failed:', err)
    }
  }

  revalidateCmsPublicPages()
  return { success: true, mongoSynced }
}

export async function reorderGalleryItemsAsync(
  orderedIds: string[]
): Promise<{ success: boolean; items: AdminGalleryItem[]; mongoSynced: boolean }> {
  const all = await getAllGalleryItemsAsync()
  const byId = new Map(all.map((item) => [item.id, item]))
  const reordered: AdminGalleryItem[] = []

  for (const id of orderedIds) {
    const found = byId.get(id)
    if (found) {
      reordered.push(found)
      byId.delete(id)
    }
  }
  for (const remaining of byId.values()) {
    reordered.push(remaining)
  }

  const now = new Date().toISOString()
  const normalized = reordered.map((item, idx) => ({ ...item, order: idx, updatedAt: now }))
  writeJsonFile(GALLERY_FILE, TMP_GALLERY_FILE, normalized)

  let mongoSynced = false
  const db = await getMongoDb()
  if (db && normalized.length > 0) {
    try {
      const col = db.collection<AdminGalleryItem>('gallery_items')
      await col.bulkWrite(
        normalized.map((item) => ({
          updateOne: { filter: { id: item.id }, update: { $set: { order: item.order, updatedAt: now } } },
        }))
      )
      mongoSynced = true
    } catch (err) {
      console.warn('[GalleryCMS] Mongo reorder failed:', err)
    }
  }

  revalidateCmsPublicPages()
  return { success: true, items: normalized, mongoSynced }
}

// ==================== REVIEWS CMS ====================

function normalizeReviewOrder(items: AdminReviewItem[]): AdminReviewItem[] {
  return [...items]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((item, idx) => ({ ...item, order: idx }))
}

export async function getAllReviewsAsync(): Promise<AdminReviewItem[]> {
  const db = await getMongoDb()
  if (db) {
    try {
      const col = db.collection<AdminReviewItem>('reviews')
      const docs = await col.find({}, { projection: { _id: 0 } }).sort({ order: 1 }).toArray()
      if (docs.length > 0) {
        const normalized = normalizeReviewOrder(docs)
        writeJsonFile(REVIEWS_FILE, TMP_REVIEWS_FILE, normalized)
        return normalized
      }
      const seeded = readJsonFile<AdminReviewItem>(REVIEWS_FILE, TMP_REVIEWS_FILE) || seedReviewItems()
      if (seeded.length > 0) {
        await col.insertMany(seeded.map((item) => ({ ...item })))
        writeJsonFile(REVIEWS_FILE, TMP_REVIEWS_FILE, seeded)
      }
      return normalizeReviewOrder(seeded)
    } catch (err) {
      console.warn('[ReviewsCMS] Mongo read fallback:', err)
    }
  }

  const local = readJsonFile<AdminReviewItem>(REVIEWS_FILE, TMP_REVIEWS_FILE)
  if (local) return normalizeReviewOrder(local)

  const seeded = seedReviewItems()
  writeJsonFile(REVIEWS_FILE, TMP_REVIEWS_FILE, seeded)
  return seeded
}

export async function getPublicReviewsAsync(): Promise<TripReview[]> {
  const all = await getAllReviewsAsync()
  return all.filter((item) => item.status === 'published')
}

export async function saveReviewAsync(
  input: Partial<AdminReviewItem>
): Promise<{ success: boolean; item?: AdminReviewItem; mongoSynced: boolean; error?: string }> {
  const name = (input.name || '').trim()
  const quote = (input.quote || '').trim()
  if (!name || !quote) {
    return { success: false, mongoSynced: false, error: 'Reviewer name and review quote are required' }
  }

  const all = await getAllReviewsAsync()
  const now = new Date().toISOString()
  const existingIdx = input.id ? all.findIndex((r) => r.id === input.id) : -1

  const parsedRating = Number(input.rating)
  const rating = Number.isFinite(parsedRating) ? Math.min(5, Math.max(1, Math.round(parsedRating))) : 5

  const item: AdminReviewItem = {
    id: existingIdx >= 0 ? all[existingIdx].id : `review-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    quote,
    role: (input.role || 'Local Guide').trim(),
    detail: (input.detail || '').trim(),
    reviewCount: (input.reviewCount || '').trim() || undefined,
    photoCount: (input.photoCount || '').trim() || undefined,
    rating,
    timeAgo: (input.timeAgo || 'Recently').trim(),
    status: input.status === 'draft' ? 'draft' : 'published',
    order: typeof input.order === 'number' ? input.order : existingIdx >= 0 ? all[existingIdx].order : all.length,
    createdAt: existingIdx >= 0 ? all[existingIdx].createdAt : now,
    updatedAt: now,
  }

  const next = existingIdx >= 0
    ? all.map((prev, idx) => (idx === existingIdx ? item : prev))
    : [...all, item]

  const normalized = normalizeReviewOrder(next)
  writeJsonFile(REVIEWS_FILE, TMP_REVIEWS_FILE, normalized)

  let mongoSynced = false
  const db = await getMongoDb()
  if (db) {
    try {
      const col = db.collection<AdminReviewItem>('reviews')
      await col.updateOne({ id: item.id }, { $set: item }, { upsert: true })
      mongoSynced = true
    } catch (err) {
      console.warn('[ReviewsCMS] Mongo save failed:', err)
    }
  }

  revalidateCmsPublicPages()
  return { success: true, item, mongoSynced }
}

export async function deleteReviewAsync(id: string): Promise<{ success: boolean; mongoSynced: boolean }> {
  const all = await getAllReviewsAsync()
  const next = normalizeReviewOrder(all.filter((item) => item.id !== id))
  writeJsonFile(REVIEWS_FILE, TMP_REVIEWS_FILE, next)

  let mongoSynced = false
  const db = await getMongoDb()
  if (db) {
    try {
      const col = db.collection<AdminReviewItem>('reviews')
      await col.deleteOne({ id })
      mongoSynced = true
    } catch (err) {
      console.warn('[ReviewsCMS] Mongo delete failed:', err)
    }
  }

  revalidateCmsPublicPages()
  return { success: true, mongoSynced }
}

export async function reorderReviewsAsync(
  orderedIds: string[]
): Promise<{ success: boolean; items: AdminReviewItem[]; mongoSynced: boolean }> {
  const all = await getAllReviewsAsync()
  const byId = new Map(all.map((item) => [item.id, item]))
  const reordered: AdminReviewItem[] = []

  for (const id of orderedIds) {
    const found = byId.get(id)
    if (found) {
      reordered.push(found)
      byId.delete(id)
    }
  }
  for (const remaining of byId.values()) {
    reordered.push(remaining)
  }

  const now = new Date().toISOString()
  const normalized = reordered.map((item, idx) => ({ ...item, order: idx, updatedAt: now }))
  writeJsonFile(REVIEWS_FILE, TMP_REVIEWS_FILE, normalized)

  let mongoSynced = false
  const db = await getMongoDb()
  if (db && normalized.length > 0) {
    try {
      const col = db.collection<AdminReviewItem>('reviews')
      await col.bulkWrite(
        normalized.map((item) => ({
          updateOne: { filter: { id: item.id }, update: { $set: { order: item.order, updatedAt: now } } },
        }))
      )
      mongoSynced = true
    } catch (err) {
      console.warn('[ReviewsCMS] Mongo reorder failed:', err)
    }
  }

  revalidateCmsPublicPages()
  return { success: true, items: normalized, mongoSynced }
}
