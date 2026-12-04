/** آیکون‌های اختصاصی سایت برای عکس پروفایل (رسم در components/shayesteh/avatar.tsx) */
export const AVATAR_ICONS = [
  { id: 'cupcake', label: 'کاپ‌کیک', bg: '#f7b6cc' },
  { id: 'cake', label: 'کیک', bg: '#ffe29a' },
  { id: 'cookie', label: 'کوکی', bg: '#f3d3a6' },
  { id: 'donut', label: 'دونات', bg: '#cfeee0' },
  { id: 'strawberry', label: 'توت‌فرنگی', bg: '#ffd5d5' },
  { id: 'crown', label: 'تاج', bg: '#fbe7a1' },
  { id: 'star', label: 'ستاره', bg: '#ffe9c2' },
  { id: 'heart', label: 'قلب', bg: '#fbc9d6' },
] as const

export type AvatarIconId = (typeof AVATAR_ICONS)[number]['id']
export const isAvatarIcon = (v: unknown): v is AvatarIconId => typeof v === 'string' && AVATAR_ICONS.some((i) => i.id === v)

/** عکس پروفایل: مربع ۳۸۴ پیکسل WebP تا ۱۲۰ کیلوبایت */
export const AVATAR_SIDE = 384
export const AVATAR_MAX_BYTES = 120_000

export type MyAvatar = { kind: 'photo'; v: number } | { kind: 'icon'; icon: AvatarIconId } | null
