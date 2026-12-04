import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ALL_PERMISSIONS } from '../lib/permissions.ts'

const src = readFileSync(new URL('../components/shayesteh/admin-panel.tsx', import.meta.url), 'utf8')
const navSrc = src.slice(src.indexOf('const NAV = ['), src.indexOf('] as const satisfies'))
const items = [...navSrc.matchAll(/\{ id: '([a-z]+)', label: '([^']+)', icon: (\w+), perm: \[([^\]]*)\] \}/g)].map((m) => ({
  id: m[1],
  label: m[2],
  icon: m[3],
  perm: [...m[4].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]),
}))
const sections = [...navSrc.matchAll(/id: '(s-[a-z]+)', label: '([^']+)'/g)].map((m) => m[1])

test('منو: همهٔ امکانات مستقل‌اند و شناسه‌ها یکتا', () => {
  assert.deepEqual(items.map((i) => i.id), ['orders', 'products', 'options', 'users', 'wallet', 'promos', 'lucky', 'support', 'staff'])
  assert.equal(new Set(items.map((i) => i.id)).size, items.length)
  assert.equal(new Set(items.map((i) => i.label)).size, items.length)
  assert.equal(new Set(sections).size, sections.length)
})

test('منو: هر آیتم آیکون، برچسب و دسترسی معتبر دارد', () => {
  for (const it of items) {
    assert.ok(it.icon && it.label, it.id)
    assert.ok(it.perm.length > 0, it.id)
    for (const p of it.perm) assert.ok(p === 'owner' || ALL_PERMISSIONS.includes(p), `${it.id}: ${p}`)
  }
})

test('منو: هر آیتم محتوای خودش را رندر می‌کند و محتوایی بدون آیتم نیست', () => {
  const rendered = [...src.matchAll(/current\?\.id === '([a-z]+)'/g)].map((m) => m[1])
  assert.deepEqual([...new Set(rendered)].sort(), items.map((i) => i.id).sort())
})

test('همهٔ دسترسی‌های پنل (به‌جز رد سفارش) از منو یا داشبورد در دسترس‌اند', () => {
  const reachable = new Set(items.flatMap((i) => i.perm))
  reachable.add('analytics') // لینک «داشبورد تحلیلی» در منو
  reachable.add('orders_reject') // دکمهٔ رد سفارش داخل تب سفارش‌ها
  for (const p of ALL_PERMISSIONS) assert.ok(reachable.has(p), `دسترسی ${p} به هیچ بخشی وصل نیست`)
})

test('چیدمان RTL: ستون منو اولین فرزند flex (سمت راست) و کشوی موبایل از راست باز می‌شود', () => {
  assert.ok(src.indexOf('<aside') < src.indexOf('<div className="min-w-0 flex-1">'))
  assert.match(src, /right-0[^"]*slide-in-from-right/)
  assert.match(src, /aria-label="منوی امکانات"/)
  assert.match(src, /key === 'Escape'/)
  assert.match(src, /hashchange/)
  assert.ok(!src.includes('role="tablist"'), 'نوار افقی قدیمی باید حذف شده باشد')
})
