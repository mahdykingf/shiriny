import { db } from './db'
import { generateHandoverCode, generateTrackingCode } from './codes'
import { CUSTOM_DESIGN_BONUS, MIN_ORDER, POINTS_PER_TOMAN, POINT_VALUE, calcDeposit } from './seed'
import { normalizeDigits, toman } from './format'
import { GROUP_LABEL, REFERENCE_ID_RE, cleanCakeMessage } from './cake'
import { checkDeliveryDate, deliveryIso, isYmd, orderNeedsLeadTime } from './delivery'
import { normalizePromoCode } from './promo'
import { COURIER_ENABLED, CUSTOM_CAKE_ENABLED, ONLINE_PAYMENT_ENABLED, POINTS_ENABLED } from './flags'
import { parsePaymentMethod, planPayment, type PaymentMethod } from './payment'
import { claimPromo, evaluatePromo, releasePromo } from './promo-server'
import { upsertCustomer } from './customers-server'
import { walletApply, walletBalance } from './wallet-server'
import type { BuilderOption, CakeDesign, Order, OrderItem, OptionGroup, Product, PromoCode } from './types'

export type OrderInput = {
  kind: 'standard' | 'custom'
  lines: { productId: string; qty: number }[]
  design?: CakeDesign
  customer: { name: string; phone: string }
  /** date: ظهر UTC روز تحویل (ISO)؛ ymd: همان روز به‌صورت YYYY-MM-DD (تقویم تهران) */
  delivery: { method: 'delivery' | 'pickup'; date: string; ymd: string; address?: string }
  pointsUsed: number
  /** روش پرداخت: wallet (کسر کامل از کیف پول) یا in_store (پرداخت حضوری هنگام تحویل). online فقط با درگاه واقعی. */
  paymentMethod: PaymentMethod
  /** کد تخفیف (نرمال‌شده) یا null */
  promoCode: string | null
  member: boolean
  /** پذیرش قوانین (الزامی) و موافقت اختیاری با پیامک تبلیغاتی. sms=undefined یعنی «تغییری نده» */
  consent: { terms: true; sms?: boolean }
  /** شناسهٔ یکتای تلاش ثبت (idempotency) تا دوباره‌ارسال/قطع شبکه سفارش تکراری نسازد */
  requestId: string | null
  /** شناسه‌های ناشناس تحلیلی (اختیاری) برای اتصال «ثبت سفارش» به قیف رفتار کاربر */
  analytics: { visitorId: string; sessionId: string } | null
}

export class OrderError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}

