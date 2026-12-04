'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ImagePlus, Loader2, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import { fileToUploadBlob } from '@/lib/image'
import { cn } from '@/lib/utils'

export type ReferencePhoto = { id: string; previewUrl: string; name: string }

/**
 * آپلود عکس مدل کیک: کلیک یا کشیدن و رها کردن، کوچک‌سازی در مرورگر، ارسال به /api/upload/reference.
 * پیش‌نمایش از blob محلی است (عکس مشتری از سرور عمومی خوانده نمی‌شود).
 */
export function PhotoDropzone({ value, onChange }: { value: ReferencePhoto | null; onChange: (p: ReferencePhoto | null) => void }) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')

  // آزادسازی blob و قطع درخواست در حال انجام هنگام خروج
  useEffect(() => () => abortRef.current?.abort(), [])
  useEffect(() => {
    const url = value?.previewUrl
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [value?.previewUrl])

  const handle = useCallback(
    async (file: File | undefined) => {
      if (!file) return
      setError('')
      setBusy(true)
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      try {
        const blob = await fileToUploadBlob(file)
        const form = new FormData()
        form.append('file', blob, 'reference')
        const res = await fetch('/api/upload/reference', { method: 'POST', body: form, signal: ctrl.signal, cache: 'no-store' })
        const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
        if (!res.ok || !data.id) throw new Error(data.error ?? 'آپلود انجام نشد.')
        onChange({ id: data.id, previewUrl: URL.createObjectURL(blob), name: file.name.slice(0, 60) })
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError(e instanceof Error ? e.message : 'آپلود انجام نشد.')
      } finally {
        setBusy(false)
      }
    },
    [onChange],
  )

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold">عکس مدل مورد نظر (اختیاری)</p>
      {value ? (
        <div className="flex items-center gap-4 rounded-3xl border-2 border-cocoa/30 bg-butter/30 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.previewUrl} alt="پیش‌نمایش عکس مدل انتخاب‌شده" className="size-24 shrink-0 rounded-2xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold" dir="auto">{value.name}</p>
            <p className="text-xs text-muted-foreground">برای قنادمان ارسال شد و همراه سفارش شما دیده می‌شود.</p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => inputRef.current?.click()} className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold">
                <RefreshCw className="size-3.5" aria-hidden /> تغییر
              </button>
              <button type="button" onClick={() => onChange(null)} className="flex items-center gap-1 rounded-full bg-destructive/10 px-3 py-1.5 text-xs font-bold text-destructive">
                <Trash2 className="size-3.5" aria-hidden /> حذف
              </button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            void handle(e.dataTransfer.files?.[0])
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center gap-2 rounded-3xl border-2 border-dashed p-6 text-center transition-colors',
            drag ? 'border-cocoa bg-butter/60' : 'border-border bg-cream hover:border-cocoa/60',
          )}
        >
          {busy ? <Loader2 className="size-8 animate-spin" aria-hidden /> : <ImagePlus className="size-8" aria-hidden />}
          <span className="font-bold">{busy ? 'در حال آماده‌سازی و ارسال…' : 'عکس را اینجا رها کنید یا برای انتخاب بزنید'}</span>
          <span className="text-xs text-muted-foreground">هر عکسی (JPG، PNG، WebP، GIF، AVIF)؛ خودکار به WebP باکیفیت تبدیل می‌شود (حداکثر ۴ مگابایت)</span>
        </label>
      )}
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          void handle(f)
        }}
      />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5 shrink-0" aria-hidden /> عکس فقط برای مغازه قابل مشاهده است و عمومی منتشر نمی‌شود.
      </p>
      {error && <p role="alert" className="rounded-2xl bg-destructive/10 p-2.5 text-xs font-medium text-destructive">{error}</p>}
    </div>
  )
}
