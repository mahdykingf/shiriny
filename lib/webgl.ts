// تشخیص توان دستگاه برای صحنه‌های سه‌بعدی (هیرو و استودیو).
//  skip: اصلاً three.js بارگذاری نشود (صرفه‌جویی داده / حافظهٔ خیلی کم) و تصویر ثابت نشان داده شود
//  low : بدون antialias، GPU پیش‌فرض (نه high-performance) و pixel ratio ۱
//  high: تنظیمات کامل
export type GpuTier = 'skip' | 'low' | 'high'

type NavExtra = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } }

// رندر نرم‌افزاری (بدون GPU واقعی): مرورگر آزمایشگاهی PageSpeed (SwiftShader)، ماشین‌های مجازی و بعضی درایورهای خراب.
// WebGL روی CPU ده‌ها برابر کندتر است و thread اصلی را ثانیه‌ها قفل می‌کند؛ پس اینجا عکس ثابت نشان داده می‌شود.
const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i
let softwareCache: boolean | undefined

export function isSoftwareRenderer(): boolean {
  if (softwareCache !== undefined) return softwareCache
  softwareCache = false
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null
    if (!gl) return softwareCache
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    softwareCache = SOFTWARE_GL.test(name)
    gl.getExtension('WEBGL_lose_context')?.loseContext() // این context آزمایشی نباید یکی از ~۱۶ context مجاز مرورگر را اشغال کند
  } catch {
    /* ناشناخته ⇒ نرم‌افزاری فرض نمی‌شود */
  }
  return softwareCache
}

/** forceStage: برای استودیو (ویژگی اصلی سایت) هیچ‌وقت skip برنمی‌گردد؛ حداکثر low */
export function detectGpuTier(forceStage = false): GpuTier {
  const t = detectGpuTierRaw()
  return forceStage && t === 'skip' ? 'low' : t
}

function detectGpuTierRaw(): GpuTier {
  if (typeof window === 'undefined') return 'high'
  try {
    const nav = navigator as NavExtra
    const mem = nav.deviceMemory // GB، فقط Chromium
    const cores = nav.hardwareConcurrency || 4
    const conn = nav.connection
    if (conn?.saveData || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') return 'skip'
    if (typeof mem === 'number' && mem <= 1) return 'skip'
    // رندر نرم‌افزاری دیگر باعث حذف سه‌بعدی نمی‌شود؛ کیک با کیفیت سبک (low) همچنان سه‌بعدی نمایش داده می‌شود
    if (isSoftwareRenderer()) return 'low'
    const narrow = window.matchMedia('(max-width: 767px)').matches
    if ((typeof mem === 'number' && mem <= 2) || cores <= 2) return 'low'
    if (narrow && ((typeof mem === 'number' && mem <= 4) || cores <= 4)) return 'low'
  } catch {
    /* ناشناخته ⇒ پیش‌فرض */
  }
  return 'high'
}

export function rendererOptions(tier: GpuTier) {
  const high = tier === 'high'
  return {
    antialias: high,
    alpha: true,
    powerPreference: (high ? 'high-performance' : 'default') as WebGLPowerPreference,
  }
}

/** سقف pixel ratio بر اساس توان دستگاه */
export function maxPixelRatio(tier: GpuTier, narrow: boolean) {
  if (tier === 'low') return 1
  return narrow ? 1.75 : 2
}

/** حداقل فاصلهٔ دو فریم (ms). دستگاه ضعیف ۳۰ فریم در ثانیه؛ بقیه بدون محدودیت (۰). */
export function frameInterval(tier: GpuTier) {
  return tier === 'low' ? 33 : 0
}
