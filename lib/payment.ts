// قوانین روش‌های پرداخت (توابع خالص؛ هم سرور و هم مرورگر از همین‌جا استفاده می‌کنند تا اعداد و قوانین همیشه یکی باشند)
// بدون import مقداری عمداً: تا فایل مستقیم با node --test (tests/payment.test.mjs) قابل اجرا باشد؛ پرچم‌ها را فراخواننده می‌دهد.

export type PaymentMethod = 'wallet' | 'in_store' | 'online'

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  wallet: 'پرداخت با کیف پول',
  in_store: 'پرداخت در مغازه',
  online: 'پرداخت آنلاین',
}

/** روش‌هایی که همین الان فعال‌اند (به ترتیب نمایش). `online` فقط وقتی onlineEnabled (پرچم ONLINE_PAYMENT_ENABLED در lib/flags.ts) روشن باشد. */
export function activePaymentMethods(onlineEnabled = false): PaymentMethod[] {
  return onlineEnabled ? ['wallet', 'in_store', 'online'] : ['wallet', 'in_store']
}

/** ورودی نامعتبر یا غیرفعال ⇒ null (سرور باید سفارش را رد کند). */
export function parsePaymentMethod(v: unknown, onlineEnabled = false): PaymentMethod | null {
  return typeof v === 'string' && (activePaymentMethods(onlineEnabled) as string[]).includes(v) ? (v as PaymentMethod) : null
}

export type PaymentPlan = {
  /** مبلغی که همین الان باید پرداخت شود (سفارش فروشگاهی: کل مبلغ؛ کیک سفارشی: بیعانه) */
  dueNow: number
  /** مبلغی که هنگام ثبت سفارش واقعاً پرداخت می‌شود (پرداخت در مغازه ⇒ ۰) */
  paid: number
  /** سهم کسرشده از کیف پول */
  walletUsed: number
  /** مانده‌ای که بعداً (در مغازه / پس از تسویه) پرداخت می‌شود */
  remaining: number
}

/**
 * طرح پرداخت یک سفارش.
 *  - wallet: تمام مبلغِ «همین الان» از کیف پول کسر می‌شود (سرور باید اتمیک کسر کند و اگر موجودی کم بود سفارش را رد کند).
 *  - in_store: هیچ پولی جابه‌جا نمی‌شود؛ کل مبلغ هنگام تحویل در مغازه پرداخت می‌شود.
 *  - online: فقط وقتی درگاه واقعی وصل شد؛ این تابع پرداخت را «انجام‌نشده» حساب می‌کند تا تأیید درگاه آن را ثبت کند.
 */
export function planPayment(method: PaymentMethod, total: number, dueNowRaw: number = total): PaymentPlan {
  const t = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0
  // dueNowRaw: سفارش فروشگاهی = کل مبلغ؛ کیک سفارشی = بیعانه (calcDeposit(total) را فراخواننده می‌دهد). هرگز بیشتر از کل نمی‌شود.
  const dueNow = Math.min(t, Math.max(0, Math.round(Number.isFinite(dueNowRaw) ? dueNowRaw : t)))
  const paid = method === 'wallet' ? dueNow : 0
  return { dueNow, paid, walletUsed: method === 'wallet' ? dueNow : 0, remaining: t - paid }
}

/** آیا موجودی کیف پول برای این مبلغ کافی است؟ (null = هنوز دریافت نشده / وارد نشده‌اید) */
export function walletCovers(balance: number | null | undefined, amount: number): boolean {
  return typeof balance === 'number' && Number.isFinite(balance) && amount > 0 && balance >= amount
}
