/** نشان‌های مشتری: از روی سفارش‌ها و دعوت‌ها «محاسبه» می‌شوند (ذخیره نمی‌شوند؛ پس هیچ‌وقت با داده‌ها ناهمخوان نمی‌شوند). */
export type ProfileStats = {
  /** سفارش‌های ردنشده */
  orders: number
  /** جمع مبلغ سفارش‌های ردنشده (تومان) */
  spent: number
  customOrders: number
  invited: number
}

export type BadgeId = 'member' | 'first_order' | 'loyal' | 'vip' | 'designer' | 'inviter'
export type Badge = { id: BadgeId; label: string; hint: string }

export const LOYAL_ORDERS = 3
export const VIP_SPENT = 5_000_000

const DEFS: (Badge & { earned: (s: ProfileStats) => boolean })[] = [
  { id: 'member', label: 'عضو شایسته', hint: 'ثبت‌نام در شیرینی‌پزی شایسته', earned: () => true },
  { id: 'first_order', label: 'اولین سفارش', hint: 'ثبت اولین سفارش', earned: (s) => s.orders >= 1 },
  { id: 'loyal', label: 'مشتری وفادار', hint: `ثبت حداقل ${LOYAL_ORDERS} سفارش`, earned: (s) => s.orders >= LOYAL_ORDERS },
  { id: 'designer', label: 'طراح کیک', hint: 'ثبت یک کیک سفارشی از استودیو', earned: (s) => s.customOrders >= 1 },
  { id: 'inviter', label: 'دعوت‌کننده', hint: 'دعوت حداقل یک دوست با کد دعوت', earned: (s) => s.invited >= 1 },
  { id: 'vip', label: 'مشتری ویژه', hint: 'جمع خرید بیش از ۵ میلیون تومان', earned: (s) => s.spent >= VIP_SPENT },
]

export const ALL_BADGES: Badge[] = DEFS.map(({ id, label, hint }) => ({ id, label, hint }))

/** فقط نشان‌های کسب‌شده، به ترتیب تعریف */
export function computeBadges(s: ProfileStats): Badge[] {
  return DEFS.filter((d) => d.earned(s)).map(({ id, label, hint }) => ({ id, label, hint }))
}
