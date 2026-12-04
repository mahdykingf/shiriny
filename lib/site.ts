// منبع واحد اطلاعات سایت (متادیتا، JSON-LD، sitemap، بخش تماس).
// ⚠️ قبل از انتشار، phone و address را با اطلاعات واقعی تطبیق دهید.
import { WORKSHOP } from './delivery'

/** دامنهٔ اصلی؛ با NEXT_PUBLIC_SITE_URL قابل تغییر است (بدون اسلش پایانی). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://shirinyshayeste.ir').replace(/\/+$/, '')

export const SITE = {
  name: 'شیرینی‌پزی شایسته',
  city: 'اراک',
  description:
    'شیرینی‌پزی شایسته اراک — کیک تولد سفارشی، شیرینی تر و خشک، کاپ‌کیک و دسر با ضمانت ۱۰۰٪ کیفیت و تازگی. استودیوی ساخت کیک آنلاین.',
  address: 'اراک، خیابان شهید بهشتی، نبش کوچه گلستان',
  /** نمایش فارسی و شمارهٔ بین‌المللی برای tel: */
  phoneDisplay: '۰۸۶-۳۲۲۲۰۰۰۰',
  phoneTel: '+988632220000',
  /** ساعت کار از همان WORKSHOP (منبع حقیقت قوانین تحویل) خوانده می‌شود تا هیچ‌جا ناهمخوان نشود */
  openHour: WORKSHOP.openHour,
  closeHour: WORKSHOP.closeHour,
} as const

/** نماد اعتماد (enamad): مقدارها را از پنل enamad.ir بردارید و در متغیرهای محیطی بگذارید. */
export const ENAMAD = {
  id: process.env.NEXT_PUBLIC_ENAMAD_ID || '',
  code: process.env.NEXT_PUBLIC_ENAMAD_CODE || '',
}
