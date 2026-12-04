'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react'
import { cleanPassword } from '@/lib/clean-password'
import { persianDate, toFa } from '@/lib/format'
import { PERMISSIONS, ROLE_PRESETS, roleLabel, type Permission } from '@/lib/permissions'
import { cn } from '@/lib/utils'

type Api = (url: string, init?: RequestInit) => Promise<Record<string, unknown>>
type Staff = {
  id: string
  username: string
  displayName: string
  role: string
  roleLabel: string
  permissions: Permission[]
  active: boolean
  note: string
  createdBy: string
  createdAt: string
  lastLoginAt: string | null
}
type Log = { id: number; at: string; actor: string; kind: string; action: string; target: string; detail: string; ip: string }

const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2 text-sm outline-none focus:border-cocoa'
const ACTION_LABEL: Record<string, string> = {
  login: 'ورود',
  login_failed: 'ورود ناموفق',
  password_change: 'تغییر رمز',
  order_status: 'تغییر وضعیت سفارش',
  order_settle: 'تسویه سفارش',
  order_reject: 'رد سفارش و بازگشت وجه',
  wallet_add: 'افزایش کیف پول',
  wallet_deduct: 'کاهش کیف پول',
  product_save: 'ذخیرهٔ محصول',
  product_delete: 'حذف محصول',
  option_save: 'ذخیرهٔ گزینهٔ استودیو',
  option_delete: 'حذف گزینهٔ استودیو',
  user_view: 'مشاهدهٔ پروندهٔ مالی کاربر',
  staff_create: 'ساخت حساب همکار',
  staff_update: 'ویرایش حساب همکار',
  staff_delete: 'حذف حساب همکار',
}
const DANGER = new Set(['login_failed', 'order_reject', 'wallet_deduct', 'product_delete', 'option_delete', 'staff_delete'])

const msgOf = (e: unknown) => {
  const m = e instanceof Error ? e.message : ''
  const i = m.indexOf(': ')
  return m.startsWith('HTTP') && i > 0 ? m.slice(i + 2) : 'عملیات انجام نشد؛ دوباره تلاش کنید.'
}
function randomPassword() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const buf = new Uint32Array(12)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => A[n % A.length]).join('')
}

type Draft = { id?: string; username: string; displayName: string; role: string; roleLabel: string; permissions: Permission[]; note: string; active: boolean; password: string }
const emptyDraft = (): Draft => ({ username: '', displayName: '', role: 'support', roleLabel: '', permissions: [...(ROLE_PRESETS.find((r) => r.id === 'support')?.perms ?? [])], note: '', active: true, password: '' })

