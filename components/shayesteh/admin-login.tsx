'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { cleanPassword } from '@/lib/clean-password'
import { Logo } from './logo'

const inputCls = 'w-full rounded-xl border-2 border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-cocoa'

export function AdminLogin() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password: cleanPassword(password), code: code.trim() }),
      })
      if (res.ok) {
        router.replace('/admin')
        router.refresh()
        return
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      setError(data.error ?? 'ورود انجام نشد.')
    } catch {
      setError('خطا در ارتباط با سرور.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-app items-center justify-center bg-gradient-to-b from-peach/50 to-cream p-4">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4 rounded-[2rem] bg-white p-8 soft-shadow">
        <Logo />
        <h1 className="font-display text-3xl">ورود مدیران</h1>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          نام کاربری
          <input className={inputCls} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" dir="ltr" required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          رمز عبور
          <input type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" dir="ltr" required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          کد دومرحله‌ای <span className="text-xs font-normal text-muted-foreground">(فقط برای مالک و فقط اگر فعال کرده‌اید؛ همکاران خالی بگذارند)</span>
          <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} dir="ltr" placeholder="123456" />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="flex items-center justify-center gap-2 rounded-full bg-cocoa py-3 font-bold text-cream disabled:opacity-70">
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} ورود
        </button>
      </form>
    </main>
  )
}