const ID_RE = /^[\w-]{8,64}$/
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function parseOrderInput(body: unknown): OrderInput {
  if (!isObj(body)) throw new OrderError('درخواست نامعتبر است.')
  const kind = body.kind === 'custom' ? 'custom' : body.kind === 'standard' ? 'standard' : null
  if (!kind) throw new OrderError('نوع سفارش نامعتبر است.')
  // استودیوی کیک سفارشی موقتاً «بزودی» است؛ سرور هم سفارشش را نمی‌پذیرد (نه فقط رابط کاربری)
  if (kind === 'custom' && !CUSTOM_CAKE_ENABLED) throw new OrderError('ثبت سفارش کیک سفارشی بزودی فعال می‌شود.', 403)
  // روش پرداخت الزامی است و فقط روش‌های فعال پذیرفته می‌شود (درگاه آزمایشی/ناشناس هرگز)
  const paymentMethod = parsePaymentMethod(body.paymentMethod, ONLINE_PAYMENT_ENABLED)
  if (!paymentMethod) throw new OrderError('روش پرداخت را انتخاب کنید: «پرداخت با کیف پول» یا «پرداخت در مغازه». اگر این پیام تکرار شد، صفحه را تازه کنید.')

  const consentRaw = isObj(body.consent) ? body.consent : {}
  if (consentRaw.terms !== true) throw new OrderError('برای ثبت سفارش باید قوانین و حریم خصوصی را بپذیرید.')

  const c = isObj(body.customer) ? body.customer : {}
  const name = str(c.name, 80)
  const phone = normalizeDigits(str(c.phone, 20)).replace(/\D/g, '')
  if (name.length < 2) throw new OrderError('نام را وارد کنید.')
  if (!/^09\d{9}$/.test(phone)) throw new OrderError('شماره موبایل نامعتبر است.')

  const d = isObj(body.delivery) ? body.delivery : {}
  if (d.method === 'delivery' && !COURIER_ENABLED) throw new OrderError('ارسال با پیک فعلاً غیرفعال است. لطفاً «تحویل حضوری از مغازه» را انتخاب کنید.')
  const method = d.method === 'delivery' ? 'delivery' : 'pickup'
  // فقط بخش «YYYY-MM-DD» پذیرفته می‌شود (روز تقویمی تهران)؛ قانون «کیک/شیرینی» در createOrder و پس از دانستن دستهٔ اقلام اعمال می‌شود
  const ymd = str(d.date, 40).slice(0, 10)
  if (!isYmd(ymd)) throw new OrderError('تاریخ تحویل نامعتبر است.')
  const address = method === 'delivery' ? str(d.address, 400) : undefined
  if (method === 'delivery' && (address?.length ?? 0) < 8) throw new OrderError('آدرس کامل را وارد کنید.')

  const lines: OrderInput['lines'] = []
  if (kind === 'standard') {
    if (!Array.isArray(body.lines) || body.lines.length === 0 || body.lines.length > 50) throw new OrderError('سبد خرید خالی است.')
    for (const l of body.lines) {
      if (!isObj(l)) continue
      const qty = Math.floor(Number(l.qty))
      const productId = str(l.productId, 64)
      if (productId && qty > 0 && qty <= 99) lines.push({ productId, qty })
    }
    if (lines.length === 0) throw new OrderError('سبد خرید خالی است.')
  }

  let design: CakeDesign | undefined
  if (kind === 'custom') {
    const x = isObj(body.design) ? body.design : null
    if (!x) throw new OrderError('طرح کیک ارسال نشده است.')
    const ids = (v: unknown) => (Array.isArray(v) ? v.map((i) => str(i, 64)).filter(Boolean).slice(0, 20) : [])
    design = {
      base: str(x.base, 64),
      shape: str(x.shape, 64),
      layers: str(x.layers, 64),
      filling: str(x.filling, 64),
      frosting: str(x.frosting, 64),
      drip: str(x.drip, 64),
      toppings: ids(x.toppings),
      addons: ids(x.addons),
      message: cleanCakeMessage(x.message),
      referenceId: typeof x.referenceId === 'string' && REFERENCE_ID_RE.test(x.referenceId) ? x.referenceId : undefined,
    }
  }

  return {
    kind,
    lines,
    design,
    customer: { name, phone },
    delivery: { method, date: deliveryIso(ymd), ymd, address },
    pointsUsed: Math.max(0, Math.floor(Number(body.pointsUsed) || 0)),
    paymentMethod,
    promoCode: normalizePromoCode(body.promoCode) || null,
    member: body.member === true,
    consent: { terms: true, sms: consentRaw.sms === true ? true : undefined },
    requestId: typeof body.requestId === 'string' && /^[\w-]{16,64}$/.test(body.requestId) ? body.requestId : null,
    analytics:
      typeof body.visitorId === 'string' && typeof body.sessionId === 'string' && ID_RE.test(body.visitorId) && ID_RE.test(body.sessionId)
        ? { visitorId: body.visitorId, sessionId: body.sessionId }
        : null,
  }
}

