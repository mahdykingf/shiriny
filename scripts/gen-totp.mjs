// تولید کلید TOTP برای ورود دومرحله‌ای مدیر:  node scripts/gen-totp.mjs [نام‌کاربری]
// خروجی را در ADMIN_TOTP_SECRET بگذارید و آدرس otpauth را در اپ احراز هویت (Google Authenticator/Authy) اسکن/وارد کنید.
import { randomBytes } from 'node:crypto'
import { base32Encode } from '../lib/totp.ts'

const user = process.argv[2] || 'admin'
const secret = base32Encode(new Uint8Array(randomBytes(20)))
console.log(`ADMIN_TOTP_SECRET=${secret}`)
console.log(`otpauth://totp/Shayesteh:${encodeURIComponent(user)}?secret=${secret}&issuer=Shayesteh&algorithm=SHA1&digits=6&period=30`)
