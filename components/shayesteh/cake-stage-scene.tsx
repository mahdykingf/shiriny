'use client'

import { useEffect, useRef } from 'react'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshPhysicalMaterialParameters,
  MeshStandardMaterial,
  NeutralToneMapping,
  NoColorSpace,
  Object3D,
  PCFSoftShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { frameInterval, maxPixelRatio, rendererOptions, type GpuTier } from '@/lib/webgl'
import type { PreviewDesign } from './cake-preview'

/**
 * کیک سه‌بعدی استودیو — نسخهٔ واقع‌گرا
 *  - بافت اسفنج و فیلینگ = عکس واقعی گزینه‌ها (option.image) با bump؛ در نبود عکس، رنگ گزینه + بافت پروسیجرال
 *  - تاپینگ‌ها و لوازم جشن = مدل‌های سه‌بعدی (توت با پوست و دانه، خامه، ترافل، شمع، تاج، فشفشه) — نه عکس
 *  - سایهٔ واقعی (shadow map نرم) روی بشقاب و میز، بشقاب کیک چینی، دریپ گاناش طبیعی، رزت‌های شیاردار
 *  - انتخاب‌ها نرم عوض می‌شوند؛ هر انتخاب = پاپ + شکرپاش؛ کشیدن = چرخاندن
 */

type Props = { tier?: GpuTier; design: PreviewDesign; pulse: number; onReady?: () => void; onFail?: () => void; reducedMotion?: boolean }
type Api = { apply: (d: PreviewDesign) => void; pop: () => void }

const TAU = Math.PI * 2
const CAP_H = 0.14
const STAND_R = 1.8
const STAND_BOTTOM = -0.78
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const easeOutBack = (x: number) => {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}


/** شکل کیک: گرد (استوانه) یا مربع/مستطیل با گوشهٔ گرد (سوپراِلیپس). sx/sz ضریب نیم‌عرض در امتداد x/z نسبت به شعاع طبقه */
export type CakeShape = 'round' | 'square' | 'rect'
const SHAPES: Record<CakeShape, { sx: number; sz: number; n: number }> = {
  round: { sx: 1, sz: 1, n: 2 },
  square: { sx: 0.9, sz: 0.9, n: 8 },
  rect: { sx: 1.18, sz: 0.72, n: 8 },
}
/** نقطهٔ روی کانتور شکل در زاویهٔ th با «شعاع» rr (روی پرتوی همان زاویه؛ پخش یکنواخت‌تر از پارامتری‌کردن مستقیم) */
function shapeXZ(th: number, rr: number, shape: CakeShape): [number, number] {
  const { sx, sz, n } = SHAPES[shape]
  const sn = Math.sin(th)
  const cs = Math.cos(th)
  if (shape === 'round') return [sn * rr, cs * rr]
  const k = 1 / Math.pow(Math.pow(Math.abs(sn), n) + Math.pow(Math.abs(cs), n), 1 / n)
  return [sn * k * rr * sx, cs * k * rr * sz]
}
/** هندسهٔ استوانه‌ای (Lathe) را به شکل انتخابی تغییر می‌دهد */
function warpToShape<G extends BufferGeometry>(geo: G, shape: CakeShape): G {
  if (shape === 'round') return geo
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const rho = Math.hypot(x, z)
    if (rho < 1e-6) continue
    const [nx, nz] = shapeXZ(Math.atan2(x, z), rho, shape)
    pos.setXYZ(i, nx, pos.getY(i), nz)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

function roundedCylinder(radius: number, height: number, corner: number, segments = 80) {
  const c = Math.min(corner, radius * 0.9, height * 0.49)
  const steps = 6
  const pts: Vector2[] = [new Vector2(0, 0)]
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2)
    pts.push(new Vector2(radius - c + Math.cos(a) * c, c + Math.sin(a) * c))
  }
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2)
    pts.push(new Vector2(radius - c + Math.cos(a) * c, height - c + Math.sin(a) * c))
  }
  pts.push(new Vector2(0, height))
  return new LatheGeometry(pts, segments)
}

/** دریپ گاناش: یک پوستهٔ پیوسته با قطره‌های نرم و نوک گرد (نه کپسول‌های جدا) */
function dripSkirt(radius: number, maxLen: number, seed: number, shape: CakeShape = 'round') {
  const rand = mulberry32(seed)
  const SEG = 180
  const ROWS = 10
  const nd = Math.max(6, Math.round(radius * 7.5 * (shape === 'round' ? 1 : 1.15)))
  const base = maxLen * 0.1
  const drips = Array.from({ length: nd }, (_, i) => ({
    a: ((i + (rand() - 0.5) * 0.55) / nd) * TAU,
    w: (TAU / nd) * (0.4 + rand() * 0.22),
    len: base + (maxLen - base) * (0.2 + rand() * 0.8),
  }))
  const lenAt = (th: number) => {
    let L = base
    for (const d of drips) {
      const dd = Math.abs((((th - d.a + Math.PI) % TAU) + TAU) % TAU - Math.PI)
      if (dd < d.w) {
        const u = dd / d.w
        L = Math.max(L, base + (d.len - base) * Math.pow(1 - u * u, 1.7))
      }
    }
    return L
  }
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= SEG; i++) {
    const th = (i / SEG) * TAU
    const L = lenAt(th)
    for (let j = 0; j <= ROWS; j++) {
      const t = j / ROWS
      const r = radius + 0.008 + 0.055 * (1 - t * t * t)
      const [px, pz] = shapeXZ(th, r, shape)
      pos.push(px, -L * t, pz)
    }
  }
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < ROWS; j++) {
      const A = i * (ROWS + 1) + j
      const B = (i + 1) * (ROWS + 1) + j
      const C = A + 1
      const D = B + 1
      idx.push(A, C, B, B, C, D)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** رزت خامه با شیارهای مارپیچ (قیف شیرینی‌پزی) */
function rosetteGeometry() {
  const prof = [
    [0, 0],
    [0.1, 0],
    [0.112, 0.03],
    [0.096, 0.07],
    [0.076, 0.1],
    [0.056, 0.13],
    [0.034, 0.16],
    [0.014, 0.19],
    [0, 0.21],
  ]
  const g = new LatheGeometry(prof.map(([x, y]) => new Vector2(x, y)), 26)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const k = 1 + 0.13 * Math.cos(9 * Math.atan2(x, z) + y * 28)
    p.setXYZ(i, x * k, y, z * k)
  }
  g.computeVertexNormals()
  return g
}

