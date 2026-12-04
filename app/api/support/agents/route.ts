import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { listAgents, toPublicAgents } from '@/lib/support-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store' }

/** کارشناسان پشتیبانی و وضعیت حضور (فقط نام، سمت، رنگ و وضعیت؛ بدون شناسه یا اطلاعات تماس). */
export async function GET() {
  try {
    const agents = toPublicAgents(await listAgents(await db()))
    return NextResponse.json({ agents, online: agents.filter((a) => a.state === 'online').length }, { headers })
  } catch (e) {
    console.error('[GET /api/support/agents]', e)
    return NextResponse.json({ agents: [], online: 0 }, { headers })
  }
}
