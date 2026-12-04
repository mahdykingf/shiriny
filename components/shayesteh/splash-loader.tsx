'use client'

import { useEffect, useRef, useState } from 'react'
import { lockScroll } from '@/lib/scroll-lock'

const SEEN_KEY = 'sh-splash'
const MIN_MS = 2600 // حداقل زمان نمایش تا انیمیشن ساخت کیک کامل شود
const MAX_MS = 6000 // سقف انتظار؛ حتی اگر load دیر برسد، بعد از این بسته می‌شود
const fa = new Intl.NumberFormat('fa-IR')

// هر قطعهٔ کیک در بازهٔ [a, b] از پیشرفت (۰ تا ۱) ظاهر می‌شود
const st = (a: number, b: number) => ({ '--a': a, '--b': b }) as React.CSSProperties

const CONFETTI = Array.from({ length: 16 }, (_, i) => {
  const ang = (i / 16) * Math.PI * 2
  const r = 90 + (i % 3) * 28
  return {
    dx: Math.round(Math.cos(ang) * r),
    dy: Math.round(Math.sin(ang) * r) - 30,
    color: ['#e6b422', '#7ac7e8', '#e23b4e', '#9bc46a', '#f2b8cc', '#fff4ec'][i % 6],
    rot: (i * 47) % 180,
  }
})

/**
 * اسپلش ورود: کیک سه‌طبقه مرحله‌به‌مرحله ساخته می‌شود (طبقه‌ها فرود می‌آیند ← خامهٔ قیفی کشیده می‌شود ←
 * گیلاس ← شمع روشن می‌شود)، نام «شایسته» مثل خمیر داخل حروف بالا می‌آید، شمارندهٔ فارسی تا ۱۰۰ می‌رود،
 * در پایان کانفتی می‌پاشد و صفحه مثل دریچهٔ دایره‌ای بسته می‌شود.
 * فقط یک‌بار در هر نشست (sessionStorage)؛ prefers-reduced-motion = نمایش ثابت و کوتاه.
 */
