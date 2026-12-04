// ردیاب رفتار کاربر سمت مرورگر: ناشناس، بدون کوکی، با احترام به Do-Not-Track / Global Privacy Control.
// هیچ نام/موبایل/آدرسی ارسال نمی‌شود؛ فقط شناسهٔ تصادفی مرورگر/نشست، نوع رخداد، شناسهٔ محصول و تعداد.
import type { ClientEvent, EventsPayload } from './analytics-types'

const VISITOR_KEY = 'sh_vid'
const SESSION_KEY = 'sh_sid'
const ENDPOINT = '/api/events'
const FLUSH_MS = 1_500
const MAX_BATCH = 20

type Ids = { visitorId: string; sessionId: string }

const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`)

function optedOut() {
  if (typeof navigator === 'undefined') return true
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
  return navigator.doNotTrack === '1' || nav.globalPrivacyControl === true
}

function readOrCreate(store: Storage | undefined, key: string): string | null {
  try {
    if (!store) return null
    const cur = store.getItem(key)
    if (cur && /^[\w-]{8,64}$/.test(cur)) return cur
    const next = uuid()
    store.setItem(key, next)
    return next
  } catch {
    return null // حالت خصوصی/حافظهٔ پر ⇒ ردیابی انجام نمی‌شود
  }
}

/** شناسه‌های ناشناس؛ null یعنی ردیابی غیرفعال است (سمت سرور یا کاربر مخالف است). */
export function getAnalyticsIds(): Ids | null {
  if (typeof window === 'undefined' || optedOut()) return null
  const visitorId = readOrCreate(window.localStorage, VISITOR_KEY)
  const sessionId = readOrCreate(window.sessionStorage, SESSION_KEY)
  return visitorId && sessionId ? { visitorId, sessionId } : null
}

let queue: ClientEvent[] = []
let timer: ReturnType<typeof setTimeout> | null = null
let hooked = false

function flush() {
  if (timer) clearTimeout(timer)
  timer = null
  const ids = getAnalyticsIds()
  if (!ids || queue.length === 0) {
    queue = []
    return
  }
  const batch = queue.slice(0, MAX_BATCH)
  queue = queue.slice(MAX_BATCH)
  const payload: EventsPayload = { v: ids.visitorId, s: ids.sessionId, events: batch }
  const body = JSON.stringify(payload)
  // sendBeacon هنگام بستن تب هم می‌رسد؛ در غیر این صورت fetch با keepalive
  const sent = typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))
  if (!sent) void fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined)
  if (queue.length > 0) timer = setTimeout(flush, 200)
}

export function track(event: ClientEvent['e'], data: { productId?: string; qty?: number; path?: string } = {}) {
  if (typeof window === 'undefined' || optedOut()) return
  if (!hooked) {
    hooked = true
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
    window.addEventListener('pagehide', flush)
  }
  queue.push({ e: event, p: data.productId, q: data.qty, path: data.path })
  if (queue.length >= MAX_BATCH) flush()
  else timer ??= setTimeout(flush, FLUSH_MS)
}
