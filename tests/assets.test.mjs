import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (['node_modules', '.next', '.git'].includes(e.name)) return []
    const p = path.join(dir, e.name)
    return e.isDirectory() ? walk(p) : [p]
  })
const code = ['app', 'components', 'lib'].flatMap((d) => walk(path.join(root, d))).filter((f) => /\.(tsx?|mjs|css)$/.test(f))
const cfg = fs.readFileSync(path.join(root, 'next.config.mjs'), 'utf8')
const list = (key) => (cfg.match(new RegExp(key + ':\\s*\\[([^\\]]*)\\]'))?.[1] ?? '').split(',').map((x) => Number(x.trim())).filter(Boolean)

test('هر مسیر /images و آیکون در کد، فایلی در public دارد (حروف کوچک/بزرگ هم یکسان)', () => {
  const missing = []
  for (const f of code) {
    const src = fs.readFileSync(f, 'utf8')
    for (const m of src.matchAll(/['"`(](\/(?:images|icon|apple-icon)[A-Za-z0-9_./-]*)/g)) {
      const rel = m[1]
      if (!/\.[a-z0-9]+$/i.test(rel)) continue // پوشه یا پیشوند
      const full = path.join(root, 'public', rel)
      const dir = path.dirname(full)
      const ok = fs.existsSync(dir) && fs.readdirSync(dir).includes(path.basename(full))
      if (!ok) missing.push(`${path.relative(root, f)} → ${rel}`)
    }
  }
  assert.deepEqual(missing, [])
})

test('کیفیت‌های quality={…} در کامپوننت‌ها همگی در images.qualities هستند (وگرنه بهینه‌ساز 400 می‌دهد)', () => {
  const allowed = new Set(list('qualities'))
  assert.ok(allowed.size > 0, 'images.qualities پیدا نشد')
  const bad = []
  for (const f of code.filter((x) => x.endsWith('.tsx'))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/quality=\{(\d+)\}/g)) if (!allowed.has(Number(m[1]))) bad.push(`${path.relative(root, f)}: quality=${m[1]}`)
  }
  assert.deepEqual(bad, [])
})

test('sizes ثابتِ px در SmartImage با یکی از imageSizes/deviceSizes سازگار است', () => {
  const widths = [...list('imageSizes'), ...list('deviceSizes')]
  assert.ok(widths.includes(128) && widths.includes(64))
  const bad = []
  for (const f of code.filter((x) => x.endsWith('.tsx'))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/sizes="(\d+)px"/g)) if (!widths.some((w) => w >= Number(m[1]))) bad.push(`${path.relative(root, f)}: ${m[0]}`)
  }
  assert.deepEqual(bad, [])
})

test('هر API زیر /api/admin یا requireAccess دارد یا ورود/خروج است', () => {
  const unguarded = walk(path.join(root, 'app/api/admin'))
    .filter((f) => f.endsWith('route.ts'))
    .filter((f) => !/requireAccess|requireAdmin/.test(fs.readFileSync(f, 'utf8')))
    .map((f) => path.relative(root, f).replace(/\\/g, '/'))
    .sort()
  assert.deepEqual(unguarded, ['app/api/admin/login/route.ts', 'app/api/admin/logout/route.ts'])
})
