import { AVATAR_ICONS, type AvatarIconId, type MyAvatar } from '@/lib/avatar'
import { cn } from '@/lib/utils'

/** نقاشی آیکون‌های اختصاصی (SVG داخلی؛ بدون درخواست شبکه) */
function Art({ id }: { id: AvatarIconId }) {
  switch (id) {
    case 'cupcake':
      return (
        <>
          <path d="M13 27h22l-3 14H16z" fill="#b5733f" />
          <path d="M19 27l1.5 14M24 27v14M29 27l-1.5 14" stroke="#8f5528" strokeWidth="1.4" />
          <path d="M12 27c0-7 5-9 5-13 0-3 3-5 7-5s7 2 7 5c0 4 5 6 5 13z" fill="#fff" />
          <path d="M16 23c4 2 12 2 16 0" stroke="#f7b6cc" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <circle cx="24" cy="9" r="3" fill="#e23b4e" />
        </>
      )
    case 'cake':
      return (
        <>
          <rect x="8" y="28" width="32" height="12" rx="3.5" fill="#f08fb0" />
          <rect x="12" y="17" width="24" height="13" rx="3.5" fill="#fff" />
          <path d="M12 21c3 3 5-1 8 2s5-2 8 1 5-2 8 0" stroke="#f08fb0" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="23" y="8" width="2.4" height="9" rx="1" fill="#5aa9ff" />
          <path d="M24.2 2.5c2 2.4 2 4.6 0 5.6-2-1-2-3.2 0-5.6z" fill="#ffb300" />
        </>
      )
    case 'cookie':
      return (
        <>
          <circle cx="24" cy="24" r="15" fill="#d9a066" />
          <circle cx="24" cy="24" r="15" fill="none" stroke="#bf8449" strokeWidth="1.5" />
          {[[18, 18], [29, 17], [32, 28], [20, 30], [26, 24], [14, 26]].map(([x, y]) => (
            <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="2.6" ry="2.2" fill="#5a3320" />
          ))}
        </>
      )
    case 'donut':
      return (
        <>
          <circle cx="24" cy="24" r="14" fill="none" stroke="#e8b27a" strokeWidth="11" />
          <circle cx="24" cy="24" r="14" fill="none" stroke="#f08fb0" strokeWidth="7" strokeDasharray="88" />
          <circle cx="24" cy="24" r="4.5" fill="#cfeee0" />
          {[[14, 19, 20], [30, 12, -30], [36, 26, 60], [20, 36, 10], [30, 35, -50]].map(([x, y, r]) => (
            <rect key={`${x}-${y}`} x={x - 2.5} y={y - 0.8} width="5" height="1.8" rx="0.9" fill="#fff" transform={`rotate(${r} ${x} ${y})`} />
          ))}
        </>
      )
    case 'strawberry':
      return (
        <>
          <path d="M24 42C10 33 8 19 15 15c4-2.5 7 0 9 0s5-2.5 9 0c7 4 5 18-9 27z" fill="#e23b4e" />
          <path d="M14 14l6-4 4 3 4-3 6 4-6 3-4-2-4 2z" fill="#4caf50" />
          {[[19, 22], [28, 21], [24, 28], [20, 31], [29, 29]].map(([x, y]) => (
            <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="1.1" ry="1.6" fill="#ffe9a6" />
          ))}
        </>
      )
    case 'crown':
      return (
        <>
          <path d="M9 35l2-19 9 9 4-13 4 13 9-9 2 19z" fill="#f2b600" />
          <rect x="9" y="35" width="30" height="5" rx="1.8" fill="#d99a00" />
          <circle cx="11" cy="15" r="2.4" fill="#e23b4e" />
          <circle cx="24" cy="11" r="2.6" fill="#3fa7ff" />
          <circle cx="37" cy="15" r="2.4" fill="#e23b4e" />
        </>
      )
    case 'star':
      return <path d="M24 6l5.4 11.3 12.3 1.6-9 8.7 2.2 12.3L24 33.8 13.1 39.9l2.2-12.3-9-8.7 12.3-1.6z" fill="#f6b21a" stroke="#e29a00" strokeWidth="1.4" strokeLinejoin="round" />
    case 'heart':
      return <path d="M24 41C8 29 9 13 18 12c3-.3 5 1.5 6 3.500 1-2 3-3.8 6-3.500 9 1 10 17-6 29z" fill="#e8576f" />
  }
}

/** آواتار کاربر: عکس آپلودی (WebP) ← آیکون اختصاصی ← حرف اول نام. */
export function UserAvatar({ name, avatar, size = 40, className }: { name: string; avatar: MyAvatar; size?: number; className?: string }) {
  const style = { width: size, height: size }
  if (avatar?.kind === 'photo') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/api/me/avatar?v=${avatar.v}`} alt="" width={size} height={size} style={style} className={cn('shrink-0 rounded-full bg-muted object-cover', className)} />
    )
  }
  if (avatar?.kind === 'icon') {
    const meta = AVATAR_ICONS.find((i) => i.id === avatar.icon)
    return (
      <span style={{ ...style, backgroundColor: meta?.bg }} className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full', className)} aria-hidden>
        <svg viewBox="0 0 48 48" className="size-[86%]"><Art id={avatar.icon} /></svg>
      </span>
    )
  }
  return (
    <span style={{ ...style, fontSize: size * 0.42 }} className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-cocoa font-bold text-cream', className)} aria-hidden>
      {Array.from(name.trim())[0] ?? '؟'}
    </span>
  )
}

export function AvatarIconArt({ id, bg, size = 44 }: { id: AvatarIconId; bg: string; size?: number }) {
  return (
    <span style={{ width: size, height: size, backgroundColor: bg }} className="inline-flex items-center justify-center overflow-hidden rounded-full" aria-hidden>
      <svg viewBox="0 0 48 48" className="size-[86%]"><Art id={id} /></svg>
    </span>
  )
}
