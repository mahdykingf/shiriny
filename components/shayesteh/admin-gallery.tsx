'use client'

import { useCallback, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, Trash2 } from 'lucide-react'
import { fileToUploadBlob } from '@/lib/image'
import { MAX_PRODUCT_IMAGES, addImages, makeCover, moveImage, productImages, removeImage, splitImages } from '@/lib/gallery'
import { toFa } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Product } from '@/lib/types'

/**
 * مدیریت گالری یک محصول: آپلود چندتایی (تبدیل خودکار به WebP روی سرور)، تعیین کاور، تغییر ترتیب و حذف.
 * عکس اول = کاور. هر تغییر فوراً ذخیره می‌شود (onChange با immediate).
 */
export function GalleryManager({ product, onChange }: { product: Product; onChange: (p: Product) => void }) {
  const router = useRouter()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null)
  const [drag, setDrag] = useState(false)
  const [msgs, setMsgs] = useState<string[]>([])
  const images = productImages(product)

  // فهرست جدید ⇒ فیلدهای ذخیره‌شده. فهرست خالی ⇒ image = '' و بدون gallery (محصول «بدون تصویر»)؛ هیچ عکس پیش‌فرضی جایگزین نمی‌شود.
  const commit = useCallback(
    (list: string[]) => {
      const { image, gallery } = splitImages(list)
      onChange({ ...product, image, gallery })
    },
    [onChange, product],
  )

  const upload = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      setMsgs([])
      const room = MAX_PRODUCT_IMAGES - images.length
      const notes: string[] = []
      const queue = files.slice(0, Math.max(0, room))
      if (files.length > queue.length) notes.push(`حداکثر ${toFa(MAX_PRODUCT_IMAGES)} عکس برای هر محصول مجاز است؛ ${toFa(files.length - queue.length)} فایل اضافه نادیده گرفته شد.`)
      const urls: string[] = []
      setBusy({ done: 0, total: queue.length })
      for (const [i, file] of queue.entries()) {
        try {
          const blob = await fileToUploadBlob(file)
          const form = new FormData()
          form.append('file', blob, 'image')
          const res = await fetch('/api/admin/upload/image', { method: 'POST', body: form, cache: 'no-store' })
          if (res.status === 401) {
            router.replace('/admin/login')
            return
          }
          const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
          if (!res.ok || !data.url) throw new Error(data.error ?? 'آپلود انجام نشد.')
          urls.push(data.url)
        } catch (e) {
          notes.push(`«${file.name.slice(0, 40)}»: ${e instanceof Error ? e.message : 'آپلود انجام نشد.'}`)
        }
        setBusy({ done: i + 1, total: queue.length })
      }
      if (urls.length > 0) {
        const r = addImages(images, urls)
        if (r.duplicates > 0) notes.push(`${toFa(r.duplicates)} عکس تکراری بود و دوباره اضافه نشد.`)
        if (r.added > 0) commit(r.list)
      }
      setMsgs(notes)
      setBusy(null)
    },
    [images, commit, router],
  )

  const iconBtn = 'flex size-8 items-center justify-center rounded-full bg-white/95 shadow disabled:opacity-35'

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        {toFa(images.length)} از {toFa(MAX_PRODUCT_IMAGES)} عکس • عکس اول «کاور» است و در کارت محصول دیده می‌شود. همهٔ عکس‌ها خودکار به WebP تبدیل می‌شوند.
        {images.length === 0 && ' این محصول هنوز عکسی ندارد؛ تا وقتی عکسی اضافه نکنید در ویترین «بدون تصویر» نمایش داده می‌شود.'}
      </p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5" aria-label={`عکس‌های ${product.name}`}>
        {images.map((src, i) => (
          <li key={src} className={cn('relative aspect-square overflow-hidden rounded-2xl border-2 bg-white', i === 0 ? 'border-caramel' : 'border-border')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`${product.name} — عکس ${toFa(i + 1)}`} loading="lazy" className="size-full object-contain" />
            {i === 0 && <span className="absolute top-1 start-1 rounded-full bg-cocoa px-2 py-0.5 text-[10px] font-bold text-cream">کاور</span>}
            <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1">
              <div className="flex gap-1">
                <button type="button" className={iconBtn} disabled={i === 0} onClick={() => commit(moveImage(images, i, i - 1))} aria-label={`جلوتر بردن عکس ${toFa(i + 1)}`} title="جلوتر">
                  <ArrowRight className="size-4" aria-hidden />
                </button>
                <button type="button" className={iconBtn} disabled={i === images.length - 1} onClick={() => commit(moveImage(images, i, i + 1))} aria-label={`عقب‌تر بردن عکس ${toFa(i + 1)}`} title="عقب‌تر">
                  <ArrowLeft className="size-4" aria-hidden />
                </button>
              </div>
              <div className="flex gap-1">
                <button type="button" className={iconBtn} disabled={i === 0} onClick={() => commit(makeCover(images, i))} aria-label={`انتخاب عکس ${toFa(i + 1)} به‌عنوان کاور`} title="تعیین به‌عنوان کاور">
                  <Star className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className={cn(iconBtn, 'text-destructive')}
                  onClick={() => commit(removeImage(images, i))}
                  aria-label={`حذف عکس ${toFa(i + 1)}`}
                  title="حذف"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </div>
          </li>
        ))}

        {images.length < MAX_PRODUCT_IMAGES && (
          <li>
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
                void upload(Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/')))
              }}
              className={cn('flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed p-2 text-center text-xs font-bold transition-colors', drag ? 'border-cocoa bg-butter/60' : 'border-border bg-cream hover:border-cocoa/60', busy && 'pointer-events-none opacity-70')}
            >
              {busy ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <ImagePlus className="size-6" aria-hidden />}
              {busy ? `${toFa(busy.done)} از ${toFa(busy.total)}…` : 'افزودن عکس'}
            </label>
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                e.target.value = ''
                void upload(files)
              }}
            />
          </li>
        )}
      </ul>
      {msgs.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-2xl bg-butter/50 p-3 text-xs leading-6">
          {msgs.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
