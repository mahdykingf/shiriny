import type { NextRequest } from 'next/server'
import { db } from './db'

/**
 * IP کلاینت. Nginx این هدرها را خودش تنظیم می‌کند (deploy/nginx-shayesteh.conf) و کلاینت نمی‌تواند جعلشان کند:
 *   x-real-ip ← «آخرین» عنصر x-forwarded-for (نزدیک‌ترین پراکسی مورد اعتماد؛ عنصر اول را کلاینت می‌تواند بسازد)
 */
export function clientIp(req: NextRequest) {
  const h = req.headers
  const real = h.get('x-real-ip')?.trim()
  if (real) return real
  const xff = h.get('x-forwarded-for')?.split(',')
  return xff?.[xff.length - 1]?.trim() || 'unknown'
}

/**
 * تعداد رخدادهای ثبت‌شده برای key در بازهٔ اخیر. در خطای دیتابیس پیش‌فرض 0 برمی‌گرداند (fail-open تا سایت قفل نشود).
 * failClosed=true (برای ورود مدیر): در خطای دیتابیس «سقف پر» فرض می‌شود تا با خراب‌کردن دیتابیس، محدودیت دور زده نشود.
 */
export async function hitCount(key: string, windowSec: number, failClosed = false) {
  try {
    const sql = await db()
    const r = await sql`SELECT count(*)::int AS n FROM rate_limits WHERE key = ${key} AND at > now() - (${windowSec}::int * interval '1 second')`
    return (r[0]?.n as number) ?? 0
  } catch {
    return failClosed ? Number.MAX_SAFE_INTEGER : 0
  }
}

export async function addHit(key: string) {
  try {
    const sql = await db()
    await sql`INSERT INTO rate_limits (key) VALUES (${key})`
    await maybeCleanup(sql)
  } catch {
    /* ignore */
  }
}

async function maybeCleanup(sql: Awaited<ReturnType<typeof db>>) {
  if (Math.random() < 0.02) await sql`DELETE FROM rate_limits WHERE at < now() - interval '1 day'`
}

/**
 * شمارش و ثبت در «یک» رفت‌وبرگشت به دیتابیس (قبلاً دو کوئری جدا بود).
 * اگر سقف پر شده باشد true برمی‌گرداند و رخداد جدید ثبت نمی‌شود. در خطای دیتابیس fail-open است.
 */
export async function limited(bucket: string, id: string, max: number, windowSec: number, opts?: { failClosed?: boolean }) {
  const key = `${bucket}:${id}`
  try {
    const sql = await db()
    const rows = await sql`
      WITH c AS (
        SELECT count(*)::int AS n FROM rate_limits
        WHERE key = ${key}::text AND at > now() - (${windowSec}::int * interval '1 second')
      ),
      i AS (
        INSERT INTO rate_limits (key) SELECT ${key}::text WHERE (SELECT n FROM c) < ${max}::int RETURNING 1
      )
      SELECT EXISTS (SELECT 1 FROM i) AS inserted`
    await maybeCleanup(sql)
    return !(rows[0]?.inserted as boolean)
  } catch {
    return opts?.failClosed === true
  }
}
