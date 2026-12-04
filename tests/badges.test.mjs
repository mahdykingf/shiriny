import test from 'node:test'
import assert from 'node:assert/strict'
import { ALL_BADGES, computeBadges, VIP_SPENT } from '../lib/badges.ts'
import { isAvatarIcon, AVATAR_ICONS } from '../lib/avatar.ts'

const ids = (s) => computeBadges(s).map((b) => b.id)

test('عضو جدید بدون سفارش فقط نشان عضویت دارد', () => {
  assert.deepEqual(ids({ orders: 0, spent: 0, customOrders: 0, invited: 0 }), ['member'])
})

test('نشان‌ها از روی سفارش‌ها و دعوت‌ها کسب می‌شود', () => {
  assert.deepEqual(ids({ orders: 1, spent: 400_000, customOrders: 0, invited: 0 }), ['member', 'first_order'])
  assert.ok(ids({ orders: 3, spent: 1, customOrders: 0, invited: 0 }).includes('loyal'))
  assert.ok(ids({ orders: 1, spent: 1, customOrders: 1, invited: 0 }).includes('designer'))
  assert.ok(ids({ orders: 0, spent: 0, customOrders: 0, invited: 2 }).includes('inviter'))
  assert.ok(!ids({ orders: 5, spent: VIP_SPENT - 1, customOrders: 0, invited: 0 }).includes('vip'))
  assert.ok(ids({ orders: 5, spent: VIP_SPENT, customOrders: 0, invited: 0 }).includes('vip'))
  assert.equal(ALL_BADGES.length, 6)
})

test('آیکون‌های آواتار فقط از فهرست مجاز', () => {
  for (const i of AVATAR_ICONS) assert.ok(isAvatarIcon(i.id))
  for (const bad of ['', '../x', '<script>', 'CUPCAKE', null, undefined, 3, {}]) assert.equal(isAvatarIcon(bad), false)
})
