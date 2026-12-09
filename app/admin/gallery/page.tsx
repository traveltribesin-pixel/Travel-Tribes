'use client'

import { useEffect, useState } from 'react'
import {
  Images,
  Plus,
  Trash2,
  Edit3,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  Upload,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  X,
  Save,
} from 'lucide-react'
import type { AdminGalleryItem } from '@/lib/cms-store'

const WIDTH_PRESETS = [
  { label: 'Compact (300px)', value: 'w-[280px] sm:w-[340px]' },
  { label: 'Medium (380px)', value: 'w-[340px] sm:w-[420px]' },
  { label: 'Wide (480px)', value: 'w-[400px] sm:w-[500px]' },
]

interface GalleryFormState {
  id?: string
  image: string
  alt: string
  title: string
  location: string
  row: 1 | 2
  widthClass: string
  status: 'published' | 'draft'
}

const EMPTY_FORM: GalleryFormState = {
  image: '',
  alt: '',
  title: '',
  location: '',
  row: 1,
  widthClass: 'w-[340px] sm:w-[420px]',
  status: 'published',
}

export default function AdminGalleryCmsPage() {
  const [items, setItems] = useState<AdminGalleryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [rowFilter, setRowFilter] = useState<'all' | '1' | '2'>('all')
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<GalleryFormState>(EMPTY_FORM)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  const fetchItems = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/gallery')
      const data = await res.json()
      if (data.success && Array.isArray(data.items)) {
        setItems(data.items)
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to load gallery' })
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Network error' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchItems()
  }, [])

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setMessage(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (data.success && data.url) {
        setForm((prev) => ({ ...prev, image: data.url }))
      } else {
        setMessage({ type: 'error', text: data.error || 'Upload failed' })
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Upload error' })
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.image.trim()) {
      setMessage({ type: 'error', text: 'Photo URL or uploaded image is required.' })
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      const url = form.id ? `/api/admin/gallery/${form.id}` : '/api/admin/gallery'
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
        await fetchItems()
        setMessage({
          type: 'success',
          text: form.id ? 'Gallery photo updated!' : 'Gallery photo added!',
        })
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save photo' })
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Save error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/gallery/${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.success) {
        setItems((prev) => prev.filter((i) => i.id !== id))
        setMessage({ type: 'success', text: 'Photo deleted from gallery.' })
      } else {
        setMessage({ type: 'error', text: data.error || 'Delete failed' })
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Delete error' })
    }
  }

  const handleToggleStatus = async (item: AdminGalleryItem) => {
    const nextStatus = item.status === 'published' ? 'draft' : 'published'
    try {
      const res = await fetch(`/api/admin/gallery/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...item, status: nextStatus }),
      })
      const data = await res.json()
      if (data.success && data.item) {
        setItems((prev) => prev.map((i) => (i.id === item.id ? data.item : i)))
      }
    } catch {
      setMessage({ type: 'error', text: 'Failed to update visibility' })
    }
  }

  const persistOrder = async (nextItems: AdminGalleryItem[]) => {
    setItems(nextItems)
    try {
      const res = await fetch('/api/admin/gallery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: nextItems.map((i) => i.id) }),
      })
      const data = await res.json()
      if (data.success && Array.isArray(data.items)) {
        setItems(data.items)
        setMessage({ type: 'success', text: 'Gallery sequence updated!' })
      }
    } catch {
      setMessage({ type: 'error', text: 'Failed to save sequence' })
    }
  }

  const moveByIds = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return
    const fromIdx = items.findIndex((i) => i.id === sourceId)
    const toIdx = items.findIndex((i) => i.id === targetId)
    if (fromIdx < 0 || toIdx < 0) return
    const copy = [...items]
    const [moved] = copy.splice(fromIdx, 1)
    copy.splice(toIdx, 0, moved)
    persistOrder(copy)
  }

  const filteredItems = items.filter((item) => {
    if (rowFilter === '1') return item.row === 1
    if (rowFilter === '2') return item.row === 2
    return true
  })

  const publishedCount = items.filter((i) => i.status === 'published').length
  const row1Count = items.filter((i) => i.row === 1).length
  const row2Count = items.filter((i) => i.row === 2).length

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <Images className="text-[#00b4d8]" size={24} />
            <span>Gallery CMS</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage homepage &quot;Postcards from the Tribe&quot; marquee photos. Drag cards or use arrows to reorder.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchItems}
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
            <span>Add Gallery Photo</span>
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

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#0b2940] border border-slate-800 rounded-2xl p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Total Photos</div>
          <div className="text-2xl font-black text-white mt-1">{items.length}</div>
        </div>
        <div className="bg-[#0b2940] border border-slate-800 rounded-2xl p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Published</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">{publishedCount}</div>
        </div>
        <div className="bg-[#0b2940] border border-slate-800 rounded-2xl p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Top Row (Row 1)</div>
          <div className="text-2xl font-black text-[#00b4d8] mt-1">{row1Count}</div>
        </div>
        <div className="bg-[#0b2940] border border-slate-800 rounded-2xl p-4">
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Bottom Row (Row 2)</div>
          <div className="text-2xl font-black text-violet-400 mt-1">{row2Count}</div>
        </div>
      </div>

      {/* Add / Edit Modal Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-[#0b2940] border border-[#00b4d8]/40 rounded-2xl p-5 space-y-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">
              {form.id ? 'Edit Gallery Photo' : 'Add New Gallery Photo'}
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                Photo URL or Upload *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={form.image}
                  onChange={(e) => setForm((p) => ({ ...p, image: e.target.value }))}
                  placeholder="/image/Gokarna/IMG_4170.JPG"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
                <label className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer shrink-0">
                  <Upload size={14} />
                  <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                  <input type="file" accept="image/*" onChange={handleUploadFile} className="hidden" />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                Alt Text / Caption *
              </label>
              <input
                type="text"
                required
                value={form.alt}
                onChange={(e) => setForm((p) => ({ ...p, alt: e.target.value, title: e.target.value }))}
                placeholder="Travel Tribes Gokarna Sunset"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Location (Optional)</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="Gokarna, Karnataka"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Slider Row</label>
                <select
                  value={form.row}
                  onChange={(e) => setForm((p) => ({ ...p, row: Number(e.target.value) === 2 ? 2 : 1 }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  <option value={1}>Row 1 (Top)</option>
                  <option value={2}>Row 2 (Bottom)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Card Width</label>
                <select
                  value={form.widthClass}
                  onChange={(e) => setForm((p) => ({ ...p, widthClass: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  {WIDTH_PRESETS.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">Status</label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, status: e.target.value === 'draft' ? 'draft' : 'published' }))
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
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
              <span>{saving ? 'Saving...' : form.id ? 'Update Photo' : 'Save Photo'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Row Filter Tabs */}
      <div className="flex items-center gap-2">
        {[
          { key: 'all', label: `All (${items.length})` },
          { key: '1', label: `Row 1 (${row1Count})` },
          { key: '2', label: `Row 2 (${row2Count})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setRowFilter(tab.key as 'all' | '1' | '2')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              rowFilter === tab.key
                ? 'bg-[#00b4d8] text-slate-950'
                : 'bg-[#0b2940] text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Gallery Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-slate-900 animate-pulse border border-slate-800" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredItems.map((item, idx) => {
            const isDragging = draggedId === item.id
            const isDragOver = dragOverId === item.id && draggedId !== item.id
            const prevItem = idx > 0 ? filteredItems[idx - 1] : null
            const nextItem = idx < filteredItems.length - 1 ? filteredItems[idx + 1] : null

            return (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => {
                  setDraggedId(item.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  if (dragOverId !== item.id) setDragOverId(item.id)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (draggedId && draggedId !== item.id) {
                    moveByIds(draggedId, item.id)
                  }
                  setDraggedId(null)
                  setDragOverId(null)
                }}
                onDragEnd={() => {
                  setDraggedId(null)
                  setDragOverId(null)
                }}
                className={`bg-[#0b2940] rounded-2xl overflow-hidden border transition-all cursor-grab active:cursor-grabbing ${
                  isDragging
                    ? 'opacity-50 scale-[0.98] border-[#00b4d8]'
                    : isDragOver
                      ? 'border-[#00b4d8] ring-2 ring-[#00b4d8]/50 scale-[1.02]'
                      : 'border-slate-800'
                }`}
              >
                <div className="relative h-40 bg-slate-900">
                  <img
                    src={item.image}
                    alt={item.alt}
                    draggable={false}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                  <div className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/75 text-[10px] font-bold text-white border border-white/10">
                    <GripVertical size={11} className="text-[#00b4d8]" />
                    <span>#{idx + 1} · Row {item.row}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(item)}
                    className={`absolute top-2 right-2 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase cursor-pointer ${
                      item.status === 'published'
                        ? 'bg-emerald-500/90 text-slate-950'
                        : 'bg-amber-500/90 text-slate-950'
                    }`}
                  >
                    {item.status}
                  </button>
                </div>

                <div className="p-3 space-y-2.5">
                  <div>
                    <div className="text-xs font-bold text-white truncate">{item.alt || item.title}</div>
                    <div className="text-[10px] text-slate-400 truncate">{item.location || item.image}</div>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!prevItem}
                        onClick={() => prevItem && moveByIds(item.id, prevItem.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 cursor-pointer"
                        title="Move left"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={!nextItem}
                        onClick={() => nextItem && moveByIds(item.id, nextItem.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 cursor-pointer"
                        title="Move right"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        title={item.status === 'published' ? 'Set Draft' : 'Publish'}
                      >
                        {item.status === 'published' ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForm({
                            id: item.id,
                            image: item.image,
                            alt: item.alt,
                            title: item.title,
                            location: item.location,
                            row: item.row,
                            widthClass: item.widthClass || 'w-[340px] sm:w-[420px]',
                            status: item.status,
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
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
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
