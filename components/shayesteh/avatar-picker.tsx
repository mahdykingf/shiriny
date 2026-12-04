'use client'

import { useId, useRef, useState } from 'react'
import { Camera, Loader2, Trash2 } from 'lucide-react'
import { AVATAR_ICONS, type MyAvatar } from '@/lib/avatar'
import { fileToUploadBlob } from '@/lib/image'
import { cn } from '@/lib/utils'
import { AvatarIconArt } from './avatar'

/** انتخاب عکس پروفایل: یکی از آیکون‌های اختصاصی سایت، یا آپلود عکس دلخواه (هر فرمتی؛ سرور به WebP تبدیل می‌کند). */
export function AvatarPicker({ avatar, onChange }: { avatar: MyAvatar; onChange: (a: MyAvatar) => void }) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function call(run: () => Promise<Response>) {
    setBusy(true)
    setError('')
    try {
      const res = await run()
      const d = (await res.json().catch(() => ({}))) as { avatar?: MyAvatar; error?: string }
      if (!res.ok) throw new Error(d.error ?? 'ذخیره انجام نشد.')
      onChange(d.avatar ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ذخیره انجام نشد.')
    } finally {
      setBusy(false)
    }
  }

  const pickIcon = (icon: string) => call(() => fetch('/api/me/avatar', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ icon }) }))
  const remove = () => call(() => fetch('/api/me/avatar', { method: 'DELETE' }))
  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const blob = await fileToUploadBlob(file, 1600)
      const form = new FormData()
      form.append('file', blob, 'avatar')
      await call(() => fetch('/api/me/avatar', { method: 'POST', body: form }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'آپلود انجام نشد.')
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="آیکون‌های اختصاصی شایسته" className="grid grid-cols-4 gap-2">
        {AVATAR_ICONS.map((i) => {
          const active = avatar?.kind === 'icon' && avatar.icon === i.id
          return (
            <button
              key={i.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={i.label}
              title={i.label}
              disabled={busy}
              onClick={() => void pickIcon(i.id)}
              className={cn('flex items-center justify-center rounded-2xl p-1.5 transition-transform hover:-translate-y-0.5 disabled:opacity-60', active ? 'ring-2 ring-cocoa' : 'ring-1 ring-border')}
            >
              <AvatarIconArt id={i.id} bg={i.bg} size={44} />
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <label htmlFor={inputId} className={cn('flex cursor-pointer items-center gap-1.5 rounded-full bg-cocoa px-4 py-2 text-xs font-bold text-cream', busy && 'pointer-events-none opacity-60')}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Camera className="size-4" aria-hidden />} آپلود عکس دلخواه
        </label>
        {avatar && (
          <button type="button" disabled={busy} onClick={() => void remove()} className="flex items-center gap-1.5 rounded-full bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive disabled:opacity-60">
            <Trash2 className="size-4" aria-hidden /> حذف
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          void upload(f)
        }}
      />
      <p className="text-[11px] leading-5 text-muted-foreground">هر فرمتی (JPG، PNG، WebP، GIF، AVIF) قابل آپلود است؛ عکس به‌صورت خودکار به WebP باکیفیت تبدیل می‌شود.</p>
      {error && <p role="alert" className="rounded-xl bg-destructive/10 p-2 text-xs font-medium text-destructive">{error}</p>}
    </div>
  )
}
