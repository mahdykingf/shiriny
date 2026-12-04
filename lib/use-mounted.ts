'use client'

import { useSyncExternalStore } from 'react'

const noop = () => () => {}

/** false هنگام SSR و اولین رندر هیدریشن، سپس true؛ برای هر چیزی که به مرورگر (تاریخ/منطقهٔ زمانی/localStorage) وابسته است. */
export function useMounted() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )
}
