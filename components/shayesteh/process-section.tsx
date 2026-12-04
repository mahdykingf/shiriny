import { ChefHat, CreditCard, PhoneCall, ShoppingBag, Store } from 'lucide-react'
import { Tilt } from './tilt'
import { Toman } from '@/components/ui/toman'
import { DEPOSIT_PERCENT, MIN_ORDER } from '@/lib/seed'
import { toFa } from '@/lib/format'
import { CUSTOM_CAKE_ENABLED } from '@/lib/flags'

const STEPS = [
  { icon: ShoppingBag, title: 'ثبت سفارش', text: CUSTOM_CAKE_ENABLED ? 'محصول را انتخاب یا کیک خود را در استودیو طراحی کنید.' : 'محصول مورد نظرتان را از ویترین و فروشگاه انتخاب کنید.', color: 'bg-candy' },
  {
    icon: CreditCard,
    title: 'پرداخت',
    text: <>با کیف پول یا حضوری در مغازه{CUSTOM_CAKE_ENABLED ? <>؛ برای کیک سفارشی {toFa(DEPOSIT_PERCENT)}٪ بیعانه</> : null}. حداقل خرید <Toman value={MIN_ORDER} />.</>,
    color: 'bg-butter',
  },
  { icon: Store, title: 'بررسی و تایید', text: 'سفارش شما توسط مغازه بررسی و تایید می‌شود.', color: 'bg-mint' },
  { icon: ChefHat, title: 'پخت در یک روز کاری', text: 'آشپزخانه ما سفارش را با مواد تازه آماده می‌کند.', color: 'bg-peach' },
  { icon: PhoneCall, title: 'تماس و تسویه', text: 'برای هماهنگی ساعت تحویل و تسویه نهایی با شما تماس می‌گیریم.', color: 'bg-white' },
]

export function ProcessSection() {
  return (
    <section className="bg-cream pb-16 md:pb-24">
      <div className="mx-auto max-w-6xl px-4">
        <div className="rounded-[2.5rem] bg-cocoa p-6 text-cream md:p-12">
          <h2 className="text-balance font-display text-3xl md:text-5xl">مسیر سفارش شما، شفاف و مطمئن</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-5">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex">
                <Tilt className="relative w-full rounded-3xl bg-white/5 p-5">
                <span aria-hidden className="absolute end-5 top-4 font-display text-3xl text-white/20">{`۰${'۱۲۳۴۵'[i]}`}</span>
                <span className={`flex size-12 items-center justify-center rounded-2xl text-cocoa ${s.color}`}>
                  <s.icon className="size-6" aria-hidden />
                </span>
                <h3 className="mt-4 font-bold">{s.title}</h3>
                <p className="mt-1 text-sm leading-6 text-cream/70">{s.text}</p>
                </Tilt>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
