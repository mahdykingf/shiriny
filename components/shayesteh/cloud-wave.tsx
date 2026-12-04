import { cn } from '@/lib/utils'

export function CloudWave({ className, fill = 'var(--cream)' }: { className?: string; fill?: string }) {
  const bumps = Array.from({ length: 12 }, () => 'a60,46 0 0,1 120,0').join(' ')
  return (
    <svg viewBox="0 0 1440 110" preserveAspectRatio="none" className={cn('block h-16 w-full md:h-24', className)} aria-hidden>
      <path d={`M0,70 ${bumps} L1440,110 L0,110 Z`} fill={fill} />
      <path d={`M0,70 ${bumps}`} fill="none" stroke="var(--cocoa)" strokeWidth="3" strokeOpacity="0.85" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
