import test from 'node:test'
import assert from 'node:assert/strict'
import { convertToWebp, sniffImageKind, ImageConvertError } from '../lib/webp.ts'

let sharp
try {
  sharp = (await import('sharp')).default
} catch {
  /* sharp نصب نیست؛ تست‌ها رد می‌شوند */
}
const skip = !sharp && 'sharp نصب نیست (pnpm install)'

const noise = (w, h) => {
  const buf = Buffer.alloc(w * h * 3)
  for (let i = 0; i < buf.length; i++) buf[i] = (i * 7 + ((i / 3) | 0) * 13) & 255
  return buf
}
// تصویر «شبیه عکس واقعی» (گرادیان نرم) برای تست سقف حجم؛ نویز تصادفی فشرده‌نشدنی است و واقعی نیست
const smooth = (w, h) => {
  const buf = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3
    buf[i] = (x * 255) / w
    buf[i + 1] = (y * 255) / h
    buf[i + 2] = ((x + y) * 127) / (w + h) + 60
  }
  return buf
}
const make = (fmt, w = 640, h = 480) => sharp(noise(w, h), { raw: { width: w, height: h, channels: 3 } })[fmt]().toBuffer()
const isWebp = (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'
const OPT = { maxSide: 1600, maxBytes: 900_000 }

test('هر فرمت ورودی (JPEG/PNG/WebP/GIF/AVIF) به WebP تبدیل می‌شود', { skip }, async () => {
  for (const fmt of ['jpeg', 'png', 'webp', 'gif', 'avif']) {
    const input = await make(fmt)
    assert.equal(sniffImageKind(input), fmt === 'jpeg' ? 'jpeg' : fmt, `sniff ${fmt}`)
    const out = await convertToWebp(input, OPT)
    assert.ok(isWebp(out.data), `${fmt} → webp`)
    assert.equal(out.width, 640)
  }
})

test('تصویر بزرگ کوچک می‌شود و کوچک هرگز بزرگ نمی‌شود', { skip }, async () => {
  const big = await make('jpeg', 3000, 2000)
  const out = await convertToWebp(big, OPT)
  assert.equal(Math.max(out.width, out.height), 1600)
  const small = await make('png', 200, 100)
  const o2 = await convertToWebp(small, OPT)
  assert.deepEqual([o2.width, o2.height], [200, 100])
})

test('سقف حجم رعایت می‌شود (کیفیت/ابعاد کم می‌شود)', { skip }, async () => {
  const input = await sharp(smooth(2400, 1800), { raw: { width: 2400, height: 1800, channels: 3 } }).png().toBuffer()
  const out = await convertToWebp(input, { maxSide: 2400, maxBytes: 20_000 })
  assert.ok(out.data.length <= 20_000, `size ${out.data.length}`)
  assert.ok(isWebp(out.data))
})

test('عکس پروفایل: مربع و برش مرکزی', { skip }, async () => {
  const input = await make('jpeg', 800, 400)
  const out = await convertToWebp(input, { maxSide: 384, maxBytes: 120_000, square: true })
  assert.deepEqual([out.width, out.height], [384, 384])
})

test('چرخش EXIF اعمال و متادیتا (EXIF/GPS) حذف می‌شود', { skip }, async () => {
  const input = await sharp(noise(400, 200), { raw: { width: 400, height: 200, channels: 3 } })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'secret-gps-owner' } })
    .withMetadata({ orientation: 6 })
    .toBuffer()
  assert.equal((await sharp(input).metadata()).orientation, 6, 'ورودی تست باید orientation=6 داشته باشد')
  const out = await convertToWebp(input, OPT)
  assert.deepEqual([out.width, out.height], [200, 400], 'جهت اصلاح شد')
  const meta = await sharp(out.data).metadata()
  assert.equal(meta.exif, undefined, 'EXIF نباید بماند')
  assert.ok(!out.data.includes(Buffer.from('secret-gps-owner')))
})

test('فایل غیرتصویری، SVG و فایل خراب رد می‌شود', { skip }, async () => {
  for (const bad of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), Buffer.from('MZ\x90\x00 این یک فایل اجرایی است'.padEnd(60, 'x')), Buffer.alloc(0)]) {
    await assert.rejects(() => convertToWebp(bad, OPT), (e) => e instanceof ImageConvertError && e.status === 415)
  }
  // امضای JPEG ولی محتوای خراب
  const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('garbage-garbage-garbage')])
  await assert.rejects(() => convertToWebp(broken, OPT), (e) => e instanceof ImageConvertError && e.status === 422)
})

test('بمب رمزگشایی (ابعاد غول‌پیکر) رد می‌شود', { skip }, async () => {
  const bomb = await sharp({ create: { width: 9000, height: 9000, channels: 3, background: '#fff' } }).png({ compressionLevel: 9 }).toBuffer()
  await assert.rejects(() => convertToWebp(bomb, OPT), (e) => e instanceof ImageConvertError)
})

test('PNG شفاف: شفافیت حفظ می‌شود', { skip }, async () => {
  const input = await sharp({ create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()
  const out = await convertToWebp(input, OPT)
  assert.equal((await sharp(out.data).metadata()).hasAlpha, true)
})