/** تب «همکاران و نظارت» (فقط مالک): ساخت/ویرایش حساب همکار با نقش و دسترسی‌های قابل‌تغییر + گزارش فعالیت‌ها. */
export function AdminStaff({ api }: { api: Api }) {
  const [staff, setStaff] = useState<Staff[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null)
  const [showPw, setShowPw] = useState(true)
  const [copied, setCopied] = useState(false)
  const [log, setLog] = useState<Log[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [actor, setActor] = useState('')
  const [logBusy, setLogBusy] = useState(false)

  const loadStaff = useCallback(async () => {
    try {
      setStaff(((await api('/api/admin/staff')) as { staff: Staff[] }).staff)
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setMsg({ ok: false, text: msgOf(e) })
    }
  }, [api])

  const loadLog = useCallback(
    async (more = false) => {
      setLogBusy(true)
      try {
        const qs = new URLSearchParams()
        if (actor) qs.set('actor', actor)
        if (more && log.length > 0) qs.set('before', String(log[log.length - 1].id))
        const d = (await api(`/api/admin/audit?${qs}`)) as { log: Log[]; hasMore: boolean }
        setLog((cur) => (more ? [...cur, ...d.log] : d.log))
        setHasMore(d.hasMore)
      } catch (e) {
        if ((e as Error).message !== 'unauthorized') setMsg({ ok: false, text: msgOf(e) })
      } finally {
        setLogBusy(false)
      }
    },
    [api, actor, log],
  )

  useEffect(() => {
    void loadStaff()
  }, [loadStaff])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void loadLog(false), [actor])

  const togglePerm = (p: Permission) => setDraft((d) => (d ? { ...d, role: ROLE_PRESETS.some((r) => r.id === d.role && r.id !== 'custom') ? d.role : 'custom', permissions: d.permissions.includes(p) ? d.permissions.filter((x) => x !== p) : [...d.permissions, p] } : d))

  // فقط خودِ رمز (بدون فاصله/خط جدید) کپی می‌شود
  async function copyPassword(pw: string) {
    try {
      await navigator.clipboard.writeText(cleanPassword(pw))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* کپی نشد؛ کاربر می‌تواند رمز را انتخاب و دستی کپی کند */
    }
  }

  async function save() {
    if (!draft || busy) return
    setBusy(true)
    setMsg(null)
    try {
      if (draft.id) {
        await api('/api/admin/staff', {
          method: 'PUT',
          body: JSON.stringify({ id: draft.id, displayName: draft.displayName, role: draft.role, roleLabel: draft.roleLabel, permissions: draft.permissions, note: draft.note, active: draft.active, password: cleanPassword(draft.password) || undefined }),
        })
        if (draft.password.trim()) setCreated({ username: draft.username, password: cleanPassword(draft.password) })
      } else {
        const password = cleanPassword(draft.password)
        await api('/api/admin/staff', { method: 'POST', body: JSON.stringify({ ...draft, password }) })
        setCreated({ username: draft.username, password })
      }
      setDraft(null)
      setMsg({ ok: true, text: 'ذخیره شد.' })
      await Promise.all([loadStaff(), loadLog(false)])
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setMsg({ ok: false, text: msgOf(e) })
    } finally {
      setBusy(false)
    }
  }

  async function remove(s: Staff) {
    if (!window.confirm(`حساب «${s.displayName}» (${s.username}) برای همیشه حذف شود؟ (برای توقف موقت، به‌جای حذف آن را غیرفعال کنید.)`)) return
    try {
      await api(`/api/admin/staff?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' })
      await Promise.all([loadStaff(), loadLog(false)])
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setMsg({ ok: false, text: msgOf(e) })
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-3xl bg-white p-5 soft-shadow" aria-label="همکاران">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-2xl"><ShieldCheck className="size-5" aria-hidden /> حساب همکاران</h2>
          <button type="button" onClick={() => { setDraft(emptyDraft()); setCreated(null); setMsg(null) }} className="flex items-center gap-2 rounded-full bg-cocoa px-4 py-2 text-sm font-bold text-cream">
            <Plus className="size-4" aria-hidden /> حساب جدید
          </button>
        </div>
        <p className="mt-2 text-xs leading-6 text-muted-foreground">
          هر همکار با نام کاربری و رمز خودش وارد همین پنل می‌شود و فقط بخش‌هایی را می‌بیند که دسترسی دارد. تغییر دسترسی یا غیرفعال‌کردن، همان لحظه روی نشست‌های باز هم اثر می‌گذارد.
          ساخت همکار، این تب و گزارش فعالیت‌ها فقط برای مالک است (برای جلوگیری از ارتقای دسترسی).
        </p>

        {msg && <p role={msg.ok ? 'status' : 'alert'} className={cn('mt-3 rounded-2xl p-3 text-sm font-medium', msg.ok ? 'bg-mint/50' : 'bg-destructive/10 text-destructive')}>{msg.text}</p>}
        {created && (
          <div role="status" className="mt-3 rounded-2xl border-2 border-dashed border-cocoa/40 bg-butter/40 p-3 text-sm">
            <p className="font-bold">رمز «{created.username}» را همین حالا برای همکار بفرستید؛ بعداً قابل مشاهده نیست (فقط می‌توانید رمز جدید بگذارید):</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="select-all rounded-lg bg-white px-2 py-1 font-mono text-lg tracking-wider" dir="ltr">{created.password}</code>
              <button type="button" onClick={() => void copyPassword(created.password)} className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold" aria-label="کپی رمز">
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copied ? 'کپی شد' : 'کپی رمز'}
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted">
              <tr><th className="p-2 text-start">همکار</th><th className="p-2 text-start">نقش</th><th className="p-2 text-start">دسترسی‌ها</th><th className="p-2 text-start">آخرین ورود</th><th className="p-2 text-start">وضعیت</th><th className="p-2"><span className="sr-only">عملیات</span></th></tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.id} className={cn('border-t border-border', !s.active && 'opacity-60')}>
                  <td className="p-2"><span className="font-bold">{s.displayName}</span><bdi className="block text-xs text-muted-foreground" dir="ltr">{s.username}</bdi></td>
                  <td className="p-2"><span className="rounded-full bg-butter px-2 py-0.5 text-xs font-bold">{roleLabel(s.role, s.roleLabel)}</span></td>
                  <td className="max-w-64 p-2 text-xs text-muted-foreground">{s.permissions.length === 0 ? 'بدون دسترسی' : s.permissions.map((p) => PERMISSIONS.find((x) => x.id === p)?.label).join('، ')}</td>
                  <td className="p-2 text-xs">{s.lastLoginAt ? persianDate(s.lastLoginAt, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'هنوز وارد نشده'}</td>
                  <td className="p-2 text-xs">{s.active ? <span className="rounded-full bg-mint px-2 py-0.5 font-bold">فعال</span> : <span className="rounded-full bg-muted px-2 py-0.5 font-bold">غیرفعال</span>}</td>
                  <td className="whitespace-nowrap p-2">
                    <button type="button" onClick={() => { setDraft({ id: s.id, username: s.username, displayName: s.displayName, role: s.role, roleLabel: s.roleLabel, permissions: s.permissions, note: s.note, active: s.active, password: '' }); setCreated(null); setMsg(null) }} className="rounded-full p-2 hover:bg-muted" aria-label={`ویرایش ${s.displayName}`}><Pencil className="size-4" /></button>
                    <button type="button" onClick={() => void remove(s)} className="rounded-full p-2 text-destructive hover:bg-destructive/10" aria-label={`حذف ${s.displayName}`}><Trash2 className="size-4" /></button>
                  </td>
                </tr>
              ))}
              {staff.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">هنوز همکاری ساخته نشده است.</td></tr>}
            </tbody>
          </table>
        </div>

        {draft && (
          <div role="group" aria-label={draft.id ? 'ویرایش حساب' : 'حساب جدید'} className="mt-5 rounded-3xl border-2 border-cocoa/20 bg-cream p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{draft.id ? `ویرایش ${draft.username}` : 'حساب همکار جدید'}</h3>
              <button type="button" onClick={() => setDraft(null)} aria-label="بستن" className="rounded-full p-1.5 hover:bg-white"><X className="size-4" /></button>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-bold">نام نمایشی
                <input className={inputCls} value={draft.displayName} maxLength={40} onChange={(e) => setDraft({ ...draft, displayName: e.target.value })} />
              </label>
              <label className="grid gap-1 text-xs font-bold">نام کاربری ورود (انگلیسی)
                <input className={inputCls} dir="ltr" value={draft.username} maxLength={32} disabled={Boolean(draft.id)} autoComplete="off" onChange={(e) => setDraft({ ...draft, username: e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, '') })} />
              </label>
              <label className="grid gap-1 text-xs font-bold">نقش
                <select className={inputCls} value={draft.role} onChange={(e) => {
                  const preset = ROLE_PRESETS.find((r) => r.id === e.target.value)
                  setDraft({ ...draft, role: e.target.value, permissions: preset && preset.id !== 'custom' ? [...preset.perms] : draft.permissions })
                }}>
                  {ROLE_PRESETS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
              {draft.role === 'custom' && (
                <label className="grid gap-1 text-xs font-bold">عنوان نقش (دلخواه)
                  <input className={inputCls} value={draft.roleLabel} maxLength={30} placeholder="مثلاً: مسئول بسته‌بندی" onChange={(e) => setDraft({ ...draft, roleLabel: e.target.value })} />
                </label>
              )}
              <label className="grid gap-1 text-xs font-bold sm:col-span-2">{draft.id ? 'رمز جدید (فقط برای بازنشانی؛ خالی = بدون تغییر)' : 'رمز عبور (حداقل ۸ نویسه)'}
                <span className="flex gap-2">
                  <input className={cn(inputCls, 'font-mono')} dir="ltr" type={showPw ? 'text' : 'password'} autoComplete="new-password" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} onBlur={() => setDraft((d) => (d ? { ...d, password: cleanPassword(d.password) } : d))} />
                  <button type="button" onClick={() => setShowPw((v) => !v)} className="rounded-xl bg-white px-3" aria-label={showPw ? 'پنهان‌کردن رمز' : 'نمایش رمز'}>{showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
                  <button type="button" onClick={() => { setDraft({ ...draft, password: randomPassword() }); setShowPw(true) }} className="flex items-center gap-1 whitespace-nowrap rounded-xl bg-butter px-3 text-xs"><KeyRound className="size-4" aria-hidden /> ساخت رمز</button>
                </span>
              </label>
              <label className="grid gap-1 text-xs font-bold sm:col-span-2">یادداشت مالک (برای خودتان)
                <input className={inputCls} value={draft.note} maxLength={200} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
              </label>
            </div>

            <fieldset className="mt-4">
              <legend className="text-xs font-bold">دسترسی‌ها (بعد از انتخاب نقش، هر تیک را می‌توانید تغییر دهید)</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {PERMISSIONS.map((p) => (
                  <label key={p.id} className={cn('flex cursor-pointer items-start gap-2 rounded-2xl p-2.5 text-sm ring-1 ring-black/5', draft.permissions.includes(p.id) ? 'bg-mint/50' : 'bg-white')}>
                    <input type="checkbox" className="mt-1 size-4 accent-[var(--cocoa)]" checked={draft.permissions.includes(p.id)} onChange={() => togglePerm(p.id)} />
                    <span><span className="font-bold">{p.label}</span><span className="block text-[11px] leading-5 text-muted-foreground">{p.hint}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>

            {draft.id && (
              <label className="mt-3 flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" className="size-4 accent-[var(--cocoa)]" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> حساب فعال است (غیرفعال ⇒ ورود و نشست‌های باز همان لحظه بسته می‌شود)
              </label>
            )}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => void save()} disabled={busy || draft.displayName.trim().length < 2 || (!draft.id && (draft.username.length < 3 || cleanPassword(draft.password).length < 8))} className="flex items-center gap-2 rounded-full bg-cocoa px-6 py-2.5 text-sm font-bold text-cream disabled:opacity-50">
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} ذخیره
              </button>
              <button type="button" onClick={() => setDraft(null)} className="rounded-full bg-white px-6 py-2.5 text-sm font-bold">انصراف</button>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-3xl bg-white p-5 soft-shadow" aria-label="گزارش فعالیت‌ها">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">نظارت: گزارش فعالیت‌ها</h2>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="audit-actor">فیلتر بر اساس همکار</label>
            <select id="audit-actor" className="rounded-xl border-2 border-border bg-white px-3 py-1.5 text-sm" value={actor} onChange={(e) => setActor(e.target.value)}>
              <option value="">همهٔ همکاران</option>
              {staff.map((s) => <option key={s.id} value={s.username}>{s.displayName} ({s.username})</option>)}
            </select>
            <button type="button" onClick={() => void loadLog(false)} className="rounded-full bg-muted p-2" aria-label="تازه‌سازی"><RefreshCw className={cn('size-4', logBusy && 'animate-spin')} /></button>
          </div>
        </div>
        <div className="mt-3 max-h-[28rem] overflow-auto rounded-2xl ring-1 ring-black/5">
          <table className="w-full min-w-[720px] text-xs">
            <thead><tr>{['زمان', 'چه کسی', 'چه کاری', 'مورد', 'جزئیات'].map((h) => <th key={h} className="sticky top-0 bg-muted px-2 py-1.5 text-start font-bold">{h}</th>)}</tr></thead>
            <tbody>
              {log.map((l) => (
                <tr key={l.id} className={cn('border-t border-border', DANGER.has(l.action) && 'bg-butter/40')}>
                  <td className="whitespace-nowrap px-2 py-1.5">{persianDate(l.at, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 font-bold" dir="ltr">{l.actor}{l.kind === 'owner' && ' ★'}</td>
                  <td className="whitespace-nowrap px-2 py-1.5">{ACTION_LABEL[l.action] ?? l.action}</td>
                  <td className="whitespace-nowrap px-2 py-1.5" dir="ltr">{l.target}</td>
                  <td className="px-2 py-1.5 text-muted-foreground">{l.detail}{l.ip && <span className="ms-2 opacity-60" dir="ltr">[{l.ip}]</span>}</td>
                </tr>
              ))}
              {log.length === 0 && !logBusy && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">فعالیتی ثبت نشده است.</td></tr>}
            </tbody>
          </table>
        </div>
        {hasMore && (
          <button type="button" onClick={() => void loadLog(true)} disabled={logBusy} className="mx-auto mt-3 flex items-center gap-2 rounded-full border-2 border-cocoa px-5 py-2 text-sm font-bold disabled:opacity-60">
            {logBusy && <Loader2 className="size-4 animate-spin" aria-hidden />} نمایش قدیمی‌تر
          </button>
        )}
        <p className="mt-3 text-[11px] leading-6 text-muted-foreground">
          ثبت می‌شود: ورود (موفق و ناموفق)، تغییر وضعیت/تسویه/رد سفارش، تغییر کیف پول، ذخیره و حذف محصول، باز کردن پروندهٔ مالی کاربر و مدیریت همکاران ({toFa(180)} روز اخیر نگه‌داری می‌شود).
          ★ یعنی مالک. ردیف‌های زردرنگ عملیات حساس‌اند.
        </p>
      </section>
    </div>
  )
}

/** تغییر رمز توسط خود همکار */
export function PasswordDialog({ api, onClose }: { api: Api; onClose: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  async function submit() {
    setBusy(true)
    setMsg(null)
    try {
      await api('/api/admin/password', { method: 'POST', body: JSON.stringify({ current, next }) })
      setMsg({ ok: true, text: 'رمز تغییر کرد.' })
      setCurrent('')
      setNext('')
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setMsg({ ok: false, text: msgOf(e) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div role="dialog" aria-label="تغییر رمز" className="mb-4 rounded-3xl bg-white p-4 soft-shadow">
      <div className="flex items-center justify-between"><h3 className="font-bold">تغییر رمز عبور</h3><button type="button" onClick={onClose} aria-label="بستن" className="rounded-full p-1.5 hover:bg-muted"><X className="size-4" /></button></div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input className={inputCls} type="password" autoComplete="current-password" placeholder="رمز فعلی" aria-label="رمز فعلی" dir="ltr" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <input className={inputCls} type="password" autoComplete="new-password" placeholder="رمز جدید (حداقل ۸ نویسه)" aria-label="رمز جدید" dir="ltr" value={next} onChange={(e) => setNext(e.target.value)} />
      </div>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={cn('mt-2 text-xs font-bold', msg.ok ? 'text-green-700' : 'text-destructive')}>{msg.text}</p>}
      <button type="button" onClick={() => void submit()} disabled={busy || !current || next.length < 8} className="mt-3 flex items-center gap-2 rounded-full bg-cocoa px-5 py-2 text-sm font-bold text-cream disabled:opacity-50">
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} ثبت رمز جدید
      </button>
    </div>
  )
}
