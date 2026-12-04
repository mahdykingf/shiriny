import type { BuilderOption, CategoryId, Product } from './types'

/** درصد بیعانهٔ کیک سفارشی (استودیو) که هنگام ثبت سفارش دریافت می‌شود */
export const DEPOSIT_PERCENT = 50
/** حداقل مبلغ خرید (جمع سفارش قبل از تخفیف امتیاز) */
export const MIN_ORDER = 400_000
/** امتیاز هدیه برای کاربر جدید */
export const WELCOME_POINTS = 20
export const POINT_VALUE = 500 // toman discount per point
export const POINTS_PER_TOMAN = 1 / 10_000
export const CUSTOM_DESIGN_BONUS = 50
/** هدیهٔ کیف پول برای کسی که با کد دعوت دیگری ثبت‌نام می‌کند (تومان) */
export const INVITE_BONUS = 30_000

/**
 * بیعانهٔ کیک سفارشی = ۵۰٪ مبلغ کل (گرد شده به بالا تا «بیعانه + مانده = کل» همیشه دقیق باشد).
 * هزینه‌های جانبی (پیک، اضافه‌وزن، تخفیف مدیر) بعداً در «ریز تسویه» به مانده اضافه/کم می‌شود و بیعانه را تغییر نمی‌دهد.
 */
export function calcDeposit(total: number) {
  const t = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0
  return Math.ceil((t * DEPOSIT_PERCENT) / 100)
}

/** دسته‌ها؛ عمداً «تصویر» ندارند تا هیچ عکسی به‌عنوان پیش‌فرض دسته روی محصولات ننشیند. */
export const CATEGORIES: { id: CategoryId; name: string; short: string; color: string }[] = [
  { id: 'cakes', name: 'کیک‌های تولد', short: 'کیک تولد', color: 'bg-candy' },
  { id: 'pastries', name: 'شیرینی‌های تر، خشک و کوکی', short: 'شیرینی و کوکی', color: 'bg-butter' },
  { id: 'desserts', name: 'کاپ‌کیک و دسرهای خاص', short: 'کاپ‌کیک و دسر', color: 'bg-mint' },
  { id: 'addons', name: 'شمع، فشفشه، تاج و لوازم جشن', short: 'لوازم جشن', color: 'bg-peach' },
]

export const SEED_PRODUCTS: Product[] = [
  { id: 'p1', name: 'کیک تولد توت‌فرنگی', category: 'cakes', price: 1_450_000, stock: 6, image: '', description: 'اسفنج وانیلی، خامه تازه و توت‌فرنگی فصل — ۱.۵ کیلو', badge: 'پرفروش' },
  { id: 'p2', name: 'کیک شکلاتی دریپ', category: 'cakes', price: 1_690_000, stock: 4, image: '/images/cake-chocolate.webp', description: 'اسفنج کاکائو، گاناش شکلات تلخ بلژیکی — ۱.۵ کیلو', badge: 'جدید' },
  { id: 'p3', name: 'کوکی شکلات‌چیپسی', category: 'pastries', price: 320_000, oldPrice: 400_000, stock: 30, image: '/images/cookies.webp', description: 'بسته ۸ عددی کوکی تازه با تکه‌های درشت شکلات', unit: 'count', unitValue: 8 },
  { id: 'p4', name: 'شیرینی تر مخلوط', category: 'pastries', price: 580_000, stock: 18, image: '/images/pastries.webp', description: 'یک کیلو شیرینی تر خامه‌ای با خامه محلی اراک', unit: 'kg', unitValue: 1 },
  { id: 'p5', name: 'کاپ‌کیک پاستلی', category: 'desserts', price: 390_000, stock: 20, image: '/images/cupcakes.webp', description: 'جعبه ۶ عددی کاپ‌کیک با فراستینگ رنگی', badge: 'خوشمزه', unit: 'count', unitValue: 6 },
  { id: 'p6', name: 'تیرامیسو لیوانی', category: 'desserts', price: 185_000, oldPrice: 215_000, stock: 15, image: '/images/dessert-cup.webp', description: 'ماسکارپونه، قهوه اسپرسو و پودر کاکائو', unit: 'count', unitValue: 1 },
  { id: 'p7', name: 'پک لوازم جشن', category: 'addons', price: 145_000, stock: 40, image: '/images/party-addons.webp', description: 'شمع رنگی، تاج طلایی و ۴ فشفشه کیک' },
]

const S = '/images/studio/'

