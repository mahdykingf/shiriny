import { REFERENCE_MAX_SIDE, type REFERENCE_MIME } from './cake'

export type ReferenceMime = (typeof REFERENCE_MIME)[number]

/** تشخیص نوع واقعی فایل از روی امضا (magic bytes)؛ به نام/Content-Type ادعاشده اعتماد نمی‌کنیم. SVG/GIF عمداً پذیرفته نمی‌شوند. */
export function sniffImage(buf: Buffer): ReferenceMime | null {
  if (buf.length > 24 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length > 30 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  return null
}

/**
 * ابعاد تصویر را فقط از سرآیند می‌خواند (بدون رمزگشایی کامل).
 * هدف: جلوگیری از «بمب رمزگشایی» — فایل کم‌حجمی که ابعاد غول‌پیکر دارد و مرورگر مدیر را هنگام نمایش از کار می‌اندازد.
 */
export function imageSize(buf: Buffer, mime: ReferenceMime): { w: number; h: number } | null {
  try {
    if (mime === 'image/png') {
      if (buf.subarray(12, 16).toString('latin1') !== 'IHDR') return null
      return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
    }
    if (mime === 'image/jpeg') {
      let i = 2
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) {
          i++
          continue
        }
        const m = buf[i + 1]
        if (m === 0xff) {
          i++
          continue
        }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
          i += 2
          continue
        }
        i += 2 + buf.readUInt16BE(i + 2)
      }
      return null
    }
    const kind = buf.subarray(12, 16).toString('latin1')
    if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff }
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21)
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }
    }
    if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) }
    return null
  } catch {
    return null
  }
}

export function sizeIsSane(size: { w: number; h: number } | null) {
  return Boolean(size && size.w > 0 && size.h > 0 && size.w <= REFERENCE_MAX_SIDE && size.h <= REFERENCE_MAX_SIDE)
}
