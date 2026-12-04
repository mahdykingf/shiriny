'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Badge, ProfileStats } from './badges'
import type { MyAvatar } from './avatar'

export type Me = {
  name: string
  phone: string
  city: string | null
  avatar: MyAvatar
  stats: ProfileStats
  walletBalance: number
  badges: Badge[]
}

/**
 * پروفایل سروریِ مشتریِ واردشده (GET /api/me با کوکی نشست).
 * اگر پاسخ برای شمارهٔ دیگری بود (مثلاً کوکی کاربر قبلی) نادیده گرفته می‌شود.
 */
export function useMe(phone: string | null) {
  const [me, setMe] = useState<Me | null>(null)
  const reload = useCallback(async () => {
    if (!phone) {
      setMe(null)
      return
    }
    try {
      const res = await fetch('/api/me', { cache: 'no-store' })
      if (!res.ok) return setMe(null)
      const d = (await res.json()) as Me
      setMe(d.phone === phone ? d : null)
    } catch {
      /* اتصال موقتاً قطع است؛ بار بعد دوباره */
    }
  }, [phone])
  useEffect(() => {
    void reload()
  }, [reload])
  return { me, reload, setAvatar: (avatar: MyAvatar) => setMe((m) => (m ? { ...m, avatar } : m)) }
}
