import { useId } from 'react'

/** یک لایهٔ کیک: رنگ پشتیبان + عکس واقعی (بافت) */
export type Tex = { color: string; image?: string }
/** تاپینگ یا لوازم جشن: عکس واقعی با پس‌زمینهٔ شفاف / گرد */
export type Sprite = { shape?: string; color: string; image?: string }

export type PreviewDesign = {
  tiers: number
  /** round | square | rect */
  shape?: string
  base: Tex
  filling: Tex
  frosting: Tex
  drip: Tex
  toppings: Sprite[]
  addons: Sprite[]
  message: string
}

const TIER_WIDTHS = [300, 226, 156]
const TILE = 150

function isDark(hex: string) {
  if (!hex.startsWith('#') || hex.length < 7) return false
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return r * 0.299 + g * 0.587 + b * 0.114 < 120
}

function TexPattern({ id, tex }: { id: string; tex: Tex }) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={TILE} height={TILE}>
      <rect width={TILE} height={TILE} fill={tex.color === 'transparent' ? '#fff' : tex.color} />
      {tex.image && <image href={tex.image} width={TILE} height={TILE} preserveAspectRatio="xMidYMid slice" />}
    </pattern>
  )
}

/** تاپینگ: عکس واقعی گرد، یا در نبود عکس یک دایرهٔ رنگی */
function ToppingSprite({ s, x, y, size }: { s: Sprite; x: number; y: number; size: number }) {
  if (!s.image) {
    return (
      <g transform={`translate(${x} ${y})`}>
        <circle r={size / 2.4} fill={s.color} />
        <circle cx={-size / 8} cy={-size / 8} r={size / 9} fill="#fff" opacity="0.55" />
      </g>
    )
  }
  return <image href={s.image} x={x - size / 2} y={y - size / 2} width={size} height={size} preserveAspectRatio="xMidYMid slice" filter="url(#sprite-shadow)" />
}

function Flame({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="-5" rx="6" ry="9" fill="#ffb02e" opacity="0.35" />
      <path d="M0 -17 C5 -10 4 -4 0 -4 C-4 -4 -5 -10 0 -17Z" fill="#ff9a1f" className="origin-bottom animate-wiggle" style={{ transformBox: 'fill-box' }} />
      <path d="M0 -12 C2 -8 2 -5 0 -5 C-2 -5 -2 -8 0 -12Z" fill="#fff3b0" />
    </g>
  )
}

function AddonSprite({ a, x, y, scale = 1 }: { a: Sprite; x: number; y: number; scale?: number }) {
  const img = a.image
  switch (a.shape) {
    case 'candle': {
      const items = [
        { dx: -15, h: 66, r: -5 },
        { dx: 0, h: 78, r: 0 },
        { dx: 15, h: 62, r: 5 },
      ]
      return (
        <g transform={`translate(${x} ${y}) scale(${scale})`}>
          {items.map((c, i) => (
            <g key={i} transform={`translate(${c.dx} 0) rotate(${c.r})`}>
              {img ? (
                <image href={img} x={-6} y={-c.h} width={12} height={c.h} preserveAspectRatio="none" filter="url(#sprite-shadow)" />
              ) : (
                <rect x="-3" y={-c.h} width="6" height={c.h} fill={a.color} />
              )}
              <Flame x={0} y={-c.h + 2} />
            </g>
          ))}
        </g>
      )
    }
    case 'sparkler':
      return (
        <g transform={`translate(${x} ${y}) scale(${scale})`}>
          {[-62, -78, -94].map((rot) => (
            <g key={rot} transform={`rotate(${rot})`}>
              {img ? <image href={img} x={0} y={-14} width={92} height={47} preserveAspectRatio="xMinYMid meet" /> : <line x1="0" y1="0" x2="80" y2="0" stroke="#9a8a7a" strokeWidth="2.5" />}
            </g>
          ))}
          <g transform="translate(-13 -80)" className="animate-spin-slow" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <line key={i} x1="0" y1="0" x2="0" y2="-11" stroke="#ffd23f" strokeWidth="2" strokeLinecap="round" transform={`rotate(${i * 45})`} />
            ))}
            <circle r="2.8" fill="#fff6c2" />
          </g>
        </g>
      )
    case 'crown':
      return img ? (
        <image href={img} x={x - 58 * scale} y={y - 74 * scale} width={116 * scale} height={76 * scale} preserveAspectRatio="xMidYMid meet" filter="url(#sprite-shadow)" />
      ) : (
        <path transform={`translate(${x} ${y}) scale(${scale})`} d="M-20 0 L-22 -26 L-10 -14 L0 -32 L10 -14 L22 -26 L20 0Z" fill={a.color} stroke="#a77a0d" strokeWidth="1.5" />
      )
    case 'topper':
      return (
        <g transform={`translate(${x} ${y}) scale(${scale})`}>
          <line x1="-16" y1="0" x2="-16" y2="-34" stroke="#b9954a" strokeWidth="2.2" />
          <line x1="16" y1="0" x2="16" y2="-34" stroke="#b9954a" strokeWidth="2.2" />
          {img ? (
            <image href={img} x={-38} y={-78} width={76} height={56} preserveAspectRatio="xMidYMid slice" filter="url(#sprite-shadow)" />
          ) : (
            <rect x={-34} y={-62} width={68} height={24} rx={12} fill={a.color} />
          )}
        </g>
      )
    default:
      return <rect x={x - 3} y={y - 36} width="6" height="36" fill={a.color} />
  }
}

