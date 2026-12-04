// دیتابیس جعلیِ درون‌حافظه‌ای برای تست جریان ثبت سفارش (فقط دستورهای SQL که createOrder استفاده می‌کند)
// حالت مشترک روی globalThis است تا هم باندل تست و هم خود تست یک نمونه را ببینند.
const st = (globalThis.__FAKE_DB__ ??= { products: new Map(), wallets: new Map(), ledger: [], orders: [] })

export function resetFakeDb({ products = [], wallets = {} } = {}) {
  st.products = new Map(products.map((p) => [p.id, structuredClone(p)]))
  st.wallets = new Map(Object.entries(wallets))
  st.ledger = []
  st.orders = []
  return st
}
export const fakeState = () => st

function run(strings, values) {
  const q = strings.join('?').replace(/\s+/g, ' ').trim()
  if (q.startsWith('SELECT data FROM orders WHERE request_id')) {
    const o = st.orders.find((x) => x.request_id === values[0])
    return o ? [{ data: o.data }] : []
  }
  if (q.startsWith('SELECT data FROM products WHERE id = ANY')) return [...st.products.values()].filter((p) => values[0].includes(p.id)).map((data) => ({ data }))
  if (q.startsWith('SELECT balance::bigint AS b FROM wallets')) return st.wallets.has(values[0]) ? [{ b: st.wallets.get(values[0]) }] : []
  if (q.startsWith('INSERT INTO wallets (phone)')) {
    if (!st.wallets.has(values[0])) st.wallets.set(values[0], 0)
    return []
  }
  if (q.startsWith('UPDATE products SET data = jsonb_set') && q.includes("::int - ")) {
    const [qty, id] = values
    const p = st.products.get(id)
    if (!p || p.stock < qty) return []
    p.stock -= qty
    return [{ id }]
  }
  if (q.startsWith('UPDATE products SET data = jsonb_set') && q.includes("::int + ")) {
    const [qty, id] = values
    const p = st.products.get(id)
    if (p) p.stock += qty
    return []
  }
  if (q.startsWith('WITH w AS ( SELECT phone, balance FROM wallets')) {
    const [phone, delta, reason, ref] = values
    const bal = st.wallets.get(phone) ?? 0
    const dup = st.ledger.some((l) => l.phone === phone && l.reason === reason && l.ref === ref)
    if (dup || bal + delta < 0) return [{ applied: 0, balance: bal }]
    st.wallets.set(phone, bal + delta)
    st.ledger.push({ phone, delta, reason, ref })
    return [{ applied: 1, balance: bal + delta }]
  }
  if (q.startsWith('INSERT INTO orders (id, code')) {
    const [id, code, phone, status, , json, request_id] = values
    if (st.orders.some((o) => o.code === code)) return []
    st.orders.push({ id, code, phone, status, request_id, data: JSON.parse(json) })
    return [{ id }]
  }
  return []
}

const sql = (strings, ...values) => Promise.resolve(run(strings, values))
export const db = async () => sql
