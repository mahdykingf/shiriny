'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Copy, Dices, Loader2, Pencil, Plus, Power, Trash2 } from 'lucide-react'
import { MoneyInput } from './money-input'
import { JalaliDateInput } from './jalali-date-input'
import { Toman } from '@/components/ui/toman'
import { promoLabel, tehranToday } from '@/lib/promo'
import { normalizeDigits, persianDate, toFa } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PromoCode } from '@/lib/types'

type Api = (url: string, init?: RequestInit) => Promise<Record<string, unknown>>

const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2 text-sm outline-none focus:border-cocoa'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

type Draft = {
  code: string
  kind: 'percent' | 'amount'
  value: number
  minOrder: number
  maxDiscount: number
  maxUses: number
  onePerPhone: boolean
  appliesTo: PromoCode['appliesTo']
  expiresAt: string
  active: boolean
  note: string
}

const EMPTY: Draft = { code: '', kind: 'percent', value: 10, minOrder: 0, maxDiscount: 0, maxUses: 0, onePerPhone: true, appliesTo: 'all', expiresAt: '', active: true, note: '' }

function randomCode() {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return 'SH' + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

function statusOf(p: PromoCode) {
  if (!p.active) return { label: 'غیرفعال', cls: 'bg-muted text-muted-foreground' }
  if (p.expiresAt && tehranToday() > p.expiresAt) return { label: 'منقضی', cls: 'bg-destructive/10 text-destructive' }
  if (p.maxUses > 0 && p.used >= p.maxUses) return { label: 'ظرفیت تمام', cls: 'bg-butter text-cocoa' }
  return { label: 'فعال', cls: 'bg-mint/60 text-cocoa' }
}

const SCOPE: Record<PromoCode['appliesTo'], string> = { all: 'همهٔ سفارش‌ها', standard: 'فقط فروشگاه', custom: 'فقط کیک سفارشی' }

/** تب «کدهای تخفیف» در پنل مدیر */
export function PromoAdmin({ api }: { api: Api }) {
  const [promos, setPromos] = useState<PromoCode[] | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState('')

  const load = useCallback(async () => {
    try {
      const d = (await api('/api/admin/promos')) as { promos: PromoCode[] }
      setPromos(d.promos)
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setMsg({ ok: false, text: 'دریافت فهرست کدها انجام نشد.' })
    }
  }, [api])
  useEffect(() => void load(), [load])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const codeOk = /^[A-Z0-9]{3,20}$/.test(draft.code)

  const preview = useMemo(() => {
    const v = draft.kind === 'percent' ? `${toFa(draft.value)}٪` : null
    return { v, label: promoLabel({ kind: draft.kind, value: draft.value }) }
  }, [draft.kind, draft.value])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!codeOk) return setMsg({ ok: false, text: 'کد باید ۳ تا ۲۰ نویسهٔ لاتین یا عدد باشد.' })
    if (draft.value < 1) return setMsg({ ok: false, text: 'مقدار تخفیف را وارد کنید.' })
    setBusy(true)
    setMsg(null)
    try {
      const r = (await api('/api/admin/promos', { method: 'PUT', body: JSON.stringify({ ...draft, expiresAt: draft.expiresAt || undefined }) })) as { created?: boolean }
      setMsg({ ok: true, text: r.created ? `کد ${draft.code} ساخته شد.` : `کد ${draft.code} به‌روزرسانی شد.` })
      setDraft(EMPTY)
      setEditing(false)
      await load()
    } catch (err) {
      if ((err as Error).message !== 'unauthorized') setMsg({ ok: false, text: 'ذخیره انجام نشد؛ مقادیر را بررسی و دوباره تلاش کنید.' })
    } finally {
      setBusy(false)
    }
  }

  async function toggle(p: PromoCode) {
    try {
      await api('/api/admin/promos', { method: 'PUT', body: JSON.stringify({ ...p, active: !p.active }) })
      await load()
    } catch {
      setMsg({ ok: false, text: 'تغییر وضعیت انجام نشد.' })
    }
  }

  async function remove(p: PromoCode) {
    if (!window.confirm(`کد ${p.code} حذف شود؟ (سفارش‌های قبلی بدون تغییر می‌مانند)`)) return
    try {
      await api('/api/admin/promos', { method: 'DELETE', body: JSON.stringify({ code: p.code }) })
      setPromos((cur) => cur?.filter((x) => x.code !== p.code) ?? null)
    } catch {
      setMsg({ ok: false, text: 'حذف انجام نشد.' })
    }
  }

  function edit(p: PromoCode) {
    setDraft({ code: p.code, kind: p.kind, value: p.value, minOrder: p.minOrder, maxDiscount: p.maxDiscount, maxUses: p.maxUses, onePerPhone: p.onePerPhone, appliesTo: p.appliesTo, expiresAt: p.expiresAt ?? '', active: p.active, note: p.note ?? '' })
    setEditing(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function copy(code: string) {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(code)
      setTimeout(() => setCopied(''), 1400)
    })
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <form onSubmit={save} className="h-fit rounded-3xl bg-white p-5 soft-shadow lg:sticky lg:top-6" noValidate>
        <h3 className="font-display text-xl">{editing ? `ویرایش کد ${draft.code}` : 'ساخت کد تخفیف جدید'}</h3>

        <label className="mt-4 flex flex-col gap-1.5 text-sm font-bold">
          کد تخفیف
          <span className="flex gap-2">
            <input
              className={cn(inputCls, 'field-ltr font-mono text-base uppercase tracking-widest')}
              dir="ltr"
              value={draft.code}
              readOnly={editing}
              maxLength={20}
              placeholder="YALDA1405"
              onChange={(e) => set('code', normalizeDigits(e.target.value).toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              aria-invalid={draft.code !== '' && !codeOk}
            />
            {!editing && (
              <button type="button" onClick={() => set('code', randomCode())} className="flex shrink-0 items-center gap-1 rounded-xl bg-butter px-3 text-xs font-bold" aria-label="تولید کد تصادفی">
                <Dices className="size-4" aria-hidden /> تصادفی
              </button>
            )}
          </span>
        </label>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1 text-sm font-bold" role="radiogroup" aria-label="نوع تخفیف">
          {(['percent', 'amount'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={draft.kind === k} onClick={() => set('kind', k)} className={cn('rounded-xl py-2 transition-colors', draft.kind === k ? 'bg-cocoa text-cream' : 'text-muted-foreground')}>
              {k === 'percent' ? 'درصدی' : 'مبلغ ثابت'}
            </button>
          ))}
        </div>

        <div className="mt-3">
          {draft.kind === 'percent' ? (
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              درصد تخفیف
              <span className="relative block">
                <input
                  className={cn(inputCls, 'field-ltr pe-10')}
                  dir="ltr"
                  inputMode="numeric"
                  value={draft.value || ''}
                  onChange={(e) => set('value', Math.min(100, Math.floor(Number(normalizeDigits(e.target.value).replace(/\D/g, '')) || 0)))}
                />
                <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground">٪</span>
              </span>
            </label>
          ) : (
            <MoneyInput label="مبلغ تخفیف" value={draft.value} onChange={(n) => set('value', n ?? 0)} />
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(draft.kind === 'percent' ? [5, 10, 15, 20, 30] : [50_000, 100_000, 200_000, 500_000]).map((v) => (
              <button key={v} type="button" onClick={() => set('value', v)} className={cn('rounded-full px-3 py-1 text-xs font-bold', draft.value === v ? 'bg-cocoa text-cream' : 'bg-secondary')}>
                {draft.kind === 'percent' ? `${toFa(v)}٪` : toFa(v.toLocaleString('en-US'))}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <MoneyInput label="حداقل مبلغ سفارش (۰ = بدون شرط)" value={draft.minOrder} onChange={(n) => set('minOrder', n ?? 0)} />
          {draft.kind === 'percent' && <MoneyInput label="سقف تخفیف (۰ = بدون سقف)" value={draft.maxDiscount} onChange={(n) => set('maxDiscount', n ?? 0)} />}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">حداقل مبلغ سفارش و سقف تخفیف: ۰ یعنی بدون محدودیت.</p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            حداکثر دفعات استفاده
            <input className={cn(inputCls, 'field-ltr')} dir="ltr" inputMode="numeric" placeholder="۰ = نامحدود" value={draft.maxUses || ''} onChange={(e) => set('maxUses', Math.floor(Number(normalizeDigits(e.target.value).replace(/\D/g, '')) || 0))} />
          </label>
          <div className="flex flex-col gap-1.5 text-sm font-bold">
            آخرین روز اعتبار
            <JalaliDateInput label="آخرین روز اعتبار" placeholder="بدون انقضا" min={tehranToday()} value={draft.expiresAt} onChange={(v) => set('expiresAt', v)} />
          </div>
        </div>

        <label className="mt-3 flex flex-col gap-1.5 text-sm font-bold">
          قابل استفاده برای
          <select className={inputCls} value={draft.appliesTo} onChange={(e) => set('appliesTo', e.target.value as Draft['appliesTo'])}>
            {(Object.keys(SCOPE) as Array<keyof typeof SCOPE>).map((k) => (
              <option key={k} value={k}>{SCOPE[k]}</option>
            ))}
          </select>
        </label>

        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="size-5 accent-[var(--cocoa)]" checked={draft.onePerPhone} onChange={(e) => set('onePerPhone', e.target.checked)} />
          هر شماره موبایل فقط یک‌بار بتواند استفاده کند
        </label>
        <label className="mt-3 flex flex-col gap-1.5 text-sm font-bold">
          یادداشت داخلی (اختیاری)
          <input className={inputCls} value={draft.note} maxLength={120} placeholder="مثلاً: کمپین شب یلدا" onChange={(e) => set('note', e.target.value)} />
        </label>

        <div className="mt-4 rounded-2xl bg-secondary p-3 text-sm" aria-live="polite">
          <strong>{draft.code || '—'}</strong> ⇐ {preview.label}
          {draft.kind === 'percent' && draft.maxDiscount > 0 && <> (حداکثر <Toman value={draft.maxDiscount} />)</>}
        </div>

        {msg && <p role="status" className={cn('mt-3 rounded-xl p-3 text-sm font-medium', msg.ok ? 'bg-mint/50' : 'bg-destructive/10 text-destructive')}>{msg.text}</p>}

        <div className="mt-4 flex gap-2">
          <button type="submit" disabled={busy} className="btn-3d flex flex-1 items-center justify-center gap-2 rounded-full bg-cocoa py-3 font-bold text-cream disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />} {editing ? 'ذخیرهٔ تغییرات' : 'ایجاد کد'}
          </button>
          {editing && (
            <button type="button" onClick={() => { setDraft(EMPTY); setEditing(false); setMsg(null) }} className="rounded-full bg-muted px-4 py-3 text-sm font-bold">انصراف</button>
          )}
        </div>
      </form>

      <section aria-label="فهرست کدهای تخفیف" className="min-w-0">
        {promos === null ? (
          <p className="rounded-3xl bg-white p-8 text-center"><Loader2 className="mx-auto size-6 animate-spin" aria-label="در حال بارگذاری" /></p>
        ) : promos.length === 0 ? (
          <p className="rounded-3xl bg-white p-8 text-center text-muted-foreground">هنوز کدی نساخته‌اید. از فرم کنار، اولین کد تخفیف را بسازید.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {promos.map((p) => {
              const st = statusOf(p)
              return (
                <li key={p.code} className="rounded-3xl bg-white p-4 soft-shadow">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => copy(p.code)} className="flex items-center gap-2 rounded-xl border-2 border-dashed border-cocoa/40 px-3 py-1.5 font-mono text-lg font-bold tracking-widest" dir="ltr" aria-label={`کپی کد ${p.code}`}>
                      {p.code}
                      {copied === p.code ? <Check className="size-4 text-cocoa" aria-hidden /> : <Copy className="size-4 text-muted-foreground" aria-hidden />}
                    </button>
                    <span className={cn('rounded-full px-3 py-1 text-xs font-bold', st.cls)}>{st.label}</span>
                    <span className="font-bold">{promoLabel(p)}</span>
                    <span className="ms-auto flex items-center gap-1">
                      <button type="button" onClick={() => void toggle(p)} className="rounded-full p-2 hover:bg-muted" aria-label={p.active ? `غیرفعال‌کردن ${p.code}` : `فعال‌کردن ${p.code}`} title={p.active ? 'غیرفعال کن' : 'فعال کن'}>
                        <Power className={cn('size-4', p.active ? 'text-cocoa' : 'text-muted-foreground')} />
                      </button>
                      <button type="button" onClick={() => edit(p)} className="rounded-full p-2 hover:bg-muted" aria-label={`ویرایش ${p.code}`}><Pencil className="size-4" /></button>
                      <button type="button" onClick={() => void remove(p)} className="rounded-full p-2 text-destructive hover:bg-destructive/10" aria-label={`حذف ${p.code}`}><Trash2 className="size-4" /></button>
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-4">
                    <div><dt className="inline">استفاده: </dt><dd className="inline font-bold text-foreground">{toFa(p.used)} / {p.maxUses > 0 ? toFa(p.maxUses) : '∞'}</dd></div>
                    <div><dt className="inline">انقضا: </dt><dd className="inline font-bold text-foreground">{p.expiresAt ? persianDate(p.expiresAt + 'T12:00:00Z', { month: 'short', day: 'numeric' }) : 'ندارد'}</dd></div>
                    <div><dt className="inline">حداقل سفارش: </dt><dd className="inline font-bold text-foreground">{p.minOrder > 0 ? <Toman value={p.minOrder} /> : 'ندارد'}</dd></div>
                    <div><dt className="inline">برای: </dt><dd className="inline font-bold text-foreground">{SCOPE[p.appliesTo]}</dd></div>
                  </dl>
                  {(p.note || p.onePerPhone || (p.kind === 'percent' && p.maxDiscount > 0)) && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {p.onePerPhone && 'هر شماره یک‌بار'}
                      {p.kind === 'percent' && p.maxDiscount > 0 && <> · سقف <Toman value={p.maxDiscount} /></>}
                      {p.note && <> · {p.note}</>}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
