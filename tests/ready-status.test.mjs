import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ORDER_STATUSES, STATUS_FLOW, STATUS_LABEL, STATUS_COLOR, readyMessage } from '../lib/status.ts'

test('ترتیب و نام وضعیت‌ها دقیقاً طبق مشخصات است', () => {
  assert.deepEqual(ORDER_STATUSES, ['pending', 'baking', 'ready', 'shipped', 'rejected'])
  assert.deepEqual(STATUS_FLOW, ['pending', 'baking', 'ready', 'shipped'])
  assert.deepEqual(ORDER_STATUSES.map((s) => STATUS_LABEL[s]), ['منتظر تایید مغازه', 'در حال پخت', 'آماده تحویل', 'ارسال / تحویل شد', 'رد شده'])
  for (const s of ORDER_STATUSES) assert.ok(STATUS_COLOR[s], `رنگ وضعیت ${s}`)
})

test('«آماده تحویل» دقیقاً بعد از «در حال پخت» و قبل از «ارسال / تحویل شد» است', () => {
  const i = STATUS_FLOW.indexOf('ready')
  assert.equal(STATUS_FLOW[i - 1], 'baking')
  assert.equal(STATUS_FLOW[i + 1], 'shipped')
})

test('پیام آماده بودن بسته به روش تحویل', () => {
  assert.equal(readyMessage('pickup'), 'سفارش شما آماده است؛ برای تحویل مراجعه کنید.')
  assert.match(readyMessage('delivery'), /آماده است/)
})

test('عبارت «منتظر تسویه» در هیچ جای کد سایت نیست', () => {
  const hits = []
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      if (['node_modules', '.git', '.next', 'public', 'tests'].includes(f)) continue
      const p = join(dir, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(tsx?|mjs|json|sql)$/.test(f) && /منتظر\s+تسویه/.test(readFileSync(p, 'utf8'))) hits.push(p)
    }
  }
  walk(new URL('..', import.meta.url).pathname)
  assert.deepEqual(hits, [])
})

test('کد تحویل در تب پیگیری و پنل ادمین با متن خواسته‌شده نمایش داده می‌شود', () => {
  const tracker = readFileSync(new URL('../components/shayesteh/order-tracker.tsx', import.meta.url), 'utf8')
  assert.match(tracker, /در هنگام تحویل این کد را بخوانید/)
  assert.match(tracker, /order\.status === 'ready'/)
  const admin = readFileSync(new URL('../components/shayesteh/admin-panel.tsx', import.meta.url), 'utf8')
  assert.match(admin, /readyMessage\(order\.delivery\.method\)/)
})

test('API پیگیری کد تحویل را فقط برای سفارش «آماده تحویل» برمی‌گرداند', () => {
  const src = readFileSync(new URL('../app/api/track/route.ts', import.meta.url), 'utf8')
  assert.match(src, /o\.status === 'ready' && handoverCode/)
  assert.match(src, /const \{ handoverCode, \.\.\.rest \} = o/)
})
