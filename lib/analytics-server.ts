import { db } from './db'
import { tehranNow, addDays } from './delivery'
import { buildLedger, buildRevenue, type DailyRow } from './analytics-aggregate'
import { ANALYTICS_RANGES, type AnalyticsPayload, type AnalyticsRange } from './analytics-types'
import type { OrderStatus } from './types'

const TZ = 'Asia/Tehran'
/** سفارش‌های ردشده در هیچ معیار درآمدی حساب نمی‌شوند. */
const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v))
type Rows = Record<string, unknown>[]

export function parseRange(v: string | null): AnalyticsRange {
  const n = Number(v)
  return (ANALYTICS_RANGES as readonly number[]).includes(n) ? (n as AnalyticsRange) : 30
}

/**
 * همهٔ کوئری‌ها در «یک» تراکنش و یک رفت‌وبرگشت به PostgreSQL اجرا می‌شوند (تصویر هماهنگ از داده).
 * منطقهٔ زمانی همهٔ تجمیع‌ها Asia/Tehran است و هفته از شنبه شروع می‌شود (در aggregate.ts).
 */
export async function getAnalytics(days: AnalyticsRange): Promise<AnalyticsPayload> {
  const sql = await db()
  const now = new Date()
  const today = tehranNow(now).ymd

  const res = (await sql.transaction([
    // 0) روزانه (۳۷۰ روز) — پایهٔ همهٔ معیارهای درآمدی
    sql`SELECT to_char((created_at AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD') AS d,
          count(*)::int AS orders,
          coalesce(sum((data->>'total')::float8), 0) AS revenue,
          coalesce(sum((data->>'paidOnline')::float8), 0) AS collected,
          coalesce(sum((data->>'subtotal')::float8), 0) AS subtotal,
          coalesce(sum((data->>'discount')::float8), 0) AS points_discount,
          coalesce(sum((data->'settlement'->>'courier')::float8), 0) AS courier,
          coalesce(sum((data->'settlement'->>'overweight')::float8), 0) AS overweight,
          coalesce(sum((data->'settlement'->>'adminDiscount')::float8), 0) AS admin_discount,
          coalesce(sum((data->>'remaining')::float8), 0) AS outstanding
        FROM orders
        WHERE status <> 'rejected' AND created_at >= now() - interval '370 days'
        GROUP BY 1 ORDER BY 1`,
    // 1) وضعیت سفارش‌ها در بازه
    sql`SELECT status, count(*)::int AS n, coalesce(sum((data->>'total')::float8), 0) AS revenue
        FROM orders WHERE created_at >= now() - (${days}::int * interval '1 day') GROUP BY status`,
    // 2) سفارش‌های فعال بر اساس روز تحویل (fulfillment)
    sql`SELECT left(data->'delivery'->>'date', 10) AS d, count(*)::int AS n
        FROM orders WHERE status IN ('pending', 'baking', 'ready') GROUP BY 1 ORDER BY 1`,
    // 3) میانگین ساعت از ثبت تا ارسال/تحویل
    sql`SELECT avg(h)::float8 AS h FROM (
          SELECT extract(epoch FROM (min(l.at) - o.created_at)) / 3600 AS h
          FROM order_status_log l JOIN orders o ON o.id = l.order_id
          WHERE l.status = 'shipped' AND o.created_at >= now() - (${days}::int * interval '1 day')
          GROUP BY o.id, o.created_at) t`,
    // 4) کیک در برابر سفارش‌های همان‌روزی
    sql`SELECT count(*) FILTER (WHERE (data->>'hasCake')::boolean)::int AS cake,
               count(*) FILTER (WHERE data->>'hasCake' IS NOT NULL AND NOT (data->>'hasCake')::boolean)::int AS quick
        FROM orders WHERE status <> 'rejected' AND created_at >= now() - (${days}::int * interval '1 day')`,
    // 5) ترافیک
    sql`SELECT count(DISTINCT visitor_id)::int AS visitors, count(DISTINCT session_id)::int AS sessions,
               count(*) FILTER (WHERE event = 'page_view')::int AS page_views
        FROM analytics_events WHERE at >= now() - (${days}::int * interval '1 day')`,
    // 6) بازدیدکنندهٔ جدید در برابر بازگشتی
    sql`SELECT count(*) FILTER (WHERE first_seen >= now() - (${days}::int * interval '1 day'))::int AS new_v,
               count(*) FILTER (WHERE first_seen <  now() - (${days}::int * interval '1 day'))::int AS ret_v
        FROM (SELECT visitor_id, min(at) AS first_seen, max(at) AS last_seen FROM analytics_events GROUP BY visitor_id) t
        WHERE last_seen >= now() - (${days}::int * interval '1 day')`,
    // 7) بازدید روزانه
    sql`SELECT to_char((at AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD') AS d, count(DISTINCT session_id)::int AS sessions, count(DISTINCT visitor_id)::int AS visitors
        FROM analytics_events WHERE at >= now() - (${days}::int * interval '1 day') GROUP BY 1 ORDER BY 1`,
    // 8) قیف (نشست‌های یکتا در هر مرحله)
    sql`SELECT count(DISTINCT session_id)::int AS visit,
               count(DISTINCT session_id) FILTER (WHERE event IN ('product_view', 'studio_start', 'add_to_cart'))::int AS engaged,
               count(DISTINCT session_id) FILTER (WHERE event = 'checkout_start')::int AS checkout,
               count(DISTINCT session_id) FILTER (WHERE event = 'order_placed')::int AS ordered
        FROM analytics_events WHERE at >= now() - (${days}::int * interval '1 day')`,
    // 9) رهاشدن سبد: نشستی که سبد/تسویه داشته، سفارش نداده و ≥۳۰ دقیقه از آخرین فعالیتش گذشته
    sql`WITH s AS (
          SELECT session_id,
                 bool_or(event IN ('add_to_cart', 'checkout_start')) AS had_cart,
                 bool_or(event = 'order_placed') AS ordered,
                 max(at) AS last_at,
                 greatest(coalesce(sum(value) FILTER (WHERE event IN ('add_to_cart', 'remove_from_cart')), 0), 0) AS cart_value
          FROM analytics_events WHERE at >= now() - (${days}::int * interval '1 day') GROUP BY session_id)
        SELECT count(*) FILTER (WHERE had_cart)::int AS carts,
               count(*) FILTER (WHERE had_cart AND ordered)::int AS converted,
               count(*) FILTER (WHERE had_cart AND NOT ordered AND last_at < now() - interval '30 minutes')::int AS abandoned,
               coalesce(sum(cart_value) FILTER (WHERE had_cart AND NOT ordered AND last_at < now() - interval '30 minutes'), 0)::float8 AS abandoned_value
        FROM s`,
    // 10) پرفروش‌ترین‌ها (از اقلام سفارش)
    sql`SELECT coalesce(i->>'productId', i->>'name') AS k, max(i->>'name') AS name,
               sum((i->>'qty')::int)::int AS qty, sum((i->>'qty')::int * (i->>'price')::float8)::float8 AS revenue
        FROM orders o, jsonb_array_elements(o.data->'items') i
        WHERE o.status <> 'rejected' AND o.created_at >= now() - (${days}::int * interval '1 day')
        GROUP BY 1 ORDER BY qty DESC, revenue DESC LIMIT 8`,
    // 11) محصولات پربازدید و نرخ افزودن به سبد
    sql`SELECT e.product_id, coalesce(max(p.data->>'name'), e.product_id) AS name,
               count(*) FILTER (WHERE e.event = 'product_view')::int AS views,
               count(*) FILTER (WHERE e.event = 'add_to_cart')::int AS adds
        FROM analytics_events e LEFT JOIN products p ON p.id = e.product_id
        WHERE e.product_id IS NOT NULL AND e.at >= now() - (${days}::int * interval '1 day')
        GROUP BY e.product_id ORDER BY adds DESC, views DESC LIMIT 8`,
    // 12) الگوی خرید: روز هفته × ساعت (تهران)
    sql`SELECT extract(dow FROM created_at AT TIME ZONE ${TZ})::int AS dow, extract(hour FROM created_at AT TIME ZONE ${TZ})::int AS h, count(*)::int AS n
        FROM orders WHERE status <> 'rejected' AND created_at >= now() - (${days}::int * interval '1 day') GROUP BY 1, 2`,
  ])) as unknown as Rows[]

  const [dailyR, statusR, dueR, shipR, cakeR, trafR, newR, sessR, funR, cartR, soldR, engR, trendR] = res

  const daily: DailyRow[] = dailyR.map((r) => ({
    d: String(r.d),
    orders: num(r.orders),
    revenue: num(r.revenue),
    collected: num(r.collected),
    subtotal: num(r.subtotal),
    pointsDiscount: num(r.points_discount),
    courier: num(r.courier),
    overweight: num(r.overweight),
    adminDiscount: num(r.admin_discount),
    outstanding: num(r.outstanding),
  }))

  const due = dueR.map((r) => ({ d: String(r.d), count: num(r.n) }))
  const horizon = addDays(today, 7)
  const fulfillment = {
    overdue: due.filter((x) => x.d < today).reduce((s, x) => s + x.count, 0),
    dueToday: due.find((x) => x.d === today)?.count ?? 0,
    next7: due.filter((x) => x.d > today && x.d <= horizon),
    avgHoursToShip: shipR[0]?.h === null || shipR[0]?.h === undefined ? null : num(shipR[0].h),
    cakeOrders: num(cakeR[0]?.cake),
    quickOrders: num(cakeR[0]?.quick),
  }

  const byStatus = statusR.map((r) => ({ status: String(r.status) as OrderStatus, count: num(r.n), revenue: num(r.revenue) }))
  const traffic = trafR[0] ?? {}
  const sessions = num(traffic.sessions)
  const f = funR[0] ?? {}
  const funnel: AnalyticsPayload['funnel'] = [
    { key: 'visit', sessions: num(f.visit) },
    { key: 'engaged', sessions: num(f.engaged) },
    { key: 'checkout', sessions: num(f.checkout) },
    { key: 'order', sessions: num(f.ordered) },
  ]
  const c = cartR[0] ?? {}
  const carts = num(c.carts)
  const abandoned = num(c.abandoned)

  const weekday = Array<number>(7).fill(0)
  const hour = Array<number>(24).fill(0)
  for (const r of trendR) {
    weekday[num(r.dow)] += num(r.n)
    hour[num(r.h)] += num(r.n)
  }

  return {
    generatedAt: now.toISOString(),
    rangeDays: days,
    today,
    revenue: { ...buildRevenue(daily, today), ledger: buildLedger(daily, today, days) },
    orders: { byStatus, total: byStatus.reduce((s, x) => s + x.count, 0), fulfillment },
    traffic: {
      visitors: num(traffic.visitors),
      sessions,
      pageViews: num(traffic.page_views),
      newVisitors: num(newR[0]?.new_v),
      returningVisitors: num(newR[0]?.ret_v),
      daily: sessR.map((r) => ({ d: String(r.d), sessions: num(r.sessions), visitors: num(r.visitors) })),
    },
    funnel,
    conversionRate: sessions > 0 ? num(f.ordered) / sessions : 0,
    cart: { carts, converted: num(c.converted), abandoned, abandonmentRate: carts > 0 ? abandoned / carts : 0, abandonedValue: num(c.abandoned_value) },
    products: {
      topSold: soldR.map((r) => ({ key: String(r.k), name: String(r.name), qty: num(r.qty), revenue: num(r.revenue) })),
      engagement: engR.map((r) => {
        const views = num(r.views)
        const adds = num(r.adds)
        return { productId: String(r.product_id), name: String(r.name), views, adds, addRate: views > 0 ? Math.min(1, adds / views) : 0 }
      }),
    },
    trends: { weekday, hour },
  }
}
