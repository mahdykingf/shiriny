// انواع و ثابت‌های مشترک پشتیبانی (مرورگر و سرور)

export type AgentState = 'online' | 'away' | 'offline'
export type TicketStatus = 'open' | 'answered' | 'closed'
export type TicketChannel = 'chat' | 'ticket'
export type MessageSender = 'customer' | 'agent' | 'system'

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'در انتظار پاسخ',
  answered: 'پاسخ داده شد',
  closed: 'بسته شد',
}

export const AGENT_STATE_LABEL: Record<AgentState, string> = {
  online: 'آنلاین',
  away: 'مشغول',
  offline: 'آفلاین',
}

export const TICKET_CATEGORIES = [
  { id: 'order', label: 'پیگیری سفارش' },
  { id: 'custom-cake', label: 'کیک سفارشی' },
  { id: 'payment', label: 'پرداخت و بیعانه' },
  { id: 'delivery', label: 'ارسال و تحویل' },
  { id: 'complaint', label: 'شکایت / بازگشت وجه' },
  { id: 'other', label: 'سایر موارد' },
] as const
export type TicketCategory = (typeof TICKET_CATEGORIES)[number]['id']
export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(TICKET_CATEGORIES.map((c) => [c.id, c.label]))

/** اگر کارشناسی بیش از این مدت علامت حضور نفرستد، آفلاین حساب می‌شود (پنل مدیر هر ۳۰ ثانیه می‌فرستد) */
export const AGENT_ONLINE_WINDOW_SEC = 90
export const MESSAGE_MAX = 1000
export const SUBJECT_MAX = 80
export const MAX_MESSAGES_PER_TICKET = 300

export type PublicAgent = { name: string; title: string; color: string; state: AgentState }
export type AdminAgent = PublicAgent & { id: string; lastSeen: string | null }

export type SupportMessage = {
  id: number
  sender: MessageSender
  agentName?: string
  body: string
  at: string
}

export type TicketSummary = {
  id: string
  code: string
  channel: TicketChannel
  status: TicketStatus
  subject: string
  category: string
}

export type AdminTicketRow = TicketSummary & {
  name: string
  phone: string
  orderCode?: string
  assignedAgent?: string
  createdAt: string
  updatedAt: string
  lastSender: MessageSender
  lastBody: string
}

/** کد تیکت: TK-XXXXXX */
export function normalizeTicketCode(input: string) {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const body = raw.startsWith('TK') && raw.length === 8 ? raw.slice(2) : raw
  return body.length === 6 ? `TK-${body}` : null
}
