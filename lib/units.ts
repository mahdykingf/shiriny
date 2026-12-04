// واحد محصول: کیلو، تعداد، یا بدون مقدار (مثلاً کیک و لوازم جشن)
import type { Product, ProductUnit } from './types'

const fa = new Intl.NumberFormat('fa-IR')
const toFa = (n: number) => fa.format(n)

export const UNIT_OPTIONS: { id: ProductUnit; label: string }[] = [
  { id: 'none', label: 'بدون مقدار' },
  { id: 'kg', label: 'کیلو' },
  { id: 'count', label: 'تعداد' },
]

/** مقدار را تمیز می‌کند: کیلو تا ۳ رقم اعشار و حداکثر ۱۰۰۰؛ تعداد عدد صحیح حداکثر ۱۰٬۰۰۰ */
export function cleanUnit(unit: unknown, value: unknown): { unit?: ProductUnit; unitValue?: number } {
  if (unit !== 'kg' && unit !== 'count') return {}
  const v = Number(value)
  if (!Number.isFinite(v) || v <= 0) return {}
  if (unit === 'kg') return { unit, unitValue: Math.min(1000, Math.round(v * 1000) / 1000) }
  const count = Math.min(10_000, Math.floor(v))
  return count >= 1 ? { unit, unitValue: count } : {}
}

/** متن نمایشی برای مشتری؛ اگر مقدار ثبت نشده باشد null */
export function unitText(p: Pick<Product, 'unit' | 'unitValue'>): string | null {
  if (!p.unit || p.unit === 'none' || !p.unitValue) return null
  if (p.unit === 'count') return `${toFa(p.unitValue)} عدد`
  if (p.unitValue === 0.5) return 'نیم کیلو'
  return `${toFa(p.unitValue)} کیلو`
}

/** برچسب کنار قیمت، مثلاً «هر ۱ کیلو» یا «بسته ۸ عددی» */
export function unitPriceHint(p: Pick<Product, 'unit' | 'unitValue'>): string | null {
  const t = unitText(p)
  if (!t) return null
  return p.unit === 'kg' ? `هر ${t}` : `بسته ${t}ی`
}
