'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { BuilderOption, CakeDesign, CartLine, MyOrderRef, Order, Product, User, UserAccount } from './types'
import { POINT_VALUE, WELCOME_POINTS } from './seed'
import { getAnalyticsIds, track } from './analytics-client'
import type { PaymentMethod } from './payment'

/**
 * معماری داده:
 *  - محصولات، گزینه‌های استودیو و سفارش‌ها: روی سرور (Postgres) — منبع حقیقت.
 *  - سبد خرید، پروفایل، حساب/امتیاز شبیه‌سازی‌شدهٔ کاربر و کد سفارش‌های همین دستگاه: localStorage.
 * localStorage فقط بعد از mount خوانده می‌شود تا HTML سرور و کلاینت یکسان بماند (بدون خطای Hydration).
 */
const STORAGE_KEY = 'shayesteh-store-v3'

type Persisted = {
  cart: CartLine[]
  users: Record<string, UserAccount>
  user: User | null
  profile: { name: string; phone: string }
  myOrders: MyOrderRef[]
  /** کدهای سفارش ردشده‌ای که امتیازشان قبلاً برگردانده شده */
  reversed: string[]
}

const initialPersisted: Persisted = { cart: [], users: {}, user: null, profile: { name: '', phone: '' }, myOrders: [], reversed: [] }

export type Catalog = { products: Product[]; options: BuilderOption[] }

export type PlaceOrderInput = {
  kind: 'standard' | 'custom'
  design?: CakeDesign
  customer: { name: string; phone: string }
  delivery: { method: 'delivery' | 'pickup'; date: string; address?: string }
  pointsUsed: number
  /** روش پرداخت: wallet (کسر کامل از کیف پول؛ سرور موجودی را بررسی و اتمیک کسر می‌کند) یا in_store (پرداخت حضوری) */
  paymentMethod: PaymentMethod
  /** کد تخفیف (اختیاری)؛ اعتبار و مبلغ را سرور تعیین می‌کند */
  promoCode?: string
  /** شناسهٔ یکتا برای جلوگیری از سفارش تکراری هنگام تلاش مجدد */
  requestId?: string
  /** پذیرش قوانین (الزامی) و موافقت اختیاری با پیامک تبلیغاتی (undefined = بدون تغییر) */
  consent: { terms: true; sms?: boolean }
}

type StoreValue = Persisted &
  Catalog & {
    points: number
    /** موجودی کیف پول از سرور؛ null = هنوز دریافت نشده یا وارد نشده‌اید */
    walletBalance: number | null
    refreshWallet: () => Promise<void>
    hydrated: boolean
    cartOpen: boolean
    setCartOpen: (open: boolean) => void
    addToCart: (productId: string, qty?: number) => void
    setQty: (productId: string, qty: number) => void
    clearCart: () => void
    refreshCatalog: () => Promise<void>
    placeOrder: (input: PlaceOrderInput) => Promise<Order>
    rememberOrder: (ref: MyOrderRef) => void
    reversePoints: (order: Order) => void
    setProfile: (p: { name: string; phone: string }) => void
    hasAccount: (phone: string) => boolean
    loginUser: (phone: string) => boolean
    registerUser: (phone: string, name: string, termsAccepted?: boolean) => number
    /** حساب سمت سرور وجود دارد ولی روی این دستگاه نیست: بدون امتیاز هدیه ساخته و وارد می‌شود */
    syncAccount: (phone: string, name: string) => void
    logoutUser: () => void
  }

const StoreContext = createContext<StoreValue | null>(null)

function readPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialPersisted
    const p = JSON.parse(raw) as Partial<Persisted>
    const obj = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v)
    return {
      cart: Array.isArray(p.cart) ? p.cart : [],
      users: obj(p.users) ? (p.users as Persisted['users']) : {},
      user: obj(p.user) ? (p.user as User) : null,
      profile: obj(p.profile) ? (p.profile as Persisted['profile']) : initialPersisted.profile,
      myOrders: Array.isArray(p.myOrders) ? p.myOrders.slice(0, 50) : [],
      reversed: Array.isArray(p.reversed) ? p.reversed : [],
    }
  } catch {
    return initialPersisted
  }
}

