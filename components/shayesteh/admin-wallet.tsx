'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Loader2, MinusCircle, PlusCircle, Search, Wallet } from 'lucide-react'
import { persianDate } from '@/lib/format'
import { REASON_LABEL } from '@/lib/wallet-labels'
import { cn } from '@/lib/utils'
import { Toman } from '@/components/ui/toman'
import { MoneyInput } from './money-input'

type Api = (url: string, init?: RequestInit) => Promise<Record<string, unknown>>
type Row = { phone: string; name: string; registered: boolean; balance: number }
type Ledger = { id: number; delta: number; reason: string; note: string; balanceAfter: number; createdAt: string }

const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2 text-sm outline-none focus:border-cocoa'
const msgOf = (e: unknown) => {
  const m = e instanceof Error ? e.message : ''
  const i = m.indexOf(': ')
  return m.startsWith('HTTP') && i > 0 ? m.slice(i + 2) : 'عملیات انجام نشد؛ دوباره تلاش کنید.'
}

/** تب «کیف پول» پنل مدیر: جست‌وجوی مشتری، دیدن موجودی و تراکنش‌ها، و افزایش/کاهش دستی (همه در دفتر ثبت می‌شود). */
export function AdminWallet({ api, canAdjust = true }: { api: Api; canAdjust?: boolean }) {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Row | null>(null)
  const [ledger, setLedger] = useState<Ledger[]>([])
  const [amount, setAmount] = useState<number | undefined>(undefined)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const seq = useRef(0)

  const search = useCallback(
    async (text: string) => {
      const mine = ++seq.current
      setLoading(true)
      try {
        const data = (await api(`/api/admin/wallet?${new URLSearchParams({ q: text })}`)) as { customers: Row[]; totalBalance: number }
        if (mine !== seq.current) return
        setRows(data.customers)
        setTotal(data.totalBalance)
      } catch (e) {
        if (mine === seq.current && (e as Error).message !== 'unauthorized') setMsg({ ok: false, text: 'دریافت فهرست مشتریان انجام نشد.' })
      } finally {
        if (mine === seq.current) setLoading(false)
      }
    },
    [api],
  )

  useEffect(() => {
    const t = setTimeout(() => void search(q), q ? 300 : 0)
    return () => clearTimeout(t)
  }, [q, search])

  async function open(row: Row) {
    setSelected(row)
    setMsg(null)
    setAmount(undefined)
    setNote('')
    try {
      const d = (await api(`/api/admin/wallet?${new URLSearchParams({ phone: row.phone })}`)) as { balance: number; ledger: Ledger[] }
      setSelected({ ...row, balance: d.balance })
      setLedger(d.ledger)
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setMsg({ ok: false, text: 'دریافت تراکنش‌ها انجام نشد.' })
    }
  }

  async function adjust(op: 'add' | 'deduct') {
    if (!selected || !amount || amount <= 0 || busy) return
    const label = op === 'add' ? 'افزایش' : 'کاهش'
    if (!window.confirm(`${label} ${amount.toLocaleString('fa-IR')} تومان برای ${selected.name} (${selected.phone}) ثبت شود؟`)) return
    setBusy(true)
    setMsg(null)
    try {
      const d = (await api('/api/admin/wallet', { method: 'POST', body: JSON.stringify({ phone: selected.phone, op, amount, note }) })) as { balance: number; ledger: Ledger[] }
      setSelected({ ...selected, balance: d.balance })
      setLedger(d.ledger)
      setRows((cur) => cur.map((r) => (r.phone === selected.phone ? { ...r, balance: d.balance } : r)))
      setAmount(undefined)
      setNote('')
      setMsg({ ok: true, text: op === 'add' ? 'موجودی افزایش یافت.' : 'موجودی کاهش یافت.' })
      void search(q)
    } catch (e) {
      if ((e as Error).message !== 'unauthorized') setMsg({ ok: false, text: msgOf(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
      <section className="rounded-3xl bg-white p-5 soft-shadow" aria-label="مشتریان">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-2xl"><Wallet className="size-5" aria-hidden /> کیف پول مشتریان</h2>
          <p className="text-xs text-muted-foreground">جمع موجودی‌ها: <Toman value={total} /></p>
        </div>
        <label className="relative mt-3 block">
          <span className="sr-only">جست‌وجوی مشتری</span>
          <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input className={cn(inputCls, 'ps-9')} placeholder="شماره موبایل یا نام" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <ul className="mt-3 max-h-[28rem] divide-y divide-border overflow-y-auto">
          {loading && rows.length === 0 && <li className="py-6 text-center"><Loader2 className="mx-auto size-5 animate-spin" aria-label="در حال دریافت" /></li>}
          {!loading && rows.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">مشتری‌ای پیدا نشد.</li>}
          {rows.map((r) => (
            <li key={r.phone}>
              <button
                type="button"
                onClick={() => void open(r)}
                aria-pressed={selected?.phone === r.phone}
                className={cn('flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-start hover:bg-muted/60', selected?.phone === r.phone && 'bg-butter/50')}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">{r.name}{!r.registered && <span className="ms-2 text-[11px] font-normal text-muted-foreground">(مهمان)</span>}</span>
                  <bdi className="text-xs text-muted-foreground">{r.phone}</bdi>
                </span>
                <span className="shrink-0 text-sm font-bold"><Toman value={r.balance} /></span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl bg-white p-5 soft-shadow" aria-label="جزئیات کیف پول">
        {!selected ? (
          <p className="py-16 text-center text-sm text-muted-foreground">یک مشتری را از فهرست انتخاب کنید.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-2xl">{selected.name}</p>
                <bdi className="text-xs text-muted-foreground">{selected.phone}</bdi>
              </div>
              <p className="rounded-2xl bg-mint/60 px-4 py-2 text-lg font-bold"><Toman value={selected.balance} /></p>
            </div>

            {canAdjust ? (
            <div className="mt-4 grid gap-2 rounded-2xl bg-muted/60 p-4">
              <MoneyInput label="مبلغ تغییر موجودی" placeholder="مبلغ (تومان)" allowEmpty value={amount} onChange={setAmount} max={50_000_000} />
              <input className={inputCls} placeholder="توضیح (اختیاری؛ در تراکنش‌های مشتری دیده می‌شود)" aria-label="توضیح" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={busy || !amount} onClick={() => void adjust('add')} className="flex items-center justify-center gap-2 rounded-full bg-mint py-2.5 text-sm font-bold disabled:opacity-50">
                  <PlusCircle className="size-4" aria-hidden /> افزایش موجودی
                </button>
                <button type="button" disabled={busy || !amount} onClick={() => void adjust('deduct')} className="flex items-center justify-center gap-2 rounded-full bg-destructive/10 py-2.5 text-sm font-bold text-destructive disabled:opacity-50">
                  <MinusCircle className="size-4" aria-hidden /> کاهش موجودی
                </button>
              </div>
              {msg && <p role={msg.ok ? 'status' : 'alert'} className={cn('text-xs font-bold', msg.ok ? 'text-green-700' : 'text-destructive')}>{msg.text}</p>}
            </div>
            ) : (
              <p className="mt-4 rounded-2xl bg-muted/60 p-3 text-xs text-muted-foreground">حساب شما فقط اجازهٔ مشاهده دارد؛ تغییر موجودی نیاز به دسترسی «تغییر دستی کیف پول» دارد.</p>
            )}

            <h3 className="mt-5 font-bold">تراکنش‌ها</h3>
            {ledger.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">تراکنشی ثبت نشده است.</p>
            ) : (
              <ul className="mt-2 max-h-80 divide-y divide-border overflow-y-auto">
                {ledger.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-2.5">
                    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', l.delta > 0 ? 'bg-mint' : 'bg-destructive/10 text-destructive')}>
                      {l.delta > 0 ? <ArrowDownLeft className="size-4" aria-hidden /> : <ArrowUpRight className="size-4" aria-hidden />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{REASON_LABEL[l.reason] ?? l.reason}</p>
                      <p className="truncate text-xs text-muted-foreground">{persianDate(l.createdAt, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}{l.note ? ` · ${l.note}` : ''}</p>
                    </div>
                    <div className="text-end text-sm font-bold">
                      <Toman value={l.delta} signed plus={l.delta > 0} />
                      <p className="text-[11px] font-normal text-muted-foreground">مانده: <Toman value={l.balanceAfter} /></p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  )
}
