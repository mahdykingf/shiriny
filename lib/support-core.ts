// توابع خالص پشتیبانی (بدون وابستگی به دیتابیس/فریم‌ورک) تا بدون build قابل تست باشند.
import { createHash, randomBytes, randomInt } from 'node:crypto'

const digits = (s: string) => s.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export const newTicketCode = () => 'TK-' + Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
export const newTicketId = () => 't_' + randomBytes(8).toString('hex')
export const newToken = () => randomBytes(24).toString('base64url')
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex')

export const cleanPhone = (v: unknown) => digits(typeof v === 'string' ? v.trim().slice(0, 20) : '').replace(/\D/g, '')
export const isMobile = (p: string) => /^09\d{9}$/.test(p)

/** متن آزاد: نویسه‌های کنترلی و علامت‌های تغییر جهت متن حذف می‌شوند؛ خط جدید حفظ می‌شود (حداکثر ۳ خط خالی پشت‌سرهم). */
export function cleanBody(v: unknown, max: number) {
  if (typeof v !== 'string') return ''
  return Array.from(
    v
      .normalize('NFC')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩﻿]/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  )
    .slice(0, max)
    .join('')
}

export const cleanLine = (v: unknown, max: number) => cleanBody(v, max).replace(/\n+/g, ' ')