export function StoreProvider({ children, initialCatalog }: { children: React.ReactNode; initialCatalog: Catalog }) {
  const [state, setState] = useState<Persisted>(initialPersisted)
  const [catalog, setCatalog] = useState<Catalog>(initialCatalog)
  const [hydrated, setHydrated] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state

  // بعد از mount: خواندن localStorage
  useEffect(() => {
    setState(readPersisted())
    setHydrated(true)
  }, [])

  // ذخیره (فقط بعد از خواندن اولیه، تا داده‌های قبلی پاک نشوند)
  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // حافظه پر یا حالت خصوصی؛ نادیده گرفته می‌شود
    }
  }, [state, hydrated])

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/catalog')
      if (res.ok) setCatalog((await res.json()) as Catalog)
    } catch {
      // آفلاین؛ همان کاتالوگ قبلی می‌ماند
    }
  }, [])

  // کاتالوگ اولیه از layout (ISR) آمده؛ پس هنگام mount دیگر /api/catalog صدا زده نمی‌شود (قبلاً هر بازدید یک درخواست اضافه بود).
  // فقط وقتی کاربر بعد از مدتی به تب برمی‌گردد یا سبد را باز می‌کند تازه‌سازی می‌شود. قیمت/موجودی نهایی همیشه هنگام ثبت سفارش در سرور بررسی می‌شود.
  const lastFetchRef = useRef(Date.now())
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastFetchRef.current < 30_000) return
      lastFetchRef.current = Date.now()
      void refreshCatalog()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refreshCatalog])
  useEffect(() => {
    if (!cartOpen) return
    lastFetchRef.current = Date.now()
    void refreshCatalog()
  }, [cartOpen, refreshCatalog])

  // کیف پول واقعی (سمت سرور). نشست مشتری (کوکی) هنگام ورود با /api/users صادر می‌شود؛ حساب‌های قدیمی که کوکی ندارند یک‌بار بی‌صدا همگام می‌شوند.
  const [walletBalance, setWalletBalance] = useState<number | null>(null)
  const refreshWallet = useCallback(async () => {
    const u = stateRef.current.user
    if (!u) {
      setWalletBalance(null)
      return
    }
    try {
      const get = () => fetch('/api/wallet', { cache: 'no-store' })
      let res = await get()
      if (res.status === 401) {
        await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ action: 'touch', phone: u.phone, name: u.name }) })
        res = await get()
      }
      if (res.ok) setWalletBalance(Number(((await res.json()) as { balance?: number }).balance) || 0)
    } catch {
      // آفلاین؛ مقدار قبلی می‌ماند
    }
  }, [])
  const loggedPhone = state.user?.phone ?? null
  useEffect(() => {
    if (!hydrated) return
    if (loggedPhone) void refreshWallet()
    else setWalletBalance(null)
  }, [hydrated, loggedPhone, refreshWallet])
  useEffect(() => {
    if (!loggedPhone) return
    const onVisible = () => document.visibilityState === 'visible' && void refreshWallet()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [loggedPhone, refreshWallet])

  const update = useCallback((fn: (s: Persisted) => Persisted) => setState(fn), [])

  const addToCart = useCallback(
    (productId: string, qty = 1) => {
      const product = catalog.products.find((p) => p.id === productId)
      if (!product) return
      const before = stateRef.current.cart.find((l) => l.productId === productId)?.qty ?? 0
      const after = Math.min(product.stock, before + qty)
      if (after <= before) return
      track('add_to_cart', { productId, qty: after - before }) // رخداد خارج از updater (updater باید خالص بماند)
      update((s) => {
        const existing = s.cart.find((l) => l.productId === productId)
        return {
          ...s,
          cart: existing ? s.cart.map((l) => (l.productId === productId ? { ...l, qty: after } : l)) : [...s.cart, { productId, qty: after }],
        }
      })
    },
    [update, catalog.products],
  )

  const setQty = useCallback(
    (productId: string, qty: number) => {
      const product = catalog.products.find((p) => p.id === productId)
      const capped = Math.min(product?.stock ?? 0, Math.max(0, Math.floor(qty)))
      const before = stateRef.current.cart.find((l) => l.productId === productId)?.qty ?? 0
      if (capped < before) track('remove_from_cart', { productId, qty: Math.min(99, before - capped) })
      else if (capped > before) track('add_to_cart', { productId, qty: Math.min(99, capped - before) })
      update((s) => ({ ...s, cart: capped === 0 ? s.cart.filter((l) => l.productId !== productId) : s.cart.map((l) => (l.productId === productId ? { ...l, qty: capped } : l)) }))
    },
    [update, catalog.products],
  )

  const placeOrder = useCallback(
    async (input: PlaceOrderInput) => {
      const s = stateRef.current
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          ...input,
          lines: input.kind === 'standard' ? s.cart : undefined,
          ...getAnalyticsIds(), // { visitorId, sessionId } ناشناس برای قیف تبدیل؛ null اگر کاربر ردیابی را نخواهد
          member: Boolean(s.users[input.customer.phone]),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { order?: Order; error?: string }
      if (!res.ok || !data.order) throw new Error(data.error ?? 'ثبت سفارش انجام نشد. اتصال اینترنت را بررسی و دوباره تلاش کنید.')
      const order = data.order
      const phone = order.customer.phone
      update((cur) => {
        const account = cur.users[phone]
        return {
          ...cur,
          users: account ? { ...cur.users, [phone]: { ...account, points: Math.max(0, account.points - Math.round(order.discount / POINT_VALUE)) + order.pointsEarned } } : cur.users,
          profile: { name: order.customer.name, phone: order.customer.phone },
          cart: order.kind === 'standard' ? [] : cur.cart,
          myOrders: [{ code: order.code, phone }, ...cur.myOrders.filter((o) => o.code !== order.code)].slice(0, 50),
        }
      })
      void refreshCatalog()
      if (order.walletUsed) void refreshWallet()
      return order
    },
    [update, refreshCatalog, refreshWallet],
  )

  const points = state.user ? (state.users[state.user.phone]?.points ?? 0) : 0

  const value = useMemo<StoreValue>(
    () => ({
      ...state,
      ...catalog,
      points,
      walletBalance,
      refreshWallet,
      hydrated,
      cartOpen,
      setCartOpen,
      addToCart,
      setQty,
      clearCart: () => update((s) => ({ ...s, cart: [] })),
      refreshCatalog,
      placeOrder,
      rememberOrder: (ref) => update((s) => ({ ...s, myOrders: [ref, ...s.myOrders.filter((o) => o.code !== ref.code)].slice(0, 50) })),
      reversePoints: (order) =>
        update((s) => {
          if (s.reversed.includes(order.code)) return s
          const account = s.users[order.customer.phone]
          return {
            ...s,
            reversed: [...s.reversed, order.code],
            users: account ? { ...s.users, [order.customer.phone]: { ...account, points: Math.max(0, account.points - order.pointsEarned) } } : s.users,
          }
        }),
      setProfile: (profile) => update((s) => ({ ...s, profile })),
      hasAccount: (phone) => Boolean(state.users[phone]),
      loginUser: (phone) => {
        const account = stateRef.current.users[phone]
        if (!account) return false
        update((s) => ({ ...s, user: { name: account.name, phone }, profile: { name: account.name, phone } }))
        return true
      },
      syncAccount: (phone, name) =>
        update((s) => ({
          ...s,
          users: s.users[phone] ? s.users : { ...s.users, [phone]: { name, points: 0, createdAt: new Date().toISOString() } },
          user: { name, phone },
          profile: { name, phone },
        })),
      registerUser: (phone, name, termsAccepted = true) => {
        if (stateRef.current.users[phone]) return 0
        const now = new Date().toISOString()
        update((s) => ({
          ...s,
          users: { ...s.users, [phone]: { name, points: WELCOME_POINTS, createdAt: now, termsAcceptedAt: termsAccepted ? now : undefined } },
          user: { name, phone },
          profile: { name, phone },
        }))
        return WELCOME_POINTS
      },
      logoutUser: () => update((s) => ({ ...s, user: null })),
    }),
    [state, catalog, points, walletBalance, refreshWallet, hydrated, cartOpen, addToCart, setQty, placeOrder, refreshCatalog, update],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used within StoreProvider')
  return ctx
}