export async function createOrder(input: OrderInput): Promise<Order> {
  // نقطهٔ اتصال درگاه بانکی: وقتی درگاه واقعی وصل شد، اینجا پرداخت شروع/تأیید می‌شود (CHANGES.md ← فعال‌سازی دوبارهٔ پرداخت آنلاین)
  if (input.paymentMethod === 'online') throw new OrderError('درگاه پرداخت آنلاین هنوز به سامانه متصل نشده است.', 501)
  const sql = await db()

  // دوباره‌ارسال همان درخواست (مثلاً بعد از قطع شدن اینترنت موبایل) ⇒ همان سفارش قبلی برگردانده می‌شود
  if (input.requestId) {
    // فقط برای «همان شمارهٔ مشتری»؛ شناسهٔ درخواستِ دیگران نباید اطلاعات سفارش آن‌ها را برگرداند
    const dup = await sql`SELECT data FROM orders WHERE request_id = ${input.requestId} AND phone = ${input.customer.phone} LIMIT 1`
    if (dup[0]) return dup[0].data as Order
  }
  let items: OrderItem[] = []
  let designSummary: string[] | undefined
  let subtotal = 0
  const categories = new Set<Product['category']>()
  const decremented: { id: string; qty: number }[] = []

  if (input.kind === 'standard') {
    const ids = [...new Set(input.lines.map((l) => l.productId))]
    const rows = await sql`SELECT data FROM products WHERE id = ANY(${ids})`
    const byId = new Map(rows.map((r) => [(r.data as Product).id, r.data as Product]))
    const merged = new Map<string, number>()
    for (const l of input.lines) merged.set(l.productId, (merged.get(l.productId) ?? 0) + l.qty)
    for (const [id, qty] of merged) {
      const p = byId.get(id)
      if (!p) throw new OrderError('یکی از محصولات سبد دیگر موجود نیست. صفحه را تازه کنید.', 409)
      if (p.stock < qty) throw new OrderError(`موجودی «${p.name}» کافی نیست.`, 409)
      categories.add(p.category)
      items.push({ productId: id, name: p.name, qty, price: p.price })
      subtotal += p.price * qty
    }
  } else {
    const d = input.design!
    const rows = await sql`SELECT data FROM options`
    const opts = new Map(rows.map((r) => [(r.data as BuilderOption).id, r.data as BuilderOption]))
    const pick = (id: string, group: OptionGroup) => {
      const o = opts.get(id)
      if (!o || o.group !== group) throw new OrderError('یکی از گزینه‌های طرح معتبر نیست. صفحه را تازه کنید.', 409)
      return o
    }
    const chosen = [
      pick(d.base, 'base'),
      ...(d.shape ? [pick(d.shape, 'shape')] : []),
      pick(d.layers, 'layers'),
      pick(d.filling, 'filling'),
      pick(d.frosting, 'frosting'),
      pick(d.drip, 'drip'),
      ...[...new Set(d.toppings)].map((id) => pick(id, 'topping')),
      ...[...new Set(d.addons)].map((id) => pick(id, 'addon')),
    ]
    subtotal = chosen.reduce((s, o) => s + o.price, 0)
    items = [{ name: 'کیک سفارشی استودیو', qty: 1, price: subtotal }]
    designSummary = chosen
      .map((o) => `${GROUP_LABEL[o.group]}: ${o.name}`)
      .concat(d.message ? [`نوشته: ${d.message}`] : [])
      .concat(d.referenceId ? ['عکس مدل: پیوست شده'] : [])
  }

  if (subtotal < MIN_ORDER) throw new OrderError(`حداقل مبلغ خرید ${toman(MIN_ORDER)} است.`)

  // قانون زمان تحویل (قبل از کم‌کردن موجودی): کیک ⇒ حداقل یک روز کاری؛ شیرینی/دسر/لوازم ⇒ همان‌روز تا پیش از مهلت
  const hasCake = orderNeedsLeadTime({ kind: input.kind, categories })
  const when = checkDeliveryDate(input.delivery.ymd, { leadTime: hasCake })
  if (!when.ok) throw new OrderError(when.message)

  // سقف امتیاز قابل‌استفاده: ۳۰٪ مبلغ (حساب امتیازها هنوز سمت مرورگر است؛ به بخش «محدودیت‌ها» در SETUP.md نگاه کنید)
  const orderId = 'o_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16)
  // کد تخفیف (قبل از امتیاز اعمال می‌شود؛ سقف ۳۰٪ امتیاز روی مبلغ پس از کد حساب می‌شود)
  let promo: PromoCode | undefined
  let promoDiscount = 0
  if (input.promoCode) {
    const r = await evaluatePromo(sql, input.promoCode, { subtotal, kind: input.kind, phone: input.customer.phone })
    promo = r.promo
    promoDiscount = r.discount
  }
  const afterPromo = subtotal - promoDiscount
  // امتیاز را سرور نمی‌تواند تأیید کند (حساب‌ها سمت مرورگرند)؛ تا وجود حساب واقعی، پیش‌فرض نادیده گرفته می‌شود
  const pointsUsed = POINTS_ENABLED ? Math.min(input.pointsUsed, Math.floor((afterPromo * 0.3) / POINT_VALUE)) : 0
  const discount = pointsUsed * POINT_VALUE
  const total = afterPromo - discount
  // طرح پرداخت: کیف پول ⇒ کل مبلغِ «همین الان» (کیک سفارشی: بیعانه) کسر می‌شود؛ پرداخت در مغازه ⇒ چیزی کسر نمی‌شود
  const pay = planPayment(input.paymentMethod, total, input.kind === 'custom' ? calcDeposit(total) : total)
  const walletWanted = pay.walletUsed
  const pointsEarned = POINTS_ENABLED && input.member ? Math.floor(total * POINTS_PER_TOMAN) + (input.kind === 'custom' ? CUSTOM_DESIGN_BONUS : 0) : 0

  // بررسی زودهنگام موجودی کیف پول (پیش از رزرو موجودی انبار و کد تخفیف)؛ کسر نهایی پایین‌تر و اتمیک است
  if (walletWanted > 0) {
    const have = await walletBalance(sql, input.customer.phone)
    if (have < walletWanted) throw new OrderError(`موجودی کیف پول کافی نیست. مبلغ قابل‌پرداخت ${toman(walletWanted)} و موجودی شما ${toman(have)} است.`, 409)
  }

  // مصرف اتمیک ظرفیت کد (اگر ظرفیت تمام شده یا این شماره قبلاً استفاده کرده باشد، همین‌جا رد می‌شود)
  if (promo) await claimPromo(sql, promo, orderId, input.customer.phone)

  // کم‌کردن اتمیک موجودی؛ اگر یکی شکست خورد، قبلی‌ها برگردانده می‌شوند
  if (input.kind === 'standard') {
    try {
      const merged = new Map<string, number>()
      for (const l of input.lines) merged.set(l.productId, (merged.get(l.productId) ?? 0) + l.qty)
      for (const [pid, qty] of merged) {
        const r = await sql`
          UPDATE products
          SET data = jsonb_set(data, '{stock}', to_jsonb((data->>'stock')::int - ${qty}::int))
          WHERE id = ${pid} AND (data->>'stock')::int >= ${qty}::int
          RETURNING id`
        if (r.length === 0) throw new OrderError('موجودی یکی از محصولات هم‌اکنون تمام شد.', 409)
        decremented.push({ id: pid, qty })
      }
    } catch (e) {
      await restoreStock(decremented)
      await releasePromo(sql, promo?.code, orderId)
      throw e
    }
  }

  // برداشت اتمیک از کیف پول (اگر موجودی کم باشد یا هم‌زمان خرج شده باشد، سفارش ثبت نمی‌شود و موجودی/کد تخفیف برمی‌گردد)
  let walletTaken = 0
  if (walletWanted > 0) {
    let ok = false
    try {
      ok = (await walletApply(sql, { phone: input.customer.phone, delta: -walletWanted, reason: 'order_payment', ref: orderId, note: 'پرداخت سفارش' })).applied
    } catch (e) {
      await restoreStock(decremented)
      await releasePromo(sql, promo?.code, orderId)
      throw e
    }
    if (!ok) {
      await restoreStock(decremented)
      await releasePromo(sql, promo?.code, orderId)
      throw new OrderError('موجودی کیف پول برای این مبلغ کافی نیست.', 409)
    }
    walletTaken = walletWanted
  }
  const undoWallet = async () => {
    if (walletTaken <= 0) return
    await walletApply(sql, { phone: input.customer.phone, delta: walletTaken, reason: 'order_payment_undo', ref: orderId, note: 'ثبت سفارش انجام نشد' }).catch((e) =>
      console.error('[wallet] undo failed — refund manually', orderId, walletTaken, e),
    )
  }

  const base = {
    id: orderId,
    createdAt: new Date().toISOString(),
    kind: input.kind,
    items,
    design: input.design,
    designSummary,
    subtotal,
    discount,
    promoCode: promo?.code,
    promoDiscount: promo ? promoDiscount : undefined,
    total,
    paidOnline: pay.paid,
    paymentMethod: input.paymentMethod,
    walletUsed: walletTaken > 0 ? walletTaken : undefined,
    remaining: pay.remaining,
    finalBalanceSet: false,
    hasCake,
    status: 'pending' as const,
    delivery: { method: input.delivery.method, date: input.delivery.date, address: input.delivery.address },
    customer: input.customer,
    pointsEarned,
    consent: { terms: true as const, sms: input.consent.sms === true },
  }

  const refId = input.kind === 'custom' ? input.design?.referenceId : undefined
  const release = async () => {
    await undoWallet()
    await releasePromo(sql, promo?.code, base.id)
    if (refId) await sql`UPDATE reference_uploads SET order_id = NULL WHERE id = ${refId} AND order_id = ${base.id}`.catch(() => undefined)
  }

  try {
    // عکس مدل فقط یک‌بار و برای یک سفارش قابل استفاده است (ادعای اتمیک)
    if (refId) {
      const claimed = await sql`UPDATE reference_uploads SET order_id = ${base.id} WHERE id = ${refId} AND order_id IS NULL RETURNING id`
      if (claimed.length === 0) throw new OrderError('عکس مدل معتبر نیست یا قبلاً استفاده شده است. دوباره آپلود کنید.', 409)
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const order: Order = { ...base, code: generateTrackingCode() }
      const r = await sql`
        INSERT INTO orders (id, code, phone, status, created_at, data, request_id)
        VALUES (${order.id}, ${order.code}, ${order.customer.phone}, ${order.status}, ${order.createdAt}, ${JSON.stringify(order)}::jsonb, ${input.requestId})
        ON CONFLICT DO NOTHING
        RETURNING id`
      if (r.length > 0) {
        await recordOrderPlaced(sql, order, input.analytics)
        // ثبت مشتری و رضایت‌ها (best-effort؛ شکست آن نباید سفارش ثبت‌شده را خراب کند)
        await upsertCustomer(sql, { phone: order.customer.phone, name: order.customer.name, terms: true, sms: input.consent.sms, source: 'checkout' }).catch((e) => console.warn('[customers] upsert failed', e))
        return order
      }
      // برخورد: یا request_id تکراری (درخواست هم‌زمان) یا کد پیگیری تکراری
      if (input.requestId) {
        const dup = await sql`SELECT data FROM orders WHERE request_id = ${input.requestId} AND phone = ${input.customer.phone} LIMIT 1`
        if (dup[0]) {
          await restoreStock(decremented)
          await release()
          return dup[0].data as Order
        }
      }
    }
    throw new Error('code collision')
  } catch (e) {
    await restoreStock(decremented)
    await release()
    throw e
  }
}