export function SplashLoader() {
  const [gone, setGone] = useState(false)
  const [done, setDone] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const numRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let seen = false
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === '1'
    } catch {
      /* حالت خصوصی */
    }
    if (seen) {
      setGone(true)
      return
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const unlock = lockScroll()

    const start = performance.now()
    let loaded = document.readyState === 'complete'
    const onLoad = () => (loaded = true)
    if (!loaded) window.addEventListener('load', onLoad, { once: true })

    let raf = 0
    let finishing = false
    let closeTimer: ReturnType<typeof setTimeout> | undefined

    const paint = (p: number) => {
      root.style.setProperty('--p', String(p))
      if (numRef.current) numRef.current.textContent = fa.format(Math.round(p * 100))
    }

    const finish = () => {
      finishing = true
      paint(1)
      setDone(true)
      try {
        sessionStorage.setItem(SEEN_KEY, '1')
      } catch {
        /* نادیده */
      }
      closeTimer = setTimeout(() => {
        unlock()
        setGone(true)
      }, reduce ? 200 : 1250)
    }

    const tick = (now: number) => {
      const t = now - start
      // تا ۹۰٪ با زمان؛ ۱۰٪ آخر فقط وقتی صفحه واقعاً بارگذاری شده و حداقل زمان گذشته
      const timeP = Math.min(t / MIN_MS, 1)
      const p = loaded || t > MAX_MS ? timeP : Math.min(timeP, 0.9)
      paint(p)
      if (p >= 1 && !finishing) return finish()
      raf = requestAnimationFrame(tick)
    }

    if (reduce) {
      paint(1)
      closeTimer = setTimeout(finish, 400)
    } else {
      raf = requestAnimationFrame(tick)
    }

    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(closeTimer)
      window.removeEventListener('load', onLoad)
      unlock()
    }
  }, [])

  if (gone) return null

  return (
    <div ref={rootRef} className={`splash${done ? ' splash-done' : ''}`} role="status" aria-live="polite" aria-label="شیرینی‌پزی شایسته در حال آماده‌سازی">
      <div className="splash-glow" aria-hidden />
      <div className="splash-stage">
        <svg viewBox="0 0 240 230" className="splash-cake" aria-hidden>
          <defs>
            <linearGradient id="spl-gold" x1="0" x2="1">
              <stop offset="0" stopColor="#e7a860" />
              <stop offset="1" stopColor="#b8743a" />
            </linearGradient>
          </defs>
          {/* سایه و بشقاب */}
          <ellipse cx="120" cy="208" rx="100" ry="10" fill="#3a2115" opacity="0.15" />
          <rect x="22" y="192" width="196" height="12" rx="6" fill="#fff7ea" stroke="#e5cfa8" />
          {/* طبقهٔ پایین */}
          <g className="sp-pop" style={st(0.04, 0.26)}>
            <rect x="40" y="140" width="160" height="52" rx="12" fill="url(#spl-gold)" />
            <rect x="40" y="140" width="160" height="17" rx="8.5" fill="#fff4ec" />
            <path d="M58 157v10M92 157v14M128 157v9M160 157v13M184 157v8" stroke="#fff4ec" strokeWidth="6" strokeLinecap="round" />
          </g>
          {/* طبقهٔ میانی */}
          <g className="sp-pop" style={st(0.22, 0.44)}>
            <rect x="62" y="98" width="116" height="42" rx="11" fill="#f2b8cc" />
            <rect x="62" y="98" width="116" height="15" rx="7.5" fill="#fff4ec" />
            <circle cx="82" cy="126" r="3.4" fill="#fff" opacity="0.85" />
            <circle cx="120" cy="124" r="3.4" fill="#fff" opacity="0.85" />
            <circle cx="158" cy="126" r="3.4" fill="#fff" opacity="0.85" />
          </g>
          {/* طبقهٔ بالا */}
          <g className="sp-pop" style={st(0.4, 0.62)}>
            <rect x="84" y="62" width="72" height="36" rx="10" fill="#8a4b2a" />
            <rect x="84" y="62" width="72" height="14" rx="7" fill="#4a2516" />
            <path d="M96 76v10M120 76v16M142 76v9" stroke="#4a2516" strokeWidth="7" strokeLinecap="round" />
          </g>
          {/* خامهٔ قیفی: مارپیچ روی بالای کیک کشیده می‌شود */}
          <path
            className="sp-draw"
            style={st(0.6, 0.8)}
            d="M92 60c10-10 22 4 28-8 6 12 18-2 28 8"
            fill="none"
            stroke="#fff4ec"
            strokeWidth="7"
            strokeLinecap="round"
            pathLength="1"
          />
          {/* گیلاس */}
          <g className="sp-pop" style={st(0.78, 0.88)}>
            <circle cx="120" cy="44" r="9" fill="#e23b4e" />
            <circle cx="116.5" cy="40.5" r="2.6" fill="#fff" opacity="0.7" />
            <path d="M120 35c2-8 8-11 13-11" stroke="#5a7a2e" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </g>
          {/* شمع و شعله */}
          <g className="sp-pop" style={st(0.88, 0.96)}>
            <rect x="136" y="26" width="5" height="22" rx="2.5" fill="#7ac7e8" />
            <g className="sp-flame">
              <path d="M138.5 6c5 5 6 10 0 14-6-4-5-9 0-14z" fill="#ffb02e" />
              <path d="M138.5 11c2.4 2.6 2.8 5 0 6.8-2.8-1.8-2.4-4.2 0-6.8z" fill="#fff3b0" />
            </g>
          </g>
        </svg>

        {/* کانفتی پایان */}
        <div className="splash-confetti" aria-hidden>
          {CONFETTI.map((c, i) => (
            <i key={i} style={{ '--dx': `${c.dx}px`, '--dy': `${c.dy}px`, '--r': `${c.rot}deg`, background: c.color } as React.CSSProperties} />
          ))}
        </div>
      </div>

      {/* نام برند: مثل خمیری که داخل حروف بالا می‌آید */}
      <p className="splash-word font-display" aria-hidden>شایسته</p>
      <p className="splash-sub" aria-hidden>شیرینی‌پزی اراک · تازه، با عشق</p>

      <div className="splash-bar" aria-hidden>
        <span />
      </div>
      <p className="splash-pct money" aria-hidden>
        <span ref={numRef}>۰</span>٪
      </p>
    </div>
  )
}
