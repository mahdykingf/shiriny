'use client'

import { useId, useRef, useState } from 'react'
import { ImagePlus, Trash2, Upload } from 'lucide-react'
import { fileToDataUrl, isSafeImageUrl } from '@/lib/image'
import { cn } from '@/lib/utils'

type Props = {
  value: string
  onChange: (url: string) => void
  label: string
  compact?: boolean
  /** تصاویر شفاف (PNG) را حفظ کند، مثل تاپینگ‌ها */
  fallback?: string
}

/** آپلود فایل (کوچک‌سازی خودکار) یا وارد کردن لینک تصویر */
export function ImagePicker({ value, onChange, label, compact = false }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const urlId = useId()
  const [error, setError] = useState('')
  const [urlDraft, setUrlDraft] = useState('')
  const [busy, setBusy] = useState(false)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      onChange(await fileToDataUrl(file, compact ? 500 : 800))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بارگذاری ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  function applyUrl() {
    const u = urlDraft.trim()
    if (!u) return
    if (!isSafeImageUrl(u)) return setError('لینک تصویر باید با http:// یا https:// یا / شروع شود.')
    onChange(u)
    setUrlDraft('')
    setError('')
  }

  return (
    <div className={cn('flex gap-2', compact ? 'items-center' : 'flex-col')}>
      <div className="flex items-center gap-2">
        <span className={cn('relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-border bg-muted', compact ? 'size-10' : 'size-16')}>
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={label} className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="size-5 text-muted-foreground" aria-hidden />
          )}
        </span>
        <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={onFile} aria-label={`آپلود ${label}`} tabIndex={-1} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="flex items-center gap-1 rounded-full bg-butter px-3 py-1.5 text-xs font-bold disabled:opacity-60">
          <Upload className="size-3.5" aria-hidden /> {busy ? 'در حال بارگذاری…' : compact ? 'عکس' : 'آپلود عکس'}
        </button>
        {value && (
          <button type="button" onClick={() => onChange('')} className="rounded-full p-1.5 text-destructive hover:bg-destructive/10" aria-label={`حذف ${label}`}>
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
      {!compact && (
        <div className="flex gap-2">
          <input
            id={urlId}
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                applyUrl()
              }
            }}
            placeholder="یا لینک تصویر: https://…"
            aria-label={`لینک ${label}`}
            dir="ltr"
            className="min-w-0 flex-1 rounded-xl border-2 border-border bg-white px-3 py-2 text-xs outline-none focus:border-cocoa"
          />
          <button type="button" onClick={applyUrl} className="rounded-full bg-muted px-3 py-1.5 text-xs font-bold">ثبت لینک</button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
