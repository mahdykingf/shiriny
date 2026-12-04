/** حجم تقریبی بایت‌های یک data-URL */
function dataUrlBytes(d: string) {
  return Math.ceil(((d.length - d.indexOf(',') - 1) * 3) / 4)
}

/**
 * فایل تصویر را کوچک می‌کند و به data-URL تبدیل می‌کند.
 * استاندارد فروشگاه: WebP، حداکثر ۸۰۰ پیکسل (ضلع بلندتر) و حجم زیر ۱۵۰ کیلوبایت.
 * اگر مرورگر خروجی WebP نداشته باشد، JPEG (یا PNG کوچک شفاف) برمی‌گردد.
 */
export function fileToDataUrl(file: File, maxSide = 800, quality = 0.82, maxBytes = 150_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('فقط فایل تصویر مجاز است.'))
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('تصویر معتبر نیست.'))
      img.onload = () => {
        let side = maxSide
        let best = ''
        for (let attempt = 0; attempt < 4; attempt++) {
          const scale = Math.min(1, side / Math.max(img.width, img.height))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(img.width * scale))
          canvas.height = Math.max(1, Math.round(img.height * scale))
          const ctx = canvas.getContext('2d')
          if (!ctx) return reject(new Error('مرورگر از بوم پشتیبانی نمی‌کند.'))
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

          const qualities = [quality, 0.72, 0.62, 0.52, 0.42]
          for (const q of qualities) {
            const webp = canvas.toDataURL('image/webp', q)
            if (webp.startsWith('data:image/webp')) {
              best = webp
              if (dataUrlBytes(webp) <= maxBytes) return resolve(webp)
            } else {
              // مرورگر WebP نمی‌سازد ⇒ JPEG؛ PNG شفاف و کوچک (تاپینگ) را PNG نگه می‌داریم
              if (file.type === 'image/png' && canvas.width * canvas.height < 400_000) return resolve(canvas.toDataURL('image/png'))
              const jpeg = canvas.toDataURL('image/jpeg', q)
              best = jpeg
              if (dataUrlBytes(jpeg) <= maxBytes) return resolve(jpeg)
            }
          }
          side = Math.round(side * 0.85) // هنوز بزرگ است؛ ابعاد را کمی کم کن و دوباره تلاش کن
        }
        resolve(best)
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export function isSafeImageUrl(url: string) {
  const u = url.trim()
  return u.startsWith('/') || /^https?:\/\//i.test(u) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(u)
}

/**
 * عکس را برای آپلود آماده می‌کند (عکس مدل کیک، عکس پروفایل).
 * - فرمت‌هایی که سرور خودش به WebP تبدیل می‌کند (JPEG/PNG/WebP/GIF/AVIF) و حجمشان مجاز است، «همان‌طور که هست» فرستاده می‌شود
 *   (کیفیت اصلی حفظ می‌شود؛ تبدیل نهایی به WebP و حذف متادیتا سمت سرور است).
 * - فایل خیلی بزرگ یا فرمتی که فقط مرورگر می‌خواند (مثلاً HEIC در سافاری): در مرورگر رمزگشایی، کوچک و به WebP/JPEG تبدیل می‌شود.
 * اعتبارسنجی اصلی همیشه سمت سرور است.
 */
const SERVER_CONVERTS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']

export async function fileToUploadBlob(file: File, maxSide = 2000, maxBytes = 3_500_000): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') throw new Error('فقط فایل عکس مجاز است.')
  if (file.size > 25_000_000) throw new Error('حجم فایل خیلی زیاد است (حداکثر ۲۵ مگابایت).')
  if (SERVER_CONVERTS.includes(file.type) && file.size <= maxBytes) return file

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('تصویر معتبر نیست یا مرورگر شما این فرمت را پشتیبانی نمی‌کند.'))
      el.src = url
    })
    let side = maxSide
    for (let attempt = 0; attempt < 4; attempt++) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('مرورگر از بوم پشتیبانی نمی‌کند.')
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      for (const q of [0.9, 0.8, 0.7, 0.55]) {
        const webp = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', q))
        const blob = webp && webp.type === 'image/webp' ? webp : await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q))
        if (blob && blob.size <= maxBytes) return blob
      }
      side = Math.round(side * 0.75)
    }
    throw new Error('حجم تصویر پس از فشرده‌سازی هنوز زیاد است؛ تصویر کوچک‌تری انتخاب کنید.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
