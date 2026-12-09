'use client'

import { useEffect, useState } from 'react'
import {
  MessageSquareQuote,
  Plus,
  Trash2,
  Edit3,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Star,
  CheckCircle2,
  AlertCircle,
  Search,
  RefreshCw,
  X,
  Save,
  Eye,
  EyeOff,
} from 'lucide-react'
import type { AdminReviewItem } from '@/lib/cms-store'

interface ReviewFormState {
  id?: string
  name: string
  quote: string
  role: string
  detail: string
  rating: number
  timeAgo: string
  reviewCount: string
  photoCount: string
  status: 'published' | 'draft'
}

const EMPTY_FORM: ReviewFormState = {
  name: '',
  quote: '',
  role: 'Local Guide',
  detail: 'Gokarna Trip',
  rating: 5,
  timeAgo: 'Recently',
  reviewCount: '',
  photoCount: '',
  status: 'published',
}

export default function AdminReviewsCmsPage() {
  const [reviews, setReviews] = useState<AdminReviewItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all')
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<ReviewFormState>(EMPTY_FORM)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  const fetchReviews = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/reviews')
      const data = await res.json()
      if (data.success && Array.isArray(data.items)) {
        setReviews(data.items)
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to load reviews' })
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Network error' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReviews()
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.quote.trim()) {
      setMessage({ type: 'error', text: 'Reviewer name and review quote are required.' })
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      const url = form.id ? `/api/admin/reviews/${form.id}` : '/api/admin/reviews'
      const method = form.id ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (data.success) {
        setShowForm(false)
        setForm(EMPTY_FORM)
        await fetchReviews()
        setMessage({
          type: 'success',
          text: form.id ? 'Review updated!' : 'Review added!',
        })
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save review' })
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Save error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/reviews/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) {
        setReviews((prev) => prev.filter((r) => r.id !== id))
        setMessage({ type: 'success', text: 'Review deleted.' })
      } else {
        setMessage({ type: 'error', text: data.error || 'Delete failed' })
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Delete error' })
    }
  }

  const handleToggleStatus = async (review: AdminReviewItem) => {
    const nextStatus = review.status === 'published' ? 'draft' : 'published'
    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...review, status: nextStatus }),
      })
      const data = await res.json()
      if (data.success && data.item) {
        setReviews((prev) => prev.map((r) => (r.id === review.id ? data.item : r)))
      }
    } catch {
      setMessage({ type: 'error', text: 'Failed to update review status' })
    }
  }

  const persistOrder = async (nextItems: AdminReviewItem[]) => {
    setReviews(nextItems)
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: nextItems.map((i) => i.id) }),
      })
      const data = await res.json()
      if (data.success && Array.isArray(data.items)) {
        setReviews(data.items)
        setMessage({ type: 'success', text: 'Review order updated!' })
      }
    } catch {
      setMessage({ type: 'error', text: 'Failed to save review order' })
    }
  }

  const moveByIds = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return
    const fromIdx = reviews.findIndex((i) => i.id === sourceId)
    const toIdx = reviews.findIndex((i) => i.id === targetId)
    if (fromIdx < 0 || toIdx < 0) return
    const copy = [...reviews]
    const [moved] = copy.splice(fromIdx, 1)
    copy.splice(toIdx, 0, moved)
    persistOrder(copy)
  }

  const filteredReviews = reviews.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      r.name.toLowerCase().includes(q) ||
      r.quote.toLowerCase().includes(q) ||
      (r.detail || '').toLowerCase().includes(q)
    )
  })

  const publishedCount = reviews.filter((r) => r.status === 'published').length
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + (r.rating ?? 5), 0) / reviews.length).toFixed(1)
      : '5.0'

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <MessageSquareQuote className="text-[#00b4d8]" size={24} />
            <span>Reviews CMS</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage verified traveller reviews shown on the homepage. Drag cards or use arrows to reorder.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchReviews}
            className="p-2.5 rounded-xl bg-[#0b2940] border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_FORM)
              setShowForm(true)
            }}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00b4d8] to-[#0096c7] text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-[#00b4d8]/20 cursor-pointer"
          >
            <Plus size={16} />
            <span>Add Review</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {message && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            message.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
          <button type="button" onClick={() => setMessage(null)} className="text-slate-400 hover:text-white">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#0b2940] border border-slate-800 rounded-2xl p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Total Reviews</div>
          <div className="text-2xl font-black text-white mt-1">{reviews.length}</div>
        </div>
        <div className="bg-[#0b2940] border border-slate-800 rounded-2xl p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Published</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">{publishedCount}</div>
        </div>
        <div className="bg-[#0b2940] border border-slate-800 rounded-2xl p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Drafts</div>
          <div className="text-2xl font-black text-amber-400 mt-1">{reviews.length - publishedCount}</div>
        </div>
        <div className="bg-[#0b2940] border border-slate-800 rounded-2xl p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Avg Rating</div>
          <div className="text-2xl font-black text-amber-400 mt-1">{avgRating} ★</div>
        </div>
      </div>

      {/* Add / Edit Review Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-[#0b2940] border border-[#00b4d8]/40 rounded-2xl p-5 space-y-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              {form.id ? 'Edit Review' : 'Add New Review'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false)
                setForm(EMPTY_FORM)
              }}
              className="text-slate-400 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Traveller Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Aarav Sharma"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Trip / Destination</label>
              <input
                type="text"
                value={form.detail}
                onChange={(e) => setForm((p) => ({ ...p, detail: e.target.value }))}
                placeholder="Gokarna Trip / Coorg Trip / Udaipur Trip"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Badge / Role</label>
              <input
                type="text"
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                placeholder="Local Guide / Solo Traveller"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Star Rating</label>
              <select
                value={form.rating}
                onChange={(e) => setForm((p) => ({ ...p, rating: Number(e.target.value) }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Stars</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Time Ago</label>
              <input
                type="text"
                value={form.timeAgo}
                onChange={(e) => setForm((p) => ({ ...p, timeAgo: e.target.value }))}
                placeholder="2 weeks ago"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({ ...p, status: e.target.value === 'draft' ? 'draft' : 'published' }))
                }
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Review Quote *</label>
            <textarea
              required
              rows={3}
              value={form.quote}
              onChange={(e) => setForm((p) => ({ ...p, quote: e.target.value }))}
              placeholder="Write the verified traveller testimonial..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false)
                setForm(EMPTY_FORM)
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#00b4d8] text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save size={14} />
              <span>{saving ? 'Saving...' : form.id ? 'Update Review' : 'Save Review'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search + Status Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reviewer name, trip, or review text..."
            className="w-full pl-10 pr-4 py-2.5 bg-[#0b2940] border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'draft')}
          className="bg-[#0b2940] border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white"
        >
          <option value="all">All Status</option>
          <option value="published">Published Only</option>
          <option value="draft">Drafts Only</option>
        </select>
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-900 animate-pulse border border-slate-800" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReviews.map((review, idx) => {
            const isDragging = draggedId === review.id
            const isDragOver = dragOverId === review.id && draggedId !== review.id
            const prevItem = idx > 0 ? filteredReviews[idx - 1] : null
            const nextItem = idx < filteredReviews.length - 1 ? filteredReviews[idx + 1] : null

            return (
              <div
                key={review.id}
                draggable
                onDragStart={(e) => {
                  setDraggedId(review.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  if (dragOverId !== review.id) setDragOverId(review.id)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (draggedId && draggedId !== review.id) {
                    moveByIds(draggedId, review.id)
                  }
                  setDraggedId(null)
                  setDragOverId(null)
                }}
                onDragEnd={() => {
                  setDraggedId(null)
                  setDragOverId(null)
                }}
                className={`bg-[#0b2940] rounded-2xl p-4 border transition-all cursor-grab active:cursor-grabbing ${
                  isDragging
                    ? 'opacity-50 border-[#00b4d8]'
                    : isDragOver
                      ? 'border-[#00b4d8] ring-2 ring-[#00b4d8]/40'
                      : 'border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1">
                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 text-[11px] font-bold text-slate-300 border border-slate-800 shrink-0 mt-0.5">
                      <GripVertical size={12} className="text-[#00b4d8]" />
                      <span>#{idx + 1}</span>
                    </div>

                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-white">{review.name}</span>
                        {review.detail && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#00b4d8]/15 text-[#00b4d8] font-semibold">
                            {review.detail}
                          </span>
                        )}
                        <span className="flex items-center gap-0.5 text-amber-400 text-xs">
                          {[...Array(review.rating ?? 5)].map((_, s) => (
                            <Star key={s} size={11} className="fill-amber-400" />
                          ))}
                        </span>
                        {review.timeAgo && (
                          <span className="text-[10px] text-slate-400">· {review.timeAgo}</span>
                        )}
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                            review.status === 'published'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {review.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{review.quote}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      disabled={!prevItem}
                      onClick={() => prevItem && moveByIds(review.id, prevItem.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={!nextItem}
                      onClick={() => nextItem && moveByIds(review.id, nextItem.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(review)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title={review.status === 'published' ? 'Set Draft' : 'Publish'}
                    >
                      {review.status === 'published' ? <Eye size={13} /> : <EyeOff size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForm({
                          id: review.id,
                          name: review.name,
                          quote: review.quote,
                          role: review.role || 'Local Guide',
                          detail: review.detail || '',
                          rating: review.rating ?? 5,
                          timeAgo: review.timeAgo || 'Recently',
                          reviewCount: review.reviewCount || '',
                          photoCount: review.photoCount || '',
                          status: review.status,
                        })
                        setShowForm(true)
                      }}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[#00b4d8] cursor-pointer"
                      title="Edit"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(review.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
