// نوع‌های مشترک رخدادها و پاسخ داشبورد تحلیلی (سرور و کلاینت)
import type { OrderStatus } from './types'

export const ANALYTICS_EVENTS = ['page_view', 'product_view', 'add_to_cart', 'remove_from_cart', 'checkout_start', 'studio_start', 'order_placed'] as const
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number]

/** رخدادهایی که مرورگر اجازه دارد بفرستد (order_placed فقط از سرور ثبت می‌شود) */
export const CLIENT_EVENTS = ['page_view', 'product_view', 'add_to_cart', 'remove_from_cart', 'checkout_start', 'studio_start'] as const satisfies readonly AnalyticsEventName[]

export type ClientEvent = { e: (typeof CLIENT_EVENTS)[number]; p?: string; q?: number; path?: string }
export type EventsPayload = { v: string; s: string; events: ClientEvent[] }

export const ANALYTICS_RANGES = [7, 30, 90] as const
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number]

export type Period = { revenue: number; collected: number; orders: number; aov: number }
export type SeriesPoint = { key: string; label: string; revenue: number; orders: number }

export type AnalyticsPayload = {
  generatedAt: string
  rangeDays: AnalyticsRange
  /** امروز به وقت تهران (YYYY-MM-DD) */
  today: string
  revenue: {
    today: Period
    week: Period
    month: Period
    daily: SeriesPoint[]
    weekly: SeriesPoint[]
    monthly: SeriesPoint[]
    /** ریز تسویه در بازهٔ انتخابی: جمع سفارش − تخفیف‌ها + پیک + اضافه‌وزن = درآمد */
    ledger: { subtotal: number; pointsDiscount: number; adminDiscount: number; courier: number; overweight: number; revenue: number; collected: number; outstanding: number }
  }
  orders: {
    byStatus: { status: OrderStatus; count: number; revenue: number }[]
    total: number
    fulfillment: {
      overdue: number
      dueToday: number
      next7: { d: string; count: number }[]
      avgHoursToShip: number | null
      cakeOrders: number
      quickOrders: number
    }
  }
  traffic: {
    visitors: number
    sessions: number
    pageViews: number
    newVisitors: number
    returningVisitors: number
    daily: { d: string; sessions: number; visitors: number }[]
  }
  funnel: { key: 'visit' | 'engaged' | 'checkout' | 'order'; sessions: number }[]
  conversionRate: number
  cart: { carts: number; converted: number; abandoned: number; abandonmentRate: number; abandonedValue: number }
  products: {
    topSold: { key: string; name: string; qty: number; revenue: number }[]
    engagement: { productId: string; name: string; views: number; adds: number; addRate: number }[]
  }
  trends: { weekday: number[]; hour: number[] }
}