export async function restoreStock(list: { id: string; qty: number }[]) {
  if (list.length === 0) return
  const sql = await db()
  for (const { id, qty } of list) {
    await sql`UPDATE products SET data = jsonb_set(data, '{stock}', to_jsonb((data->>'stock')::int + ${qty}::int)) WHERE id = ${id}`
  }
}

/** ثبت وضعیت اولیه + رخداد order_placed (best-effort؛ خطای آمار هرگز سفارش را خراب نمی‌کند). */
async function recordOrderPlaced(sql: Awaited<ReturnType<typeof db>>, order: Order, a: OrderInput['analytics']) {
  try {
    await sql`INSERT INTO order_status_log (order_id, status, at) VALUES (${order.id}, 'pending', ${order.createdAt})`
    if (a) {
      await sql`
        INSERT INTO analytics_events (visitor_id, session_id, event, value, path)
        VALUES (${a.visitorId}, ${a.sessionId}, 'order_placed', ${order.total}, '/order')`
    }
  } catch (e) {
    console.warn('[order] analytics write failed', e)
  }
}

/**
 * کد تحویل ۶ رقمی که بین سفارش‌های «آمادهٔ» فعلی یکتاست (تا دو مشتری هم‌زمان کد یکسان نداشته باشند).
 * پس از چند برخورد پیاپی (تقریباً غیرممکن) همان کد آخر برگردانده می‌شود.
 */
export async function uniqueHandoverCode(sql: Awaited<ReturnType<typeof db>>): Promise<string> {
  let code = generateHandoverCode()
  for (let i = 0; i < 8; i++) {
    const clash = await sql`SELECT 1 FROM orders WHERE status = 'ready' AND data->>'handoverCode' = ${code} LIMIT 1`
    if (clash.length === 0) return code
    code = generateHandoverCode()
  }
  return code
}

/**
 * سفارش‌هایی که پیش از افزودن «کد تحویل» به وضعیت «آماده» رسیده‌اند، یک‌بار کد ۶ رقمی می‌گیرند
 * (از gen_random_uuid که CSPRNG است). شرط `IS NULL` یعنی کد موجود هرگز عوض نمی‌شود.
 */
export async function backfillHandoverCodes(sql: Awaited<ReturnType<typeof db>>) {
  await sql`
    UPDATE orders
    SET data = data || jsonb_build_object(
      'handoverCode',
      (100000 + (abs(('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28)::int) % 900000))::text)
    WHERE status = 'ready' AND data->>'handoverCode' IS NULL`
}
