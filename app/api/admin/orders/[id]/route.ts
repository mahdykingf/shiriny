import { NextResponse, type NextRequest } from 'next/server'
import { revalidatePath } from 'next/cache'
import { audit, can, requireAccess } from '@/lib/access'
import { db, invalidateCatalogCache } from '@/lib/db'
import { releasePromo } from '@/lib/promo-server'
import { uniqueHandoverCode } from '@/lib/orders-server'
import { SettlementError, applySettlement, parseSettlementInput } from '@/lib/settlement'
import { ORDER_STATUSES } from '@/lib/status'
import type { Order, OrderStatus } from '@/lib/types'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }
const STATUSES: OrderStatus[] = ORDER_STATUSES

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers })

/**
 * body: { status?: OrderStatus, rejectReason?: string (الزامی هنگام رد), settlement?: { courier, overweight, adminDiscount, note? } }
 *
 * رد سفارش: مدیر باید «دلیل» را بنویسد (به مشتری با عذرخواهی نمایش داده می‌شود) و تمام مبلغ پرداخت‌شده (آنلاین + کیف پول)
 * در همان دستور SQL به کیف پول مشتری برمی‌گردد؛ بازگشت وجه با ref=شناسهٔ سفارش یکتاست و هرگز دوبار انجام نمی‌شود.
 *
 * رد سفارش (rejected):
 *  - تغییر وضعیت و بازگرداندن موجودی در «یک» دستور SQL (CTE) انجام می‌شود؛ یعنی یا هر دو اتفاق می‌افتند یا هیچ‌کدام.
 *    (قبلاً ابتدا وضعیت ذخیره می‌شد و بعد موجودی برمی‌گشت؛ اگر بین این دو مرحله خطا می‌آمد، موجودی برای همیشه گم می‌شد.)
 *  - به‌روزرسانی مشروط روی وضعیت قبلی و مبلغ پرداخت‌شده است؛ رد/تغییر هم‌زمان یا دوباره‌زدن، موجودی را دوبار برنمی‌گرداند.
 *  - سفارش تحویل‌شده قابل رد نیست و سفارش ردشده نهایی است.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAccess(req, 'orders')
  if (guard.denied) return guard.denied
  const { id } = await params
  const body = (await req.json().catch(() => null)) as { status?: unknown; settlement?: unknown; rejectReason?: unknown } | null
  if (!body || (body.status === undefined && body.settlement === undefined)) return fail('bad_request', 400)

  try {
    const sql = await db()
    const rows = await sql`SELECT data FROM orders WHERE id = ${id} LIMIT 1`
    const cur = rows[0]?.data as Order | undefined
    if (!cur) return fail('not_found', 404)
    if (cur.status === 'rejected') return fail('سفارش ردشده قابل تغییر نیست.', 409)

    let next: Order = { ...cur }

    if (body.settlement !== undefined) {
      try {
        next = applySettlement(next, parseSettlementInput(body.settlement))
      } catch (e) {
        if (e instanceof SettlementError) return fail(e.message, 400)
        throw e
      }
    }

    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status as OrderStatus)) return fail('bad_status', 400)
      const target = body.status as OrderStatus
      if (target === 'rejected' && cur.status === 'shipped') return fail('سفارش تحویل‌شده قابل رد کردن نیست.', 409)
      if (target === 'rejected') {
        if (!can(guard.actor, 'orders_reject')) return fail('دسترسی «رد سفارش و بازگشت وجه» برای حساب شما فعال نیست.', 403)
        const reason = typeof body.rejectReason === 'string' ? body.rejectReason.replace(/\s+/g, ' ').trim().slice(0, 500) : ''
        if (reason.length < 3) return fail('دلیل رد سفارش را بنویسید (برای مشتری نمایش داده می‌شود).', 400)
        next.rejectReason = reason
        next.rejectedAt = new Date().toISOString()
        if (cur.paidOnline > 0) next.refundedToWallet = cur.paidOnline
      }
      next.status = target
      // سفارش آماده شد ⇒ کد تحویل ۶ رقمی (یک‌بار ساخته می‌شود و با برگشت/آماده‌شدن دوباره عوض نمی‌شود)
      if (target === 'ready' && !next.handoverCode) next.handoverCode = await uniqueHandoverCode(sql)
    }

    const rejecting = next.status === 'rejected'
    const lines = rejecting && cur.kind === 'standard' ? cur.items.flatMap((i) => (i.productId ? [{ pid: i.productId, qty: i.qty }] : [])) : []
    if (rejecting && lines.length > 0) next.stockRestoredAt = new Date().toISOString()

    const json = JSON.stringify(next)
    const paid = cur.paidOnline
    const phone = cur.customer.phone
    let restored = 0
    let refunded = 0

    if (rejecting) {
      const admin = guard.actor.username
      if (paid > 0) await sql`INSERT INTO wallets (phone) VALUES (${phone}) ON CONFLICT DO NOTHING`
      // upd: تغییر وضعیت (شرطی) | valid: فقط اقلامی که محصولشان هنوز در انبار هست، و فقط اگر همین دستور وضعیت را «ردشده» کرده باشد
      // led: ثبت در دفتر انبار؛ UNIQUE (order_id, product_id, reason) جلوی بازگشت دوباره را در سطح دیتابیس می‌گیرد | rest: افزودن به موجودی
      // w/wled/wupd: بازگشت وجه به کیف پول مشتری (ردیف کیف پول قفل می‌شود؛ UNIQUE (phone, reason, ref) جلوی بازگشت دوباره را می‌گیرد)
      // همهٔ این‌ها در «یک» دستور اتفاق می‌افتد: یا سفارش رد + موجودی + پول برمی‌گردد یا هیچ‌کدام.
      const r = await sql`
        WITH upd AS (
          UPDATE orders SET status = 'rejected', data = ${json}::jsonb
          WHERE id = ${id} AND status = ${cur.status} AND (data->>'paidOnline')::bigint = ${paid}::bigint
          RETURNING id
        ),
        items AS (
          SELECT x.pid AS pid, sum(x.qty)::int AS qty
          FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS x(pid text, qty int)
          WHERE x.qty > 0
          GROUP BY x.pid
        ),
        valid AS (
          SELECT i.pid, i.qty FROM items i
          JOIN products p ON p.id = i.pid
          WHERE EXISTS (SELECT 1 FROM upd)
        ),
        led AS (
          INSERT INTO stock_movements (order_id, product_id, delta, reason)
          SELECT ${id}, v.pid, v.qty, 'order_rejected' FROM valid v
          ON CONFLICT (order_id, product_id, reason) DO NOTHING
          RETURNING product_id, delta
        ),
        rest AS (
          UPDATE products p
          SET data = jsonb_set(p.data, '{stock}', to_jsonb(coalesce((p.data->>'stock')::int, 0) + l.delta))
          FROM led l
          WHERE p.id = l.product_id
          RETURNING p.id
        ),
        w AS (
          SELECT phone, balance FROM wallets
          WHERE phone = ${phone}::text AND ${paid}::bigint > 0 AND EXISTS (SELECT 1 FROM upd)
          FOR UPDATE
        ),
        wled AS (
          INSERT INTO wallet_ledger (phone, delta, reason, ref, note, by_admin, balance_after)
          SELECT w.phone, ${paid}::bigint, 'order_refund', ${id}::text, ${'سفارش ' + cur.code + ' رد شد'}::text, ${admin}::text, w.balance + ${paid}::bigint
          FROM w
          ON CONFLICT (phone, reason, ref) DO NOTHING
          RETURNING id
        ),
        wupd AS (
          UPDATE wallets SET balance = balance + ${paid}::bigint, updated_at = now()
          WHERE phone = ${phone}::text AND EXISTS (SELECT 1 FROM wled)
          RETURNING balance
        )
        SELECT (SELECT count(*) FROM upd)::int AS updated,
               (SELECT count(*) FROM rest)::int AS restored,
               (SELECT count(*) FROM wupd)::int AS refunded`
      if (!r[0] || Number(r[0].updated) === 0) return fail('conflict', 409)
      restored = Number(r[0].restored)
      refunded = Number(r[0].refunded)
    } else {
      // وضعیت قبلی و مبلغ پرداخت‌شده هم شرط‌اند: اگر مشتری هم‌زمان تسویه کرده باشد، تغییر مدیر روی داده کهنه ذخیره نمی‌شود
      const upd = await sql`
        UPDATE orders SET status = ${next.status}, data = ${json}::jsonb
        WHERE id = ${id} AND status = ${cur.status} AND (data->>'paidOnline')::bigint = ${paid}::bigint
        RETURNING id`
      if (upd.length === 0) return fail('conflict', 409)
    }

    void audit(
      guard.actor,
      rejecting ? 'order_reject' : body.status !== undefined && next.status !== cur.status ? 'order_status' : 'order_settle',
      cur.code,
      rejecting ? `دلیل: ${next.rejectReason ?? ''} | برگشت به کیف پول: ${paid}` : `${cur.status} → ${next.status}`,
      req,
    )

    // تاریخچهٔ وضعیت برای داشبورد تحلیلی (میانگین زمان تحویل)؛ best-effort
    if (next.status !== cur.status) {
      await sql`INSERT INTO order_status_log (order_id, status) VALUES (${id}, ${next.status})`.catch((e) => console.warn('[order] status log failed', e))
    }

    if (rejecting) {
      // سفارش ردشد ⇒ ظرفیت کد تخفیفش آزاد می‌شود (فقط یک‌بار اثر دارد)
      await releasePromo(sql, cur.promoCode, id)
      invalidateCatalogCache()
      try {
        revalidatePath('/', 'layout')
      } catch {
        /* خارج از مسیر رندر مهم نیست؛ ISR خودش ≤۳۰ ثانیه بعد تازه می‌شود */
      }
    }
    // skipped: ردیف‌هایی که محصولشان بعداً از انبار حذف شده و موجودی‌ای برای برگرداندن ندارند
    const distinct = new Set(lines.map((l) => l.pid)).size
    return NextResponse.json({ order: next, stock: rejecting ? { restored, skipped: Math.max(0, distinct - restored) } : undefined, refund: rejecting ? { amount: paid, credited: refunded > 0 } : undefined }, { headers })
  } catch (e) {
    console.error('[PATCH /api/admin/orders]', e)
    return fail('server_error', 500)
  }
}
