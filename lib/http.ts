import type { NextRequest } from 'next/server'

export async function readJson(req: NextRequest, max = 32_000): Promise<unknown | null> {
  const len = Number(req.headers.get('content-length') ?? 0)
  if (len > max) return null
  try {
    const text = await req.text()
    if (text.length > max) return null
    return JSON.parse(text)
  } catch {
    return null
  }
}

function getAllowedOrigins(req: NextRequest): Set<string> {
  const allowed = new Set<string>([req.nextUrl.origin])
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host
  const proto =
    req.headers.get('x-forwarded-proto') ||
    (host.includes('shirinyshayeste.ir') ? 'https' : req.nextUrl.protocol.replace(':', ''))

  if (host) {
    allowed.add(`${proto}://${host}`)
    allowed.add(`https://${host}`)
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (siteUrl) {
    try {
      allowed.add(new URL(siteUrl).origin)
    } catch {}
  }

  allowed.add('https://shirinyshayeste.ir')
  allowed.add('https://www.shirinyshayeste.ir')

  return allowed
}

export function badOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return false
  return !getAllowedOrigins(req).has(origin)
}

export function crossSite(req: NextRequest): boolean {
  if (badOrigin(req)) return true
  return req.headers.get('sec-fetch-site') === 'cross-site'
}