export function CakePreview({ design }: { design: PreviewDesign }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const id = (n: string) => `${n}-${uid}`
  const tiers = Math.min(3, Math.max(1, design.tiers))
  const tierH = tiers === 3 ? 82 : tiers === 2 ? 98 : 120
  const plateY = 392
  // نمای روبه‌رو: مستطیلی پهن‌تر، مربعی کمی باریک‌تر و با گوشهٔ تیزتر
  const wk = design.shape === 'rect' ? 1.1 : design.shape === 'square' ? 0.94 : 1
  const corner = design.shape === 'rect' || design.shape === 'square' ? 4 : 10
  const rects = TIER_WIDTHS.slice(0, tiers).map((w0, i) => { const w = Math.round(w0 * wk); return { w, x: (400 - w) / 2, y: plateY - tierH * (i + 1), h: tierH } })
  const top = rects[rects.length - 1]
  const hasDrip = Boolean(design.drip.image) || (design.drip.color !== 'transparent' && design.drip.color !== '')
  const messageColor = isDark(design.base.color) ? '#fff8ef' : '#2c1810'

  // تاپینگ‌ها روی سطح بالایی
  const topSize = tiers === 3 ? 30 : 34
  const toppingSlots = design.toppings.flatMap((t, ti) =>
    [0, 1, 2, 3].map((k) => {
      const step = top.w / (design.toppings.length * 4 + 1)
      const idx = ti + k * design.toppings.length
      return { t, key: `${ti}-${k}`, x: top.x + step * (idx + 1), y: top.y - 6 + ((k * 5) % 7) }
    }),
  )

  // لوازم جشن: تاج در مرکز، بقیه دو طرف
  const crown = design.addons.findIndex((a) => a.shape === 'crown')
  const others = design.addons.map((a, i) => ({ a, i })).filter(({ i }) => i !== crown)
  const clampX = (x: number) => Math.max(top.x + 16, Math.min(top.x + top.w - 16, x))
  const placed =
    crown >= 0
      ? [
          { a: design.addons[crown], i: crown, x: 200 },
          ...others.map(({ a, i }, k) => ({ a, i, x: clampX(200 + (k % 2 === 0 ? -1 : 1) * (60 + Math.floor(k / 2) * 26)) })),
        ]
      : others.map(({ a, i }, k) => ({ a, i, x: clampX(200 + (k - (others.length - 1) / 2) * 42) }))
  const addonScale = tiers === 3 ? 0.9 : 1

  return (
    <svg viewBox="0 0 400 420" className="h-auto w-full drop-shadow-xl" role="img" aria-label="پیش‌نمایش کیک طراحی‌شده با بافت‌های واقعی">
      <defs>
        <TexPattern id={id('base')} tex={design.base} />
        <TexPattern id={id('fill')} tex={design.filling} />
        <TexPattern id={id('frost')} tex={design.frosting} />
        <TexPattern id={id('drip')} tex={design.drip} />
        <linearGradient id={id('shade')} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="0.22" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.78" stopColor="#000" stopOpacity="0.06" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        <linearGradient id={id('plate')} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#dcc8b2" />
        </linearGradient>
        <filter id="sprite-shadow" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#2c1810" floodOpacity="0.35" />
        </filter>
      </defs>

      <ellipse cx="200" cy={plateY + 8} rx="180" ry="16" fill="#2c1810" opacity="0.14" />
      <rect x="30" y={plateY - 4} width="340" height="14" rx="7" fill={`url(#${id('plate')})`} />
      <rect x="30" y={plateY - 4} width="340" height="4" rx="2" fill="#fff" opacity="0.7" />

      {rects.map((r, i) => (
        <g key={`${tiers}-${i}`} className="animate-in fade-in zoom-in-95 duration-500" style={{ transformBox: 'fill-box', transformOrigin: 'bottom' }}>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={corner} fill={`url(#${id('base')})`} />
          <rect x={r.x} y={r.y + r.h * 0.55 - 7} width={r.w} height="14" fill={`url(#${id('fill')})`} />
          <rect x={r.x} y={r.y + r.h * 0.55 - 7} width={r.w} height="14" fill="none" stroke="#2c1810" strokeOpacity="0.14" />
          <rect x={r.x} y={r.y} width={r.w} height="18" rx="9" fill={`url(#${id('frost')})`} />
          {Array.from({ length: Math.floor(r.w / 16) }).map((_, k) => (
            <circle key={`t${k}`} cx={r.x + 8 + k * 16} cy={r.y + 15} r="7.5" fill={`url(#${id('frost')})`} stroke="#2c1810" strokeOpacity="0.12" strokeWidth="0.8" />
          ))}
          {hasDrip && (
            <path
              d={`M${r.x} ${r.y + 14} ${Array.from({ length: Math.floor(r.w / 20) })
                .map((_, k) => {
                  const len = 14 + ((k * 7) % 4) * 9
                  const x0 = r.x + k * 20
                  return `L${x0 + 4} ${r.y + 14} C${x0 + 4} ${r.y + 14 + len} ${x0 + 14} ${r.y + 14 + len} ${x0 + 14} ${r.y + 14}`
                })
                .join(' ')} L${r.x + r.w} ${r.y + 14} L${r.x + r.w} ${r.y + 6} L${r.x} ${r.y + 6}Z`}
              fill={`url(#${id('drip')})`}
              stroke="#fff"
              strokeOpacity="0.25"
              strokeWidth="0.8"
            />
          )}
          {Array.from({ length: Math.floor(r.w / 14) }).map((_, k) => (
            <circle key={`b${k}`} cx={r.x + 7 + k * 14} cy={r.y + r.h - 2} r="6.5" fill={`url(#${id('frost')})`} stroke="#2c1810" strokeOpacity="0.12" strokeWidth="0.8" />
          ))}
          <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={corner} fill={`url(#${id('shade')})`} style={{ pointerEvents: 'none' }} />
        </g>
      ))}

      {design.message.trim() && (
        <g>
          <rect x="120" y={plateY - tierH + 22} width="160" height="26" rx="13" fill={messageColor === '#fff8ef' ? '#2c181066' : '#ffffffb3'} />
          <text x="200" y={plateY - tierH + 40} textAnchor="middle" fontSize="15" fontWeight="700" fill={messageColor}>
            {design.message.slice(0, 22)}
          </text>
        </g>
      )}

      {toppingSlots.map(({ t, key, x, y }) => (
        <ToppingSprite key={key} s={t} x={x} y={y} size={topSize} />
      ))}

      {placed.map(({ a, i, x }) => (
        <AddonSprite key={`${a.shape}-${i}`} a={a} x={x} y={top.y - 2} scale={addonScale} />
      ))}
    </svg>
  )
}
