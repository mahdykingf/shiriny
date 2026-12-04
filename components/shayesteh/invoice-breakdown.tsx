import { Toman } from '@/components/ui/toman'
import { buildInvoice } from '@/lib/settlement'
import { cn } from '@/lib/utils'
import type { Order } from '@/lib/types'

/** فاکتور شفاف سفارش (ریز اقلام، تخفیف‌ها، پیک، اضافه‌وزن، پرداخت‌شده و مانده) — در پنل مدیر و صفحهٔ پیگیری مشتری. */
export function InvoiceBreakdown({ order, className }: { order: Order; className?: string }) {
  const rows = buildInvoice(order)
  // مبلغ مانده فقط برای کیک سفارشی تا پایان ساخت نامشخص است؛ در سفارش فروشگاهی (پرداخت در مغازه) مبلغ از همان ابتدا معلوم است
  const pending = order.kind === 'custom' && !order.finalBalanceSet && order.remaining > 0
  return (
    <dl className={cn('space-y-1.5 rounded-2xl bg-muted p-4 text-sm', className)} aria-label="فاکتور سفارش">
      {rows.map((r) => {
        const strong = r.kind === 'total' || r.kind === 'due'
        const isDueUnknown = r.kind === 'due' && pending && r.key === 'due'
        return (
          <div
            key={r.key}
            className={cn(
              'flex items-baseline justify-between gap-3',
              r.kind === 'item' && 'text-xs text-muted-foreground',
              r.kind === 'subtotal' && 'border-t border-border pt-2',
              strong && 'border-t border-border pt-2 text-base font-bold',
              r.amount < 0 && r.kind === 'adjust' && 'text-destructive',
            )}
          >
            <dt>
              {r.label}
              {r.detail && <span className="block text-xs font-normal text-muted-foreground">{r.detail}</span>}
            </dt>
            <dd className="shrink-0">
              {isDueUnknown ? (
                <span className="text-xs font-normal">پس از آماده‌سازی اعلام می‌شود</span>
              ) : (
                <Toman value={r.amount} signed={r.kind === 'adjust' || r.kind === 'paid'} />
              )}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
