import type { OrderStatus } from './types'

/** همهٔ وضعیت‌های مجاز، به ترتیب نمایش (دراپ‌داون ادمین، فیلترها و شمارنده‌ها) */
export const ORDER_STATUSES: OrderStatus[] = ['pending', 'baking', 'ready', 'shipped', 'rejected']

export const STATUS_FLOW: OrderStatus[] = ['pending', 'baking', 'ready', 'shipped']

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'منتظر تایید مغازه',
  baking: 'در حال پخت',
  ready: 'آماده تحویل',
  shipped: 'ارسال / تحویل شد',
  rejected: 'رد شده',
}

export const STATUS_COLOR: Record<OrderStatus, string> = {
  pending: 'bg-butter',
  baking: 'bg-peach',
  ready: 'bg-mint',
  shipped: 'bg-cocoa text-cream',
  rejected: 'bg-destructive text-white',
}

/** پیام وضعیت «آماده تحویل» برای مشتری و ادمین؛ بسته به روش تحویل سفارش */
export function readyMessage(method: 'pickup' | 'delivery'): string {
  return method === 'delivery'
    ? 'سفارش شما آماده است و به‌زودی برای تحویل ارسال می‌شود.'
    : 'سفارش شما آماده است؛ برای تحویل مراجعه کنید.'
}
