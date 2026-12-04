/**
 * دسترسی‌های همکاران پنل مدیریت. «مالک» (حساب ADMIN_USERNAME در متغیرهای محیطی) همیشه همه‌چیز دارد
 * و فقط مالک می‌تواند همکاران را بسازد/ویرایش کند و گزارش فعالیت‌ها را ببیند (برای جلوگیری از ارتقای دسترسی).
 */
export const PERMISSIONS = [
  { id: 'orders', label: 'سفارش‌ها', hint: 'مشاهده، تغییر وضعیت، تسویه و دیدن کد تحویل' },
  { id: 'orders_reject', label: 'رد سفارش و بازگشت وجه', hint: 'پول پرداخت‌شده را به کیف پول مشتری برمی‌گرداند' },
  { id: 'products', label: 'محصولات و استودیو', hint: 'محصولات، موجودی، عکس‌ها و گزینه‌های ساخت کیک' },
  { id: 'promos', label: 'کدهای تخفیف', hint: 'ساخت و ویرایش کد تخفیف' },
  { id: 'users', label: 'فهرست کاربران', hint: 'نام، شماره، تاریخ ثبت‌نام، تعداد سفارش (بدون جزئیات مالی)' },
  { id: 'user_finance', label: 'جزئیات مالی کاربر', hint: 'کلیک روی کاربر: کیف پول، پرداخت‌ها، سفارش‌های لغو/پرداخت‌شده و ناهمخوانی‌ها' },
  { id: 'wallet', label: 'تغییر دستی کیف پول', hint: 'افزایش یا کاهش موجودی هر مشتری' },
  { id: 'lucky', label: 'قرعه‌کشی و گردونه', hint: 'تنظیم جایزه‌ها و برنده‌ها' },
  { id: 'support', label: 'پشتیبانی', hint: 'تیکت‌ها و چت زنده' },
  { id: 'analytics', label: 'داشبورد تحلیلی', hint: 'آمار فروش و بازدید' },
] as const

export type Permission = (typeof PERMISSIONS)[number]['id']
export const ALL_PERMISSIONS: Permission[] = PERMISSIONS.map((p) => p.id)
export const isPermission = (x: unknown): x is Permission => typeof x === 'string' && (ALL_PERMISSIONS as string[]).includes(x)

/** نقش‌های آماده؛ بعد از انتخاب، تیک دسترسی‌ها را می‌شود دلخواه تغییر داد («سفارشی» برای نقش با نام دلخواه). */
export const ROLE_PRESETS: { id: string; label: string; perms: Permission[] }[] = [
  { id: 'manager', label: 'مدیر', perms: [...ALL_PERMISSIONS] },
  { id: 'orders', label: 'مسئول سفارش‌ها', perms: ['orders', 'products'] },
  { id: 'support', label: 'پشتیبان', perms: ['support', 'orders', 'users'] },
  { id: 'accountant', label: 'حسابدار', perms: ['orders', 'users', 'user_finance', 'analytics'] },
  { id: 'custom', label: 'سفارشی', perms: [] },
]

export function roleLabel(role: string, custom = '') {
  return custom.trim() || ROLE_PRESETS.find((r) => r.id === role)?.label || 'همکار'
}
