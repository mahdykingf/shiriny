import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PRODUCT_IMAGES, addImages, isRemovedDefaultImage, makeCover, moveImage, productImages, removeImage, splitImages, withCleanImages } from '../lib/gallery.ts'

test('محصول قدیمی با یک عکس: همان یک عکس، بدون خطا', () => {
  assert.deepEqual(productImages({ image: '/images/cookies.webp' }), ['/images/cookies.webp'])
  assert.deepEqual(productImages({ image: '/images/cookies.webp', gallery: undefined }), ['/images/cookies.webp'])
})

test('کاور اول است، گالریِ قدیمی (زاویه‌های ۳۶۰°) به‌ترتیب بعد از آن، تکراری‌ها حذف', () => {
  assert.deepEqual(productImages({ image: '/a', gallery: ['/b', '/a', '/c', '', '/b'] }), ['/a', '/b', '/c'])
})

test('داده‌ی خراب (غیررشته/غیرآرایه) crash نمی‌کند', () => {
  assert.deepEqual(productImages({ image: '/a', gallery: 'x' }), ['/a'])
  assert.deepEqual(productImages({ image: '/a', gallery: [1, null, '/b'] }), ['/a', '/b'])
})

test('سقف تعداد عکس', () => {
  const many = Array.from({ length: 30 }, (_, i) => `/i${i}`)
  assert.equal(productImages({ image: many[0], gallery: many.slice(1) }).length, MAX_PRODUCT_IMAGES)
  assert.equal(splitImages(many).gallery.length, MAX_PRODUCT_IMAGES - 1)
})

test('splitImages: اول = کاور، فهرست خالی ⇒ بدون تصویر (نه عکس پیش‌فرض)، تک‌عکسی ⇒ بدون gallery', () => {
  assert.deepEqual(splitImages(['/a', '/b', '/c']), { image: '/a', gallery: ['/b', '/c'] })
  assert.deepEqual(splitImages(['/a']), { image: '/a' })
  assert.deepEqual(splitImages([]), { image: '' })
})

test('تعیین کاور: عکس می‌رود اول و ترتیب بقیه حفظ می‌شود', () => {
  assert.deepEqual(makeCover(['/a', '/b', '/c', '/d'], 2), ['/c', '/a', '/b', '/d'])
  assert.deepEqual(makeCover(['/a', '/b'], 0), ['/a', '/b'])
})

test('تغییر ترتیب و اندیس نامعتبر', () => {
  assert.deepEqual(moveImage(['/a', '/b', '/c'], 0, 2), ['/b', '/c', '/a'])
  assert.deepEqual(moveImage(['/a', '/b', '/c'], 2, 1), ['/a', '/c', '/b'])
  const l = ['/a', '/b']
  assert.equal(moveImage(l, 5, 0), l)
  assert.equal(moveImage(l, 0, -1), l)
  assert.equal(moveImage(l, 0.5, 1), l)
})

test('حذف: هر عکسی (حتی آخرین) قابل حذف است و چیزی جایگزینش نمی‌شود', () => {
  assert.deepEqual(removeImage(['/a', '/b', '/c'], 1), ['/a', '/c'])
  assert.deepEqual(removeImage(['/a', '/b'], 0), ['/b']) // با حذف کاور، عکس بعدی کاور می‌شود
  assert.deepEqual(removeImage(['/a'], 0), []) // حذف تک‌عکس ⇒ فهرست خالی
  assert.deepEqual(splitImages(removeImage(['/a'], 0)), { image: '' }) // ⇒ ذخیره به‌صورت «بدون تصویر»
  assert.equal(removeImage(['/a', '/b'], 9).length, 2)
})

test('تصویر پیش‌فرض قدیمی (کیک صورتی) در هر شکلی شناسایی و هرگز نگه‌داشته نمی‌شود', () => {
  for (const u of ['/images/cake-strawberry.webp', '/images/cake-strawberry.png', '/images/Cake-Strawberry.JPG', 'https://x.ir/images/cake-strawberry.webp?v=2']) assert.equal(isRemovedDefaultImage(u), true, u)
  for (const u of ['/images/cookies.webp', '/images/studio/tex-strawberry.webp', '/api/img/abc', '', null, undefined, 5]) assert.equal(isRemovedDefaultImage(u), false, String(u))
  assert.deepEqual(productImages({ image: '/images/cake-strawberry.webp', gallery: ['/b'] }), ['/b'])
  assert.deepEqual(productImages({ image: '/images/cake-strawberry.webp' }), [])
  assert.deepEqual(addImages(['/a'], ['/images/cake-strawberry.webp', '/b']), { list: ['/a', '/b'], added: 1, duplicates: 0, overflow: 0 })
})

test('withCleanImages: کاورِ پیش‌فرض حذف ⇒ عکس بعدی کاور؛ بدون عکس ⇒ image خالی و بدون gallery؛ سایر فیلدها دست‌نخورده', () => {
  const base = { id: 'p1', name: 'x', price: 1 }
  assert.deepEqual(withCleanImages({ ...base, image: '/images/cake-strawberry.webp', gallery: ['/b', '/c'] }), { ...base, image: '/b', gallery: ['/c'] })
  assert.deepEqual(withCleanImages({ ...base, image: '/images/cake-strawberry.webp' }), { ...base, image: '' })
  assert.deepEqual(withCleanImages({ ...base, image: '', gallery: [] }), { ...base, image: '' })
  assert.deepEqual(withCleanImages({ ...base, image: '/a' }), { ...base, image: '/a' })
})

test('افزودن: تکراری و مازاد بر سقف شمارش می‌شود', () => {
  const r = addImages(['/a', '/b'], ['/b', '/c', ''])
  assert.deepEqual(r, { list: ['/a', '/b', '/c'], added: 1, duplicates: 1, overflow: 0 })
  const full = Array.from({ length: MAX_PRODUCT_IMAGES }, (_, i) => `/i${i}`)
  const o = addImages(full, ['/x', '/y'])
  assert.equal(o.list.length, MAX_PRODUCT_IMAGES)
  assert.equal(o.overflow, 2)
  assert.equal(o.added, 0)
})