function canvasTex(w: number, h: number, srgb: boolean, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (ctx) draw(ctx, w, h)
  const t = new CanvasTexture(c)
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
  return t
}

const isHex = (v: string | undefined): v is string => Boolean(v && v.startsWith('#') && (v.length === 7 || v.length === 4))
const isDark = (hex: string) => {
  if (!isHex(hex) || hex.length < 7) return false
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return r * 0.299 + g * 0.587 + b * 0.114 < 120
}

const TIERS: Record<number, Array<{ r: number; h: number }>> = {
  1: [{ r: 1.2, h: 1.5 }],
  2: [
    { r: 1.3, h: 1.0 },
    { r: 0.9, h: 0.9 },
  ],
  3: [
    { r: 1.35, h: 0.85 },
    { r: 0.98, h: 0.75 },
    { r: 0.66, h: 0.65 },
  ],
}

export default function CakeStageScene({ tier = 'high', design, pulse, onReady, onFail, reducedMotion = false }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<Api | null>(null)
  const designRef = useRef(design)
  designRef.current = design
  const lastPulse = useRef(pulse)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const animate = !reducedMotion
    const narrow = window.matchMedia('(max-width: 767px)').matches
    const disposables: Array<{ dispose: () => void }> = []
    const track = <T extends { dispose: () => void }>(o: T): T => {
      disposables.push(o)
      return o
    }
    const rnd = mulberry32(4242)
    const rr = (a: number, b: number) => a + rnd() * (b - a)

    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer(rendererOptions(tier))
    } catch {
      onFail?.()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio(tier, narrow)))
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = NeutralToneMapping
    renderer.toneMappingExposure = 1.0
    renderer.shadowMap.enabled = tier === 'high'
    renderer.shadowMap.type = PCFSoftShadowMap
    const canvas = renderer.domElement
    canvas.style.display = 'block'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    host.appendChild(canvas)
    // گوشی ضعیف/کم‌حافظه ممکن است context را از دست بدهد؛ بدون این، بوم خالی می‌ماند. اینجا به تصویر ثابت برمی‌گردیم.
    const onContextLost = (e: Event) => {
      e.preventDefault()
      onFail?.()
    }
    canvas.addEventListener('webglcontextlost', onContextLost)

    const scene = new Scene()
    const camera = new PerspectiveCamera(28, 1, 0.1, 100)
    const TAN = Math.tan(MathUtils.degToRad(camera.fov / 2))
    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy())

    // ───────── نور: کلید گرم با سایهٔ نرم + پر‌کننده + لبه ─────────
    const pmrem = track(new PMREMGenerator(renderer))
    const envTarget = track(pmrem.fromScene(new RoomEnvironment(), 0.04))
    scene.environment = envTarget.texture
    scene.environmentIntensity = 0.5
    scene.add(new HemisphereLight('#fff4e0', '#c98a6a', 0.35))
    const key = new DirectionalLight('#fff1d8', 2.7)
    key.position.set(3.5, 7.5, 4.5)
    key.target.position.set(0, 1, 0)
    key.castShadow = true
    key.shadow.mapSize.set(narrow ? 1024 : 2048, narrow ? 1024 : 2048)
    key.shadow.camera.left = -3.4
    key.shadow.camera.right = 3.4
    key.shadow.camera.top = 5
    key.shadow.camera.bottom = -3
    key.shadow.camera.near = 1
    key.shadow.camera.far = 22
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.025
    key.shadow.radius = 5
    const fill = new DirectionalLight('#dfe9ff', 0.55)
    fill.position.set(-5, 3, 4)
    const rim = new DirectionalLight('#ffd0b0', 1.3)
    rim.position.set(-4, 4, -5)
    scene.add(key, key.target, fill, rim)

    // ───────── بارگذاری عکس‌ها (کش + صف) ─────────
    const loader = new TextureLoader()
    const texCache = new Map<string, Texture>()
    const pending = new Map<string, Array<(t: Texture) => void>>()
    const loadTex = (url: string, cb: (t: Texture) => void) => {
      const hit = texCache.get(url)
      if (hit) {
        cb(hit)
        return
      }
      const q = pending.get(url)
      if (q) {
        q.push(cb)
        return
      }
      pending.set(url, [cb])
      loader.load(
        url,
        (t) => {
          t.colorSpace = SRGBColorSpace
          t.anisotropy = maxAniso
          texCache.set(url, t)
          const cbs = pending.get(url) ?? []
          pending.delete(url)
          cbs.forEach((f) => f(t))
          request()
        },
        undefined,
        () => pending.delete(url),
      )
    }

    // ───────── تکسچرهای کوچک پروسیجرال ─────────
    const crumb = track(
      canvasTex(96, 96, false, (ctx, w, h) => {
        const img = ctx.createImageData(w, h)
        const n = mulberry32(9)
        for (let i = 0; i < w * h; i++) {
          const v = 105 + n() * 95
          img.data[i * 4] = v
          img.data[i * 4 + 1] = v
          img.data[i * 4 + 2] = v
          img.data[i * 4 + 3] = 255
        }
        ctx.putImageData(img, 0, 0)
      }),
    )
    crumb.wrapS = crumb.wrapT = RepeatWrapping
    crumb.repeat.set(8, 1)
    const stripeTex = track(
      canvasTex(64, 64, true, (ctx, w, h) => {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            ctx.fillStyle = (x + y) % 32 < 16 ? '#ffffff' : '#d8cfc0'
            ctx.fillRect(x, y, 1, 1)
          }
        }
      }),
    )
    stripeTex.wrapS = stripeTex.wrapT = RepeatWrapping
    stripeTex.repeat.set(2, 3)
    const flameTex = track(
      canvasTex(96, 144, true, (ctx) => {
        const g = ctx.createRadialGradient(48, 98, 4, 48, 90, 58)
        g.addColorStop(0, '#fffbe6')
        g.addColorStop(0.35, '#ffd95a')
        g.addColorStop(0.75, '#ff9a2e')
        g.addColorStop(1, 'rgba(255,120,30,0.9)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.moveTo(48, 6)
        ctx.bezierCurveTo(78, 52, 92, 84, 48, 138)
        ctx.bezierCurveTo(4, 84, 18, 52, 48, 6)
        ctx.closePath()
        ctx.fill()
      }),
    )
    const dotTex = track(
      canvasTex(32, 32, true, (ctx) => {
        const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
        g.addColorStop(0, 'rgba(255,255,255,1)')
        g.addColorStop(0.4, 'rgba(255,225,120,0.9)')
        g.addColorStop(1, 'rgba(255,200,60,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 32, 32)
      }),
    )
    // پوست توت‌فرنگی: قرمز با گرادیان و دانه‌های ریز زرد (روی مدل سه‌بعدی)
    const berryTex = track(
      canvasTex(128, 128, true, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h)
        g.addColorStop(0, '#b3102a')
        g.addColorStop(0.55, '#dc2440')
        g.addColorStop(1, '#ee4a5c')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
        const n = mulberry32(31)
        for (let i = 0; i < 90; i++) {
          const x = n() * w
          const y = n() * h
          ctx.fillStyle = 'rgba(246,214,120,0.9)'
          ctx.beginPath()
          ctx.ellipse(x, y, 1.6, 2.6, 0, 0, TAU)
          ctx.fill()
          ctx.fillStyle = 'rgba(120,10,20,0.35)'
          ctx.beginPath()
          ctx.ellipse(x + 1.5, y + 1.5, 2, 3, 0, 0, TAU)
          ctx.fill()
        }
      }),
    )
    const blobTex = track(
      canvasTex(128, 128, true, (ctx) => {
        const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
        g.addColorStop(0, 'rgba(58,33,21,0.5)')
        g.addColorStop(0.55, 'rgba(58,33,21,0.2)')
        g.addColorStop(1, 'rgba(58,33,21,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 128, 128)
      }),
    )

    // ───────── متریال‌ها ─────────
    const mat = (p: MeshPhysicalMaterialParameters) => track(new MeshPhysicalMaterial(p))
    const M = {
      sponge: mat({ color: '#f6dca0', roughness: 0.9, bumpMap: crumb, bumpScale: 1.3 }),
      filling: mat({ color: '#fff3d6', roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.4, bumpMap: crumb, bumpScale: 0.6 }),
      frosting: mat({ color: '#fffaf3', roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.25, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new Color('#fff2e6') }),
      drip: mat({ color: '#3b1d10', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, side: DoubleSide }),
      porcelain: mat({ color: '#fbf7ef', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }),
    }
    const target = {
      sponge: new Color('#f6dca0'),
      filling: new Color('#fff3d6'),
      frosting: new Color('#fffaf3'),
      drip: new Color('#3b1d10'),
    }
    const surfaceUrl = { sponge: '\0', filling: '\0' }
    const setColor = (c: Color, hex: string | undefined, fallback: string) => c.set(isHex(hex) ? hex : fallback)
    /** عکس واقعی روی متریال: تا لود نشده رنگ گزینه، بعد بافت عکس */
    const applySurface = (key: 'sponge' | 'filling', texInfo: { color: string; image?: string }, fallback: string, repeat: [number, number], bump: number) => {
      setColor(target[key], texInfo.color, fallback)
      const url = texInfo.image ?? ''
      if (surfaceUrl[key] === url) return
      surfaceUrl[key] = url
      const m = M[key]
      if (!url) {
        m.map = null
        m.bumpMap = crumb
        m.bumpScale = key === 'sponge' ? 1.3 : 0.6
        m.needsUpdate = true
        return
      }
      loadTex(url, (base) => {
        if (surfaceUrl[key] !== url) return
        const c = track(base.clone())
        c.wrapS = c.wrapT = RepeatWrapping
        c.repeat.set(repeat[0], repeat[1])
        c.needsUpdate = true
        m.map = c
        m.bumpMap = c
        m.bumpScale = bump
        target[key].set('#ffffff')
        m.needsUpdate = true
      })
    }

    // ───────── بشقاب کیک چینی + سایه‌گیر میز ─────────
    const cake = new Group()
    scene.add(cake)
    const shade = (o: Object3D) =>
      o.traverse((c) => {
        if ((c as Mesh).isMesh) {
          c.castShadow = true
          c.receiveShadow = true
        }
      })

    const plate = new Mesh(track(roundedCylinder(STAND_R, 0.1, 0.045)), M.porcelain)
    plate.position.y = -0.1
    const stemPts = [
      [0, STAND_BOTTOM],
      [1.0, STAND_BOTTOM],
      [1.05, STAND_BOTTOM + 0.03],
      [1.0, STAND_BOTTOM + 0.1],
      [0.5, STAND_BOTTOM + 0.17],
      [0.22, STAND_BOTTOM + 0.3],
      [0.14, STAND_BOTTOM + 0.45],
      [0.14, -0.35],
      [0.22, -0.26],
      [0.55, -0.14],
      [0.62, -0.1],
      [0, -0.1],
    ]
    const stem = new Mesh(track(new LatheGeometry(stemPts.map(([x, y]) => new Vector2(x, y)), 48)), M.porcelain)
    cake.add(plate, stem)
    shade(plate)
    shade(stem)

    const floorMat = track(new ShadowMaterial({ opacity: 0.3 }))
    const floor = new Mesh(track(new PlaneGeometry(16, 16)), floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = STAND_BOTTOM - 0.005
    floor.receiveShadow = true
    scene.add(floor)
    const blobMat = track(new MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, toneMapped: false }))
    const blob = new Mesh(track(new CircleGeometry(2.4, 40)), blobMat)
    blob.rotation.x = -Math.PI / 2
    blob.position.y = STAND_BOTTOM + 0.004
    scene.add(blob)

    // ───────── طبقه‌ها ─────────
    const rosetteGeo = track(rosetteGeometry())
    const tierRoot = new Group()
    cake.add(tierRoot)
    let tierGeos: BufferGeometry[] = []
    const tierGroups: Group[] = []
    let tiersKey = ''
    let curShape: CakeShape = 'round'
    let topY = 1.5
    let topR = 1.2

    const buildTiers = (n: number, shape: CakeShape, now: number) => {
      curShape = shape
      tierRoot.clear()
      tierGeos.forEach((g) => g.dispose())
      tierGeos = []
      tierGroups.length = 0
      const own = <G extends BufferGeometry>(g: G) => {
        tierGeos.push(g)
        return g
      }
      const spec = TIERS[n] ?? TIERS[1]
      let baseY = 0
      spec.forEach((t, ti) => {
        const g = new Group()
        g.userData.baseY = baseY
        g.position.y = baseY
        const spongeH = t.h * 0.29
        const creamH = t.h * 0.065
        let y = 0
        for (let i = 0; i < 3; i++) {
          const s = new Mesh(own(warpToShape(roundedCylinder(t.r, spongeH, 0.05, 120), shape)), M.sponge)
          s.position.y = y
          g.add(s)
          y += spongeH
          if (i < 2) {
            const f = new Mesh(own(warpToShape(roundedCylinder(t.r + 0.035, creamH, creamH * 0.48, 120), shape)), M.filling)
            f.position.y = y
            g.add(f)
            y += creamH
          }
        }
        const cap = new Mesh(own(warpToShape(roundedCylinder(t.r + 0.04, CAP_H, 0.06, 120), shape)), M.frosting)
        cap.position.y = y - 0.02
        g.add(cap)

        const drips = new Mesh(own(dripSkirt(t.r, t.h * 0.42, 100 + ti * 17 + n, shape)), M.drip)
        drips.name = 'drips'
        drips.position.y = y + 0.01
        g.add(drips)

        const rc = Math.round(t.r * 15 * (shape === 'round' ? 1 : 1.15))
        for (let i = 0; i < rc; i++) {
          const a = (i / rc) * TAU
          const r = new Mesh(rosetteGeo, M.frosting)
          const [rx, rz] = shapeXZ(a, t.r - 0.12, shape)
          r.position.set(rx, y + CAP_H - 0.03, rz)
          r.scale.setScalar(rr(0.9, 1.05))
          r.rotation.y = rr(0, TAU)
          g.add(r)
        }
        shade(g)
        g.userData.born = now + ti * 140
        g.visible = false
        tierRoot.add(g)
        tierGroups.push(g)
        baseY += y + CAP_H - 0.05
      })
      topY = baseY + 0.03
      topR = spec[spec.length - 1].r
    }

    // ───────── تاپینگ‌ها و لوازم جشن ─────────
    const decor = new Group()
    cake.add(decor)
    let decorOwn: Array<{ dispose: () => void }> = []
    let decorKey = ''
    const flames: Array<{ s: Sprite; ph: number }> = []
    let sparkPts: Points | null = null
    let sparkEm: Vector3[] = []
    let sparkPos: Float32Array = new Float32Array(0)
    let sparkVel: Float32Array = new Float32Array(0)
    let sparkLife: Float32Array = new Float32Array(0)
    let hasCandle = false
    let decorTop = 0.5
    const candleLight = new PointLight('#ffb25c', 0, 3.4, 2)
    cake.add(candleLight)

    const clearDecor = () => {
      decor.clear()
      decorOwn.forEach((d) => d.dispose())
      decorOwn = []
      flames.length = 0
      sparkPts = null
      sparkEm = []
      hasCandle = false
    }

    const buildDecor = (d: PreviewDesign) => {
      clearDecor()
      const geos = new Map<string, BufferGeometry>()
      const g = (k: string, make: () => BufferGeometry) => {
        let v = geos.get(k)
        if (!v) {
          v = make()
          geos.set(k, v)
          decorOwn.push(v)
        }
        return v
      }
      const dm = (p: MeshPhysicalMaterialParameters) => {
        const m = new MeshPhysicalMaterial(p)
        decorOwn.push(m)
        return m
      }
      const k = topR < 0.8 ? 0.8 : 1
      decorTop = 0.35

      // ── تاپینگ‌ها
      const m = d.toppings.length
      d.toppings.forEach((t, ti) => {
        const shape = t.shape ?? ''
        const col = isHex(t.color) ? t.color : '#e23b4e'
        const count = narrow ? 3 : 4
        // همهٔ تاپینگ‌ها مدل سه‌بعدی‌اند (نه عکس): توت با پوست و دانه، خامه با اسپرینکل، ترافل شکلاتی/طلایی
        const sMat =
          shape === 'berry'
            ? dm({ color: '#ffffff', map: berryTex, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 })
            : shape === 'ball'
              ? dm({ color: col, metalness: 1, roughness: 0.22 })
              : shape === 'sprinkle'
                ? dm({ color: '#fff3dc', roughness: 0.36, clearcoat: 0.5 })
                : dm({ color: col, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2, bumpMap: crumb, bumpScale: 1.6 })
        for (let kk = 0; kk < count; kk++) {
          const a = ((ti + kk * m) / (m * count)) * TAU + 0.35
          const rad = topR * (0.78 + ((kk * 5) % 3) * 0.03)
          const [px, pz] = shapeXZ(a, rad, curShape)
          const o = new Group()
          if (shape === 'berry') {
            const body = new Mesh(
              g('straw', () =>
                new LatheGeometry(
                  [
                    [0, 0],
                    [0.04, 0.02],
                    [0.1, 0.08],
                    [0.15, 0.17],
                    [0.17, 0.27],
                    [0.14, 0.35],
                    [0.07, 0.38],
                    [0, 0.37],
                  ].map(([x, y]) => new Vector2(x, y)),
                  18,
                ),
              ),
              sMat,
            )
            o.add(body)
            const leafMat = dm({ color: '#4f9a3a', roughness: 0.6 })
            for (let i = 0; i < 5; i++) {
              const lf = new Mesh(g('leaf', () => new ConeGeometry(0.045, 0.14, 5)), leafMat)
              const la = (i / 5) * TAU
              lf.position.set(Math.sin(la) * 0.07, 0.38, Math.cos(la) * 0.07)
              lf.rotation.set(Math.cos(la) * 1.2, 0, -Math.sin(la) * 1.2)
              o.add(lf)
            }
            o.rotation.z = rr(-0.25, 0.25)
          } else if (shape === 'sprinkle') {
            const tori: Array<[number, number, number]> = [
              [0.15, 0.07, 0.06],
              [0.11, 0.06, 0.13],
              [0.07, 0.05, 0.19],
            ]
            for (const [R, tb, y] of tori) {
              const t2 = new Mesh(g(`tor${R}`, () => new TorusGeometry(R, tb, 10, 24)), sMat)
              t2.rotation.x = Math.PI / 2
              t2.position.y = y
              o.add(t2)
            }
            const cols = ['#ff4f8b', '#ffc21a', '#2fc4a0', '#4f8bff']
            for (let i = 0; i < 7; i++) {
              const sp = new Mesh(g('spr', () => new CapsuleGeometry(0.012, 0.06, 3, 6)), dm({ color: cols[i % cols.length], roughness: 0.4 }))
              const sa = rnd() * TAU
              sp.position.set(Math.sin(sa) * 0.13, 0.08 + rnd() * 0.13, Math.cos(sa) * 0.13)
              sp.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3)
              o.add(sp)
            }
          } else {
            const r = shape === 'ball' ? 0.1 : 0.11
            const s = new Mesh(g(`ball${r}`, () => new SphereGeometry(r, 20, 14)), sMat)
            s.position.y = r * 0.9
            o.add(s)
          }
          shade(o)
          o.position.set(px, topY, pz)
          o.rotation.y = rnd() * TAU
          o.scale.setScalar(k)
          decor.add(o)
        }
        decorTop = Math.max(decorTop, 0.4)
      })

      // ── لوازم جشن: ردیف مرکزی؛ در صورت کمبود جا کوچک می‌شود
      type Item = { w: number; h: number; make: (x: number) => void }
      const items: Item[] = []
      d.addons.forEach((a) => {
        const col = isHex(a.color) ? a.color : '#ffd23f'
        const shape = a.shape ?? ''
        switch (shape) {
          case 'candle':
            hasCandle = true
            items.push({
              w: 0.42,
              h: 0.85,
              make: (x) => {
                const cm = dm({ color: col, map: stripeTex, roughness: 0.55, clearcoat: 0.3 })
                const wick = dm({ color: '#3a2115', roughness: 0.9 })
                ;[-0.15, 0, 0.15].forEach((dx, i) => {
                  const h = [0.5, 0.62, 0.44][i]
                  const c = new Mesh(g(`cd${h}`, () => new CylinderGeometry(0.05, 0.05, h, 16)), cm)
                  c.position.set(x + dx, topY + h / 2 - 0.02, i === 1 ? 0.02 : -0.02)
                  c.castShadow = true
                  decor.add(c)
                  const w = new Mesh(g('wick', () => new CylinderGeometry(0.008, 0.008, 0.07, 5)), wick)
                  w.position.set(c.position.x, topY + h + 0.015, c.position.z)
                  decor.add(w)
                  const sm = new SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, toneMapped: false })
                  decorOwn.push(sm)
                  const s = new Sprite(sm)
                  s.center.set(0.5, 0.04)
                  s.position.set(c.position.x, topY + h + 0.04, c.position.z)
                  s.scale.set(0.2, 0.3, 1)
                  decor.add(s)
                  flames.push({ s, ph: i * 1.7 })
                })
              },
            })
            break
          case 'sparkler':
            items.push({
              w: 0.5,
              h: 0.95,
              make: (x) => {
                const sm = dm({ color: '#b8b2a6', metalness: 0.8, roughness: 0.4 })
                ;[-0.28, 0, 0.28].forEach((tilt, i) => {
                  const stick = new Mesh(g('stick', () => new CylinderGeometry(0.012, 0.012, 0.9, 6)), sm)
                  const pivot = new Group()
                  pivot.position.set(x + tilt * 0.35, topY - 0.02, (i - 1) * 0.04)
                  pivot.rotation.z = -tilt
                  stick.position.y = 0.45
                  pivot.add(stick)
                  decor.add(pivot)
                  sparkEm.push(new Vector3(pivot.position.x + Math.sin(tilt) * 0.9, topY - 0.02 + Math.cos(tilt) * 0.9, pivot.position.z))
                })
              },
            })
            break
          case 'crown':
            items.push({
              w: 0.7,
              h: 0.5,
              make: (x) => {
                const gm = dm({ color: col, metalness: 1, roughness: 0.25, side: DoubleSide })
                const ring = new Mesh(g('crownring', () => new CylinderGeometry(0.3, 0.26, 0.14, 24, 1, true)), gm)
                ring.position.set(x, topY + 0.07, 0)
                ring.castShadow = true
                decor.add(ring)
                const gem = dm({ color: '#d4204a', roughness: 0.1, clearcoat: 1 })
                for (let i = 0; i < 6; i++) {
                  const a = (i / 6) * TAU
                  const spike = new Mesh(g('spike', () => new ConeGeometry(0.07, 0.24, 4)), gm)
                  spike.position.set(x + Math.sin(a) * 0.28, topY + 0.26, Math.cos(a) * 0.28)
                  decor.add(spike)
                  const ball = new Mesh(g('gem', () => new SphereGeometry(0.032, 10, 8)), gem)
                  ball.position.set(x + Math.sin(a) * 0.28, topY + 0.4, Math.cos(a) * 0.28)
                  decor.add(ball)
                }
              },
            })
            break
          case 'topper':
            items.push({
              w: 1.0,
              h: 0.85,
              make: (x) => {
                const tex = canvasTex(512, 192, true, (ctx, w, h) => {
                  ctx.fillStyle = col
                  ctx.fillRect(0, 0, w, h)
                  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
                  ctx.lineWidth = 8
                  ctx.strokeRect(10, 10, w - 20, h - 20)
                  ctx.fillStyle = '#3a2115'
                  ctx.textAlign = 'center'
                  ctx.textBaseline = 'middle'
                  ctx.font = '800 64px system-ui, sans-serif'
                  ctx.fillText('Happy', w / 2, h * 0.34)
                  ctx.fillText('Birthday', w / 2, h * 0.7)
                })
                decorOwn.push(tex)
                const pm = dm({ color: '#ffffff', map: tex, metalness: 0.5, roughness: 0.35 })
                const plaque = new Mesh(g('plaque', () => new BoxGeometry(0.95, 0.36, 0.035)), pm)
                plaque.position.set(x, topY + 0.55, 0)
                plaque.castShadow = true
                decor.add(plaque)
                const sm = dm({ color: '#b9954a', metalness: 0.8, roughness: 0.4 })
                ;[-0.28, 0.28].forEach((dx) => {
                  const st = new Mesh(g('tstick', () => new CylinderGeometry(0.012, 0.012, 0.4, 6)), sm)
                  st.position.set(x + dx, topY + 0.2, 0)
                  decor.add(st)
                })
              },
            })
            break
          default:
            break
        }
      })
      if (items.length) {
        const gap = 0.12
        const total = items.reduce((s, it) => s + it.w, 0) + gap * (items.length - 1)
        const allowed = Math.max(0.9, topR * SHAPES[curShape].sx * 1.5)
        const sc = Math.min(1, allowed / total)
        const holder = new Group()
        decor.add(holder)
        let cursor = -total / 2
        const before = decor.children.length
        items.forEach((it) => {
          it.make(cursor + it.w / 2)
          cursor += it.w + gap
        })
        const added = decor.children.slice(before)
        added.forEach((c) => {
          decor.remove(c)
          holder.add(c)
        })
        holder.position.y = topY
        holder.scale.setScalar(sc)
        holder.children.forEach((c) => {
          c.position.y -= topY
        })
        sparkEm = sparkEm.map((v) => new Vector3(v.x * sc, (v.y - topY) * sc + topY, v.z * sc))
        decorTop = Math.max(decorTop, Math.max(...items.map((i) => i.h)) * sc + 0.1)
      }

      if (sparkEm.length) {
        const per = 16
        const n = sparkEm.length * per
        sparkPos = new Float32Array(n * 3)
        sparkVel = new Float32Array(n * 3)
        sparkLife = new Float32Array(n)
        for (let i = 0; i < n; i++) sparkLife[i] = rnd()
        const geo = new BufferGeometry()
        geo.setAttribute('position', new BufferAttribute(sparkPos, 3))
        const pm = new PointsMaterial({ color: '#ffd84a', size: 0.09, map: dotTex, transparent: true, depthWrite: false, sizeAttenuation: true })
        decorOwn.push(geo, pm)
        sparkPts = new Points(geo, pm)
        sparkPts.frustumCulled = false
        decor.add(sparkPts)
      }
      candleLight.position.set(0, topY + 0.7, 0)
    }

    // ───────── نوشتهٔ روی کیک ─────────
    let msgMesh: Mesh | null = null
    let msgKey = ''
    const buildMessage = (text: string, dark: boolean) => {
      if (msgMesh) {
        cake.remove(msgMesh)
        const mm = msgMesh.material as MeshStandardMaterial
        mm.map?.dispose()
        mm.dispose()
        msgMesh.geometry.dispose()
        msgMesh = null
      }
      const t = text.trim()
      if (!t) return
      const spec = TIERS[Number(tiersKey.split('|')[0])] ?? TIERS[1]
      const t0 = spec[0]
      const height = t0.h * 0.3
      const arc = height * 4
      const theta = Math.min(2.4, arc / t0.r)
      const fam = "Vazirmatn, Tahoma, sans-serif"
      const tex = canvasTex(1024, 256, true, (ctx, w, h) => {
        ctx.fillStyle = dark ? 'rgba(255,248,239,0.28)' : 'rgba(255,255,255,0.7)'
        if (typeof ctx.roundRect === 'function') {
          ctx.beginPath()
          ctx.roundRect(8, 24, w - 16, h - 48, 60)
          ctx.fill()
        } else {
          ctx.fillRect(8, 24, w - 16, h - 48)
        }
        let size = 120
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = `800 ${size}px ${fam}, sans-serif`
        const mw = ctx.measureText(t).width
        if (mw > w - 120) {
          size = Math.floor((size * (w - 120)) / mw)
          ctx.font = `800 ${size}px ${fam}, sans-serif`
        }
        ctx.fillStyle = dark ? '#fff8ef' : '#3a2115'
        ctx.fillText(t, w / 2, h / 2 + 6)
      })
      const flat = curShape !== 'round'
      const sh = SHAPES[curShape]
      // گرد: قاب خمیده روی بدنه؛ مربع/مستطیل: قاب تخت روی وجه جلویی
      const geo: BufferGeometry = flat
        ? new PlaneGeometry(Math.min(arc, t0.r * sh.sx * 1.7), height)
        : new CylinderGeometry(t0.r + 0.045, t0.r + 0.045, height, 40, 1, true, -theta / 2, theta)
      const mm = new MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
      msgMesh = new Mesh(geo, mm)
      msgMesh.position.y = t0.h * 0.5
      if (flat) msgMesh.position.z = t0.r * sh.sz * 1.0 + 0.08
      cake.add(msgMesh)
    }

    // ───────── کانفتی ─────────
    const CONF = narrow ? 40 : 70
    const confMat = track(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }))
    const confGeo = track(new CapsuleGeometry(0.02, 0.1, 3, 6))
    const conf = new InstancedMesh(confGeo, confMat, CONF)
    conf.frustumCulled = false
    const confColors = ['#ff4f8b', '#ffc21a', '#2fc4a0', '#9b6bff', '#4f8bff', '#ff8a2b']
    const cc = new Color()
    for (let i = 0; i < CONF; i++) conf.setColorAt(i, cc.set(confColors[i % confColors.length]))
    if (conf.instanceColor) conf.instanceColor.needsUpdate = true
    const cPos = new Float32Array(CONF * 3)
    const cVel = new Float32Array(CONF * 3)
    const cLife = new Float32Array(CONF)
    const dummy = new Object3D()
    scene.add(conf)

    // ───────── وضعیت ─────────
    let yaw = 0
    let spin = 0
    let dragging = false
    let lastX = 0
    let moved = 0
    let idle = 0
    let popStart = -10
    let camDist = 9
    let camLook = 1.4
    let tgtDist = 9
    let tgtLook = 1.4
    let hasMessage = false
    let raf = 0
    let last = performance.now()
    let visible = true
    let disposed = false
    let readyFired = false
    let w = 1
    let h = 1

    const fit = () => {
      const top = topY + decorTop + 0.3
      const bottom = STAND_BOTTOM - 0.05
      const fitH = top - bottom
      const aspect = w / h
      const fitW = STAND_R * 2 + 0.5
      tgtDist = Math.max(fitH / 2 / TAN, fitW / 2 / (TAN * aspect))
      tgtLook = (top + bottom) / 2
    }

    const apply = (d: PreviewDesign) => {
      const now = performance.now()
      applySurface('sponge', d.base, '#f6dca0', [6, 1.4], 2.2)
      applySurface('filling', d.filling, '#fff3d6', [6, 0.6], 1.2)
      setColor(target.frosting, d.frosting.color, '#fffaf3')
      const dripOn = isHex(d.drip.color)
      if (dripOn) setColor(target.drip, d.drip.color, '#3b1d10')
      const n = clamp(Math.round(d.tiers) || 1, 1, 3)
      const shape: CakeShape = d.shape === 'square' || d.shape === 'rect' ? d.shape : 'round'
      let rebuiltTiers = false
      if (`${n}|${shape}` !== tiersKey) {
        tiersKey = `${n}|${shape}`
        buildTiers(n, shape, now)
        rebuiltTiers = true
        popStart = now / 1000
      }
      tierGroups.forEach((g) => {
        const dr = g.getObjectByName('drips')
        if (dr) dr.visible = dripOn
      })
      const dk = JSON.stringify([d.toppings.map((t) => [t.shape, t.color]), d.addons.map((a) => [a.shape, a.color]), n, shape])
      if (dk !== decorKey || rebuiltTiers) {
        decorKey = dk
        buildDecor(d)
      }
      hasMessage = Boolean(d.message.trim())
      const mk = `${d.message}|${isDark(d.base.color)}|${n}|${shape}`
      if (mk !== msgKey) {
        msgKey = mk
        buildMessage(d.message, isDark(d.base.color))
      }
      fit()
      request()
    }

    const pop = () => {
      const now = performance.now() / 1000
      popStart = now
      for (let i = 0; i < CONF; i++) {
        const a = rnd() * TAU
        const sp = rr(1.4, 3.4)
        cPos[i * 3] = Math.sin(a) * rr(0, 0.5)
        cPos[i * 3 + 1] = topY + 0.3
        cPos[i * 3 + 2] = Math.cos(a) * rr(0, 0.5)
        cVel[i * 3] = Math.sin(a) * sp
        cVel[i * 3 + 1] = rr(2.6, 5.2)
        cVel[i * 3 + 2] = Math.cos(a) * sp
        cLife[i] = rr(0.9, 1.5)
      }
      request()
    }
    apiRef.current = { apply, pop }

    const layout = () => {
      w = host.clientWidth || 1
      h = host.clientHeight || 1
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      fit()
      request()
    }

    const update = (now: number, dt: number) => {
      const t = animate ? now / 1000 : 0
      const k = animate ? 1 - Math.exp(-dt * 9) : 1
      M.sponge.color.lerp(target.sponge, k)
      M.filling.color.lerp(target.filling, k)
      M.frosting.color.lerp(target.frosting, k)
      M.drip.color.lerp(target.drip, k)

      for (const g of tierGroups) {
        const born = g.userData.born as number
        const p = clamp((now - born) / 520, 0, 1)
        g.visible = now >= born
        g.position.y = (g.userData.baseY as number) + (animate ? (1 - easeOutBack(p)) * 1.6 : 0)
      }

      if (!dragging) {
        idle += dt
        if (hasMessage) {
          if (idle > 1.4) yaw += (Math.round(yaw / TAU) * TAU - yaw) * (1 - Math.exp(-dt * 1.6))
        } else if (animate) {
          yaw += 0.22 * dt
        }
        yaw += spin * dt
        spin *= Math.exp(-dt * 2.6)
      }
      const pa = now / 1000 - popStart
      const sq = pa < 1.2 ? Math.exp(-pa * 6) * Math.sin(pa * 28) * 0.04 : 0
      cake.rotation.y = yaw
      cake.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5)

      const ck = 1 - Math.exp(-dt * 4)
      camDist += (tgtDist - camDist) * ck
      camLook += (tgtLook - camLook) * ck
      camera.position.set(0, camLook + camDist * 0.27, camDist)
      camera.lookAt(0, camLook, 0)

      for (const f of flames) {
        const fl = animate ? 1 + Math.sin(t * 17 + f.ph) * 0.05 + Math.sin(t * 9.3 + f.ph) * 0.05 : 1
        f.s.scale.set(0.2 * fl, 0.3 * (animate ? 1 + Math.sin(t * 13 + f.ph) * 0.08 : 1), 1)
      }
      candleLight.intensity = hasCandle ? 1.6 + (animate ? Math.sin(t * 15) * 0.2 : 0) : 0

      if (sparkPts && sparkEm.length && animate) {
        const per = sparkLife.length / sparkEm.length
        for (let i = 0; i < sparkLife.length; i++) {
          sparkLife[i] -= dt * 1.6
          const em = sparkEm[Math.floor(i / per)]
          if (sparkLife[i] <= 0) {
            sparkLife[i] = rr(0.5, 1)
            sparkPos[i * 3] = em.x
            sparkPos[i * 3 + 1] = em.y
            sparkPos[i * 3 + 2] = em.z
            const a = rnd() * TAU
            const sp = rr(0.3, 0.9)
            sparkVel[i * 3] = Math.sin(a) * sp
            sparkVel[i * 3 + 1] = rr(0.2, 0.9)
            sparkVel[i * 3 + 2] = Math.cos(a) * sp
          }
          sparkVel[i * 3 + 1] -= dt * 2.2
          sparkPos[i * 3] += sparkVel[i * 3] * dt
          sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt
          sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt
        }
        sparkPts.geometry.attributes.position.needsUpdate = true
      }

      let alive = 0
      for (let i = 0; i < CONF; i++) {
        if (cLife[i] > 0) {
          cLife[i] -= dt
          cVel[i * 3 + 1] -= dt * 7
          cPos[i * 3] += cVel[i * 3] * dt
          cPos[i * 3 + 1] += cVel[i * 3 + 1] * dt
          cPos[i * 3 + 2] += cVel[i * 3 + 2] * dt
          alive++
        }
        const s = cLife[i] > 0 ? Math.min(1, cLife[i] * 3) : 0
        dummy.position.set(cPos[i * 3], cPos[i * 3 + 1], cPos[i * 3 + 2])
        dummy.rotation.set(i, t * 4 + i, i * 0.5)
        dummy.scale.setScalar(s)
        dummy.updateMatrix()
        conf.setMatrixAt(i, dummy.matrix)
      }
      conf.instanceMatrix.needsUpdate = true
      return alive > 0
    }

    let confAlive = false
    const frameMs = frameInterval(tier)
    let lastDrawn = 0
    const tick = (now: number) => {
      raf = 0
      if (disposed) return
      if (frameMs && now - lastDrawn < frameMs - 2) {
        if (visible && !document.hidden) request()
        return
      }
      lastDrawn = now
      const dt = Math.min((now - last) / 1000 || 0.016, 0.05)
      last = now
      if (!(visible && !document.hidden)) return
      confAlive = update(now, dt)
      renderer.render(scene, camera)
      if (!readyFired) {
        readyFired = true
        onReady?.()
      }
      const settling = tierGroups.some((g) => now - (g.userData.born as number) < 700) || Math.abs(tgtDist - camDist) > 0.01 || Math.abs(spin) > 0.02 || dragging || confAlive
      if (animate || settling) request()
    }
    function request() {
      if (!raf && !disposed) raf = requestAnimationFrame(tick)
    }

    const onDown = (e: PointerEvent) => {
      dragging = true
      idle = 0
      lastX = e.clientX
      moved = 0
      try {
        host.setPointerCapture(e.pointerId)
      } catch {
        /* ignore */
      }
      request()
    }
    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      lastX = e.clientX
      moved += Math.abs(dx)
      yaw += dx * 0.012
      spin = clamp(dx * 0.7, -8, 8)
      request()
    }
    const onUp = () => {
      if (!dragging) return
      dragging = false
      idle = 0
      if (moved < 6) pop()
      request()
    }
    const onVis = () => {
      last = performance.now()
      request()
    }
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    document.addEventListener('visibilitychange', onVis)
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting
      last = performance.now()
      if (visible) request()
    })
    io.observe(host)
    const ro = new ResizeObserver(layout)
    ro.observe(host)

    layout()
    apply(designRef.current)
    camDist = tgtDist
    camLook = tgtLook
    M.sponge.color.copy(target.sponge)
    M.filling.color.copy(target.filling)
    M.frosting.color.copy(target.frosting)
    M.drip.color.copy(target.drip)

    return () => {
      disposed = true
      apiRef.current = null
      cancelAnimationFrame(raf)
      io.disconnect()
      ro.disconnect()
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      document.removeEventListener('visibilitychange', onVis)
      clearDecor()
      tierGeos.forEach((g) => g.dispose())
      if (msgMesh) {
        const mm = msgMesh.material as MeshStandardMaterial
        mm.map?.dispose()
        mm.dispose()
        msgMesh.geometry.dispose()
      }
      texCache.forEach((t) => t.dispose())
      conf.dispose()
      disposables.forEach((d) => d.dispose())
      canvas.removeEventListener('webglcontextlost', onContextLost)
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }, [onReady, onFail, reducedMotion, tier])

  useEffect(() => {
    apiRef.current?.apply(design)
  }, [design])

  useEffect(() => {
    if (pulse !== lastPulse.current) {
      lastPulse.current = pulse
      apiRef.current?.pop()
    }
  }, [pulse])

  return <div ref={hostRef} className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing" />
}
