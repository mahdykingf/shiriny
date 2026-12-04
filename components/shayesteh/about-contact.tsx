import { Tilt } from './tilt'
import { Clock, Leaf, MapPin, Phone, ShieldCheck, Star } from 'lucide-react'
import { SITE } from '@/lib/site'
import { toFa } from '@/lib/format'

const VALUES = [
  { icon: ShieldCheck, title: 'ضمانت ۱۰۰٪ کیفیت', text: 'اگر راضی نبودید، سفارش شما را دوباره و رایگان آماده می‌کنیم.', color: 'bg-candy' },
  { icon: Leaf, title: 'مواد اولیه تازه', text: 'خامه، کره و میوه تازه که هر روز صبح از تامین‌کنندگان محلی اراک می‌رسند.', color: 'bg-mint' },
  { icon: Star, title: 'اصالت طعم', text: 'دستورهای خانوادگی که بیش از دو دهه در شایسته پخته شده‌اند.', color: 'bg-butter' },
]

export function AboutContact() {
  return (
    <>
      <section id="about" className="scroll-mt-24 bg-cream pb-16 md:pb-24">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-3d text-center font-display text-4xl md:text-6xl">چرا شایسته؟</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {VALUES.map((v, i) => (
              <Tilt
                key={v.title}
                className={`rounded-[2rem] p-6 soft-shadow md:p-7 ${v.color} ${i === 1 ? 'md:-translate-y-4' : ''}`}
              >
                <span className="flex size-12 items-center justify-center rounded-full bg-white">
                  <v.icon className="size-6" aria-hidden />
                </span>
                <h3 className="mt-5 font-display text-2xl">{v.title}</h3>
                <p className="mt-2 leading-7">{v.text}</p>
              </Tilt>
            ))}
          </div>
        </div>
      </section>

      <section id="contact" className="scroll-mt-24 bg-cream pb-16 md:pb-24">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 md:grid-cols-3">
          <Tilt className="rounded-[2rem] bg-white p-6 soft-shadow">
            <MapPin className="size-7" aria-hidden />
            <h3 className="mt-3 font-bold">آدرس</h3>
            <p className="mt-1 leading-7 text-muted-foreground">{SITE.address}، {SITE.name}</p>
          </Tilt>
          <Tilt className="rounded-[2rem] bg-white p-6 soft-shadow">
            <Phone className="size-7" aria-hidden />
            <h3 className="mt-3 font-bold">تلفن سفارش</h3>
            <p className="mt-1 text-muted-foreground" dir="ltr">
              <a href={`tel:${SITE.phoneTel}`} className="underline-offset-4 hover:underline">
                {SITE.phoneDisplay}
              </a>
            </p>
          </Tilt>
          <Tilt className="rounded-[2rem] bg-white p-6 soft-shadow">
            <Clock className="size-7" aria-hidden />
            <h3 className="mt-3 font-bold">ساعات کاری</h3>
            <p className="mt-1 leading-7 text-muted-foreground">شنبه تا پنجشنبه، ساعت {toFa(SITE.openHour)} تا {toFa(SITE.closeHour)} — جمعه‌ها تعطیل</p>
          </Tilt>
        </div>
      </section>
    </>
  )
}
