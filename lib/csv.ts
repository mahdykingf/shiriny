/**
 * سلول CSV امن: نام مشتری را خود مشتری تعیین می‌کند؛ اگر با = + - @ (یا تب/CR) شروع شود، Excel/Sheets آن را «فرمول» اجرا می‌کند
 * (CSV Injection). پیشوند ' آن را متن می‌کند. نویسه‌های کنترلی (به‌جز خط جدید/تب) هم حذف می‌شوند.
 */
export function csvCell(v: string): string {
  // eslint-disable-next-line no-control-regex
  let s = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return `"${s.replace(/"/g, '""')}"`
}