export const SEED_OPTIONS: BuilderOption[] = [
  // قیمت پایه = قیمت کامل یک کیک یک‌طبقهٔ ۱٫۵ کیلویی با همان طعم
  { id: 'b-vanilla', group: 'base', name: 'وانیلی', price: 900_000, color: '#f6dca0', image: S + 'tex-sponge-vanilla.webp' },
  { id: 'b-choco', group: 'base', name: 'شکلاتی', price: 1_000_000, color: '#6b3a24', image: S + 'tex-sponge-chocolate.webp' },
  { id: 'b-red', group: 'base', name: 'ردولوت', price: 1_100_000, color: '#b3263a', image: S + 'tex-sponge-redvelvet.webp' },
  { id: 'b-carrot', group: 'base', name: 'هویج و گردو', price: 1_050_000, color: '#d68a45', image: S + 'tex-sponge-carrot.webp' },

  // شکل کیک (meta: round | square | rect). قیمت مابه‌التفاوت قالب است و از پنل مدیر (گزینه‌های استودیو ← شکل کیک) قابل ویرایش است.
  { id: 's-round', group: 'shape', name: 'گرد', price: 0, color: '#fbe7d6', meta: 'round', note: 'شکل کلاسیک؛ بدون هزینهٔ اضافه' },
  { id: 's-square', group: 'shape', name: 'مربعی', price: 120_000, color: '#fbe7d6', meta: 'square', note: 'مناسب طرح‌های مدرن و نوشته‌های بزرگ' },
  { id: 's-rect', group: 'shape', name: 'مستطیلی', price: 200_000, color: '#fbe7d6', meta: 'rect', note: 'مناسب مهمانی‌های شلوغ؛ برش آسان‌تر' },

  { id: 'l-1', group: 'layers', name: 'یک طبقه', price: 0, color: '#fbe7d6', meta: '1', note: '≈ ۱٫۵ کیلوگرم • ۸ تا ۱۰ نفر' },
  { id: 'l-2', group: 'layers', name: 'دو طبقه', price: 650_000, color: '#fbe7d6', meta: '2', note: '≈ ۳ کیلوگرم • ۱۶ تا ۲۰ نفر' },
  { id: 'l-3', group: 'layers', name: 'سه طبقه', price: 1_300_000, color: '#fbe7d6', meta: '3', note: '≈ ۴٫۵ کیلوگرم • ۲۵ تا ۳۰ نفر' },

  { id: 'f-cream', group: 'filling', name: 'خامه و موز', price: 0, color: '#fff3d6', image: S + 'tex-fill-cream.webp' },
  { id: 'f-nutella', group: 'filling', name: 'نوتلا', price: 180_000, color: '#5a2f1c', image: S + 'tex-fill-nutella.webp' },
  { id: 'f-berry', group: 'filling', name: 'مربای توت', price: 140_000, color: '#d94a6a', image: S + 'tex-fill-berry.webp' },
  { id: 'f-pistachio', group: 'filling', name: 'کرم پسته', price: 260_000, color: '#9bc46a', image: S + 'tex-fill-pistachio.webp' },

  { id: 'fr-white', group: 'frosting', name: 'خامه سفید', price: 0, color: '#fffaf3', image: S + 'tex-white-cream.webp' },
  { id: 'fr-pink', group: 'frosting', name: 'صورتی پاستلی', price: 60_000, color: '#f7b6cc', image: S + 'tex-pink-cream.webp' },
  { id: 'fr-mint', group: 'frosting', name: 'نعنایی', price: 60_000, color: '#b6e5cf', image: S + 'tex-frosting-mint.webp' },
  { id: 'fr-butter', group: 'frosting', name: 'کره‌ای زرد', price: 60_000, color: '#ffe39a', image: S + 'tex-frosting-yellow.webp' },
  { id: 'fr-choco', group: 'frosting', name: 'گاناش شکلات', price: 120_000, color: '#4a2516', image: S + 'tex-ganache.webp' },

  { id: 'd-none', group: 'drip', name: 'بدون دریپ', price: 0, color: 'transparent' },
  { id: 'd-choco', group: 'drip', name: 'دریپ شکلات', price: 90_000, color: '#3b1d10', image: S + 'tex-ganache.webp' },
  { id: 'd-caramel', group: 'drip', name: 'دریپ کارامل', price: 90_000, color: '#c9832e', image: S + 'tex-caramel-drip.webp' },
  { id: 'd-white', group: 'drip', name: 'دریپ شکلات سفید', price: 90_000, color: '#fff6e6', image: S + 'tex-white-choc-drip.webp' },

  { id: 't-berry', group: 'topping', name: 'توت‌فرنگی تازه', price: 120_000, color: '#e23b4e', meta: 'berry', image: S + 'cut-strawberries.webp' },
  { id: 't-sprinkle', group: 'topping', name: 'خامه و اسپرینکل رنگی', price: 50_000, color: '#7ac7e8', meta: 'sprinkle', image: S + 'cut-sprinkle-swirl.webp' },
  { id: 't-macaron', group: 'topping', name: 'ترافل شکلاتی', price: 160_000, color: '#6b3a24', meta: 'truffle', image: S + 'cut-truffle-dark.webp' },
  { id: 't-gold', group: 'topping', name: 'ترافل طلایی', price: 80_000, color: '#e6b422', meta: 'ball', image: S + 'cut-truffle-gold.webp' },

  { id: 'a-candle', group: 'addon', name: 'شمع رنگی', price: 30_000, color: '#ffd23f', meta: 'candle', image: S + 'cut-candle-yellow.webp' },
  { id: 'a-sparkler', group: 'addon', name: 'فشفشه', price: 45_000, color: '#ffd23f', meta: 'sparkler', image: S + 'cut-sparklers.webp' },
  { id: 'a-crown', group: 'addon', name: 'تاج طلایی', price: 70_000, color: '#e6b422', meta: 'crown', image: S + 'cut-crown.webp' },
  { id: 'a-topper', group: 'addon', name: 'تاپر Happy Birthday', price: 55_000, color: '#e6b422', meta: 'topper', image: S + 'cut-topper.webp' },
]
