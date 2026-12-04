// محاسبهٔ تسویه نهایی و ساخت ردیف‌های فاکتور (توابع خالص؛ هم سرور و هم کلاینت از همین‌جا استفاده می‌کنند تا اعداد همیشه یکی باشند)
import type { Order, Settlement } from './types'

export const SETTLEMENT_MAX = 1_000_000_000

export type SettlementInput = { courier: number; overweight: number; adminDiscount: number; note?: string }

export class SettlementError extends Error {}

const int = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v) : (v as number)
  return Number.isFinite(n) ? Math.floor(n) : NaN
}

/** ورودی خام (JSON) را به SettlementInput معتبر تبدیل می‌کند یا SettlementError می‌اندازد. */
export function parseSettlementInput(v: unknown): SettlementInput {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SettlementError('ریز تسویه نامعتبر است.')
  const o = v as Record<string, unknown>
  const read = (key: 'courier' | 'overweight' | 'adminDiscount') => {
    const n = o[key] === undefined || o[key] === '' || o[key] === null ? 0 : int(o[key])
    if (!Number.isFinite(n) || n < 0 || n > SETTLEMENT_MAX) throw new SettlementError('مبلغ واردشده نامعتبر است.')
    return n
  }
  const note = typeof o.note === 'string' ? o.note.replace(/\s+/g, ' ').trim().slice(0, 200) : ''
  return { courier: read('courier'), overweight: read('overweight'), adminDiscount: read('adminDiscount'), note: note || undefined }
}

/** مبلغ نهایی = (جمع سفارش − تخفیف امتیاز) + پیک + اضافه‌وزن − تخفیف مدیر */
export function settlementTotal(order: Pick<Order, 'subtotal' | 'discount' | 'promoDiscount'>, s: SettlementInput) {
  return order.subtotal - order.discount - (order.promoDiscount ?? 0) + s.courier + s.overweight - s.adminDiscount
}

/** تسویه را روی سفارش اعمال می‌کند (سفارش جدید برمی‌گرداند). */
export function applySettlement(order: Order, input: SettlementInput, now = new Date()): Order {
  if (input.courier > 0 && order.delivery.method !== 'delivery') throw new SettlementError('هزینه پیک فقط برای سفارش‌های ارسالی قابل ثبت است.')
  const total = settlementTotal(order, input)
  if (total < 0) throw new SettlementError('تخفیف مدیر از مبلغ سفارش بیشتر است.')
  const remaining = Math.max(0, total - order.paidOnline)
  const refundDue = Math.max(0, order.paidOnline - total)
  const settlement: Settlement = { ...input, at: now.toISOString() }
  const next: Order = { ...order, settlement, total, remaining, finalBalanceSet: true }
  if (refundDue > 0) next.refundDue = refundDue
  else delete next.refundDue
  return next
}

export type InvoiceRow = {
  key: string
  label: string
  /** مبلغ علامت‌دار: منفی = کسر از فاکتور */
  amount: number
  kind: 'item' | 'subtotal' | 'adjust' | 'total' | 'paid' | 'due'
  detail?: string
}

/** ردیف‌های فاکتور برای نمایش در پنل مدیر و صفحهٔ پیگیری مشتری. */
export function buildInvoice(order: Order): InvoiceRow[] {
  const rows: InvoiceRow[] = order.items.map((it, i) => ({
    key: `item-${i}`,
    label: it.qty > 1 ? `${it.name} × ${it.qty}` : it.name,
    amount: it.price * it.qty,
    kind: 'item',
  }))
  rows.push({ key: 'subtotal', label: 'جمع سفارش', amount: order.subtotal, kind: 'subtotal' })
  if (order.promoDiscount && order.promoDiscount > 0) rows.push({ key: 'promo', label: 'کد تخفیف', amount: -order.promoDiscount, kind: 'adjust', detail: order.promoCode })
  if (order.discount > 0) rows.push({ key: 'points', label: 'تخفیف امتیاز', amount: -order.discount, kind: 'adjust' })
  const s = order.settlement
  if (s) {
    if (s.courier > 0) rows.push({ key: 'courier', label: 'هزینه پیک / ارسال', amount: s.courier, kind: 'adjust' })
    if (s.overweight > 0) rows.push({ key: 'overweight', label: 'هزینه اضافه وزن کیک', amount: s.overweight, kind: 'adjust' })
    if (s.adminDiscount > 0) rows.push({ key: 'admin-discount', label: 'تخفیف فروشگاه', amount: -s.adminDiscount, kind: 'adjust', detail: s.note })
  }
  rows.push({ key: 'total', label: order.finalBalanceSet ? 'مبلغ نهایی' : 'جمع کل', amount: order.total, kind: 'total' })
  rows.push({ key: 'paid', label: 'پرداخت‌شده', amount: -order.paidOnline, kind: 'paid', detail: order.paidOnline > 0 && order.paymentMethod === 'wallet' ? 'از کیف پول' : undefined })
  if (order.refundDue && order.refundDue > 0) rows.push({ key: 'refund', label: 'مبلغ قابل بازگشت به مشتری', amount: order.refundDue, kind: 'due' })
  else rows.push({ key: 'due', label: order.paymentMethod === 'in_store' && order.remaining > 0 ? 'مانده قابل پرداخت در مغازه' : 'مانده قابل پرداخت', amount: order.remaining, kind: 'due' })
  return rows
}
