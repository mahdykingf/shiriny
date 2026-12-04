'use client'

import { useEffect, useRef } from 'react'
import {
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshPhysicalMaterialParameters,
  MeshStandardMaterial,
  NeutralToneMapping,
  NoColorSpace,
  Object3D,
  PMREMGenerator,
  PerspectiveCamera,
  PointLight,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { frameInterval, maxPixelRatio, rendererOptions, type GpuTier } from '@/lib/webgl'

/**
 * صحنهٔ سه‌بعدی هیرو: کیک دوطبقهٔ کاملاً پروسیجرال (بدون هیچ فایل مدل/تکسچر بیرونی)
 *  - کیک با لایه‌های اسفنج و خامه، دریپ، رزت خامه‌ای، مروارید، گیلاس و شمع زنده
 *  - ماکارون، کاپ‌کیک، دونات و کوکی که دور کیک می‌چرخند (جلو/پشت کیک رد می‌شوند)
 *  - ابری از شکرپاش؛ با کلیک/تپ منفجر می‌شود، شمع فوت می‌شود و دوباره روشن می‌شود
 *  - کشیدن با موس/انگشت = چرخاندن کیک؛ اسکرول هم کیک را می‌چرخاند
 * سبک‌سازی: pixelRatio حداکثر ۲، توقف رندر وقتی هیرو دیده نمی‌شود یا تب مخفی است،
 * و در prefers-reduced-motion فقط «رندر هنگام نیاز» (بدون حلقهٔ دائمی).
 */

type Props = {
  tier?: GpuTier
  onReady?: () => void
  onFail?: () => void
  reducedMotion?: boolean
}

const TAU = Math.PI * 2
const LOOK_Y = 1.45

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** استوانهٔ گوشه‌گرد با Lathe (پروفیل از پایین به بالا تا نرمال‌ها رو به بیرون باشند) */
function roundedCylinder(radius: number, height: number, corner: number, segments = 96) {
  const c = Math.min(corner, radius * 0.9, height * 0.49)
  const steps = 8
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

function makeCanvasTexture(w: number, h: number, srgb: boolean, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, w, h)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
  return tex
}

export default function HeroScene({ tier = 'high', onReady, onFail, reducedMotion = false }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)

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
    const rnd = mulberry32(20260)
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
    renderer.toneMapping = NeutralToneMapping // رنگ‌ها را کم‌رنگ/شسته نمی‌کند (برخلاف ACES)
    renderer.toneMappingExposure = 1.0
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
    const camera = new PerspectiveCamera(30, 1, 0.1, 100)
    const TAN = Math.tan(MathUtils.degToRad(camera.fov / 2))

    // ───────── نور و محیط (بازتاب نرم روی خامهٔ براق و طلا) ─────────
    const pmrem = track(new PMREMGenerator(renderer))
    const envTarget = track(pmrem.fromScene(new RoomEnvironment(), 0.04))
    scene.environment = envTarget.texture
    scene.environmentIntensity = 0.55

    scene.add(new HemisphereLight('#fff4e0', '#c98a6a', 0.4))
    const key = new DirectionalLight('#fff0d4', 2.3)
    key.position.set(4, 7, 6)
    const rim = new DirectionalLight('#ffb3cc', 1.7)
    rim.position.set(-6, 3, -4)
    const fill = new DirectionalLight('#d6e8ff', 0.45)
    fill.position.set(-5, 2, 5)
    scene.add(key, rim, fill)

    // ───────── تکسچرهای پروسیجرال ─────────
    const crumb = track(
      makeCanvasTexture(128, 128, false, (ctx, w, h) => {
        const img = ctx.createImageData(w, h)
        const n = mulberry32(7)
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
    crumb.repeat.set(10, 1)

    const candleTex = track(
      makeCanvasTexture(64, 64, true, (ctx, w, h) => {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            ctx.fillStyle = (x + y) % 32 < 16 ? '#ff86ab' : '#fffaf2'
            ctx.fillRect(x, y, 1, 1)
          }
        }
      }),
    )
    candleTex.wrapS = candleTex.wrapT = RepeatWrapping
    candleTex.repeat.set(2, 3)

    const flameTex = track(
      makeCanvasTexture(128, 192, true, (ctx) => {
        ctx.clearRect(0, 0, 128, 192)
        const path = () => {
          ctx.beginPath()
          ctx.moveTo(64, 8)
          ctx.bezierCurveTo(104, 70, 122, 112, 64, 184)
          ctx.bezierCurveTo(6, 112, 24, 70, 64, 8)
          ctx.closePath()
        }
        const g = ctx.createRadialGradient(64, 130, 6, 64, 120, 78)
        g.addColorStop(0, '#fffbe6')
        g.addColorStop(0.35, '#ffd95a')
        g.addColorStop(0.75, '#ff9a2e')
        g.addColorStop(1, 'rgba(255,120,30,0.9)')
        ctx.fillStyle = g
        path()
        ctx.fill()
      }),
    )
    const glowTex = track(
      makeCanvasTexture(128, 128, true, (ctx) => {
        const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
        g.addColorStop(0, 'rgba(255,214,120,0.85)')
        g.addColorStop(0.4, 'rgba(255,190,100,0.28)')
        g.addColorStop(1, 'rgba(255,170,80,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 128, 128)
      }),
    )
    const shadowTex = track(
      makeCanvasTexture(128, 128, true, (ctx) => {
        const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
        g.addColorStop(0, 'rgba(58,33,21,0.55)')
        g.addColorStop(0.55, 'rgba(58,33,21,0.22)')
        g.addColorStop(1, 'rgba(58,33,21,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 128, 128)
      }),
    )

    // ───────── متریال‌ها ─────────
    const mat = (p: MeshPhysicalMaterialParameters) => track(new MeshPhysicalMaterial(p))
    const M = {
      sponge: mat({ color: '#7a3b22', roughness: 0.85, bumpMap: crumb, bumpScale: 1.4 }),
      cream: mat({ color: '#ff4f8b', roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.6, sheenColor: new Color('#ff9fc0') }),
      icing: mat({ color: '#ff6ea0', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.18, sheen: 0.5, sheenColor: new Color('#ffe0ea') }),
      rosetteMint: mat({ color: '#8fe3c2', roughness: 0.34, clearcoat: 0.5 }),
      rosette: mat({ color: '#fff1e6', roughness: 0.34, clearcoat: 0.4, sheen: 0.8, sheenColor: new Color('#ffd9e4') }),
      gold: mat({ color: '#e9b949', metalness: 1, roughness: 0.28 }),
      pearl: mat({ color: '#fffaf0', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 }),
      cherry: mat({ color: '#b3001b', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 }),
      stem: mat({ color: '#5b8a3a', roughness: 0.7 }),
      candle: mat({ color: '#ffffff', map: candleTex, roughness: 0.55, clearcoat: 0.3 }),
      wick: mat({ color: '#3a2115', roughness: 0.9 }),
      dough: mat({ color: '#d99a5b', roughness: 0.85, bumpMap: crumb, bumpScale: 1.1 }),
      glaze: mat({ color: '#ff4f8b', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
      cookie: mat({ color: '#d29a58', roughness: 0.9, bumpMap: crumb, bumpScale: 1.6 }),
      chip: mat({ color: '#4a2a1a', roughness: 0.45, clearcoat: 0.5 }),
      cup: new MeshStandardMaterial({ color: '#ff8fb0', roughness: 0.75, flatShading: true }),
      vanilla: mat({ color: '#fff3dc', roughness: 0.36, clearcoat: 0.5, sheen: 0.7, sheenColor: new Color('#ffe7bd') }),
      cookieCream: mat({ color: '#fff6ea', roughness: 0.5 }),
    }
    track(M.cup)

    // ───────── کیک ─────────
    const cake = new Group()
    scene.add(cake)

    const H1 = 1.0
    const R1 = 1.25
    const H2 = 0.8
    const R2 = 0.85
    const CAP_H = 0.14

    const addMesh = (parent: Object3D, geo: BufferGeometry, m: Material, y = 0) => {
      track(geo)
      const mesh = new Mesh(geo, m)
      mesh.position.y = y
      parent.add(mesh)
      return mesh
    }

    /** یک طبقه: ۳ لایه اسفنج + ۲ لایه خامه + کلاهک روکش + دریپ؛ خروجی = ارتفاع بالای کلاهک */
    const addTier = (radius: number, height: number, baseY: number, seedOffset: number) => {
      const spongeH = height * 0.29
      const creamH = height * 0.065
      let y = baseY
      for (let i = 0; i < 3; i++) {
        addMesh(cake, roundedCylinder(radius, spongeH, 0.05), M.sponge, y)
        y += spongeH
        if (i < 2) {
          addMesh(cake, roundedCylinder(radius + 0.035, creamH, creamH * 0.48), M.cream, y)
          y += creamH
        }
      }
      const topY = y
      addMesh(cake, roundedCylinder(radius + 0.04, CAP_H, 0.06), M.icing, topY - 0.02)

      // دریپ: کپسول‌های صاف‌شده که از لبه آویزان‌اند
      const drips = Math.round(radius * 13)
      for (let i = 0; i < drips; i++) {
        const a = (i / drips) * TAU + (rnd() - 0.5) * 0.18 + seedOffset
        const len = rr(0.12, 0.42) * height
        const geo = track(new CapsuleGeometry(0.07, len, 4, 10))
        const d = new Mesh(geo, M.icing)
        const rad = radius + 0.045
        d.position.set(Math.sin(a) * rad, topY - len / 2 + 0.02, Math.cos(a) * rad)
        d.rotation.y = a
        d.scale.set(1, 1, 0.5)
        cake.add(d)
      }
      return topY + CAP_H - 0.02
    }

    // برد طلایی زیر کیک
    addMesh(cake, roundedCylinder(R1 + 0.3, 0.07, 0.03), M.gold, -0.07)
    const cap1 = addTier(R1, H1, 0, 0)
    const tier2Base = cap1 - 0.02
    const cap2 = addTier(R2, H2, tier2Base, 0.4)

    // رزت‌های خامه (تک‌هندسهٔ مشترک)
    const rosetteGeo = track(
      new LatheGeometry(
        [
          [0, 0],
          [0.095, 0],
          [0.105, 0.03],
          [0.09, 0.07],
          [0.07, 0.1],
          [0.05, 0.13],
          [0.03, 0.16],
          [0.012, 0.19],
          [0, 0.21],
        ].map(([x, y]) => new Vector2(x, y)),
        20,
      ),
    )
    const ring = (count: number, radius: number, y: number, fn: (x: number, y: number, z: number, a: number) => void) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU
        fn(Math.sin(a) * radius, y, Math.cos(a) * radius, a)
      }
    }
    let ri = 0
    ring(20, R1 - 0.14, cap1 - 0.01, (x, y, z) => {
      const m = new Mesh(rosetteGeo, ri++ % 2 ? M.rosette : M.rosetteMint)
      m.position.set(x, y, z)
      m.scale.setScalar(rr(0.92, 1.1))
      cake.add(m)
    })
    ring(13, R2 - 0.12, cap2 - 0.01, (x, y, z) => {
      const m = new Mesh(rosetteGeo, M.rosette)
      m.position.set(x, y, z)
      m.scale.setScalar(rr(0.9, 1.05))
      cake.add(m)
    })

    // مرواریدها
    const pearlGeo = track(new SphereGeometry(0.045, 16, 12))
    const pearl = (x: number, y: number, z: number) => {
      const p = new Mesh(pearlGeo, M.pearl)
      p.position.set(x, y, z)
      cake.add(p)
    }
    ring(40, R1 + 0.07, 0.05, pearl)
    ring(28, R2 + 0.07, tier2Base + 0.07, pearl)

    // گیلاس‌ها
    const cherryGeo = track(new SphereGeometry(0.15, 32, 20))
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5
      const g = new Group()
      const body = new Mesh(cherryGeo, M.cherry)
      body.scale.set(1, 0.94, 1)
      g.add(body)
      const curve = new CatmullRomCurve3([new Vector3(0, 0.12, 0), new Vector3(0.03, 0.26, 0.01), new Vector3(0.08, 0.34, 0.02)])
      const stem = new Mesh(track(new TubeGeometry(curve, 12, 0.011, 6)), M.stem)
      g.add(stem)
      g.position.set(Math.sin(a) * 0.38, cap2 + 0.1, Math.cos(a) * 0.38)
      g.rotation.y = a
      cake.add(g)
    }

    // شمع + شعله
    const CANDLE_H = 0.55
    const candle = addMesh(cake, new CylinderGeometry(0.055, 0.055, CANDLE_H, 24), M.candle, cap2 + CANDLE_H / 2 - 0.02)
    candle.position.x = 0
    addMesh(cake, new CylinderGeometry(0.008, 0.008, 0.07, 6), M.wick, cap2 + CANDLE_H - 0.02 + 0.03)
    const flameBaseY = cap2 + CANDLE_H - 0.02 + 0.05
    const flame = new Sprite(track(new SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, toneMapped: false })))
    flame.center.set(0.5, 0.04)
    flame.position.set(0, flameBaseY, 0)
    const glow = new Sprite(track(new SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, toneMapped: false })))
    glow.position.set(0, flameBaseY + 0.16, 0)
    glow.scale.setScalar(1.1)
    const candleLight = new PointLight('#ffb25c', 2.2, 3.2, 2)
    candleLight.position.set(0, flameBaseY + 0.14, 0)
    cake.add(glow, flame, candleLight)

    // سایهٔ نرم زیر کیک شناور
    const shadowMat = track(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false }))
    const shadow = new Mesh(track(new CircleGeometry(2.7, 48)), shadowMat)
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = -0.85
    scene.add(shadow)

    // ───────── شناورها: ماکارون، کاپ‌کیک، دونات، کوکی ─────────
    const sprinkleGeo = track(new CapsuleGeometry(0.018, 0.1, 4, 8))
    const sprinkleColors = ['#ff4f8b', '#ffc21a', '#2fc4a0', '#9b6bff', '#4f8bff', '#ff8a2b']

    const makeMacaron = (shell: string) => {
      const g = new Group()
      const shellMat = mat({ color: shell, roughness: 0.55, clearcoat: 0.35, sheen: 0.6, sheenColor: new Color('#ffffff') })
      const shellGeo = track(new SphereGeometry(0.3, 36, 18))
      for (const sy of [-1, 1]) {
        const s = new Mesh(shellGeo, shellMat)
        s.scale.set(1, 0.36, 1)
        s.position.y = sy * 0.1
        g.add(s)
      }
      addMesh(g, new CylinderGeometry(0.27, 0.27, 0.12, 32), M.cookieCream, 0)
      return g
    }

    const makeCupcake = () => {
      const g = new Group()
      addMesh(g, new CylinderGeometry(0.34, 0.24, 0.34, 18), M.cup, 0.17)
      const layers: Array<[number, number, number]> = [
        [0.31, 0.12, 0.36],
        [0.23, 0.1, 0.5],
        [0.14, 0.08, 0.61],
      ]
      for (const [R, tube, y] of layers) {
        const t = new Mesh(track(new TorusGeometry(R, tube, 18, 44)), M.vanilla)
        t.rotation.x = Math.PI / 2
        t.position.y = y
        g.add(t)
      }
      addMesh(g, new SphereGeometry(0.075, 16, 12), M.vanilla, 0.7)
      const c = new Mesh(track(new SphereGeometry(0.09, 20, 14)), M.cherry)
      c.position.y = 0.79
      g.add(c)
      g.position.y = -0.4
      const wrap = new Group()
      wrap.add(g)
      return wrap
    }

    const makeDonut = () => {
      const g = new Group()
      const dough = new Mesh(track(new TorusGeometry(0.34, 0.15, 24, 56)), M.dough)
      dough.rotation.x = Math.PI / 2
      g.add(dough)
      const glaze = new Mesh(track(new TorusGeometry(0.34, 0.158, 24, 56)), M.glaze)
      glaze.rotation.x = Math.PI / 2
      glaze.scale.z = 0.62
      glaze.position.y = 0.06
      g.add(glaze)
      for (let i = 0; i < 18; i++) {
        const a = rnd() * TAU
        const rad = 0.34 + rr(-0.09, 0.09)
        const s = new Mesh(sprinkleGeo, mat({ color: sprinkleColors[i % sprinkleColors.length], roughness: 0.4 }))
        s.scale.setScalar(0.75)
        s.position.set(Math.cos(a) * rad, 0.14, Math.sin(a) * rad)
        s.rotation.set(Math.PI / 2, 0, rnd() * TAU)
        g.add(s)
      }
      return g
    }

    const makeCookie = () => {
      const g = new Group()
      addMesh(g, roundedCylinder(0.42, 0.13, 0.06, 48), M.cookie, -0.065)
      const chipGeo = track(new DodecahedronGeometry(0.055, 0))
      for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU
        const d = Math.sqrt(rnd()) * 0.3
        const chip = new Mesh(chipGeo, M.chip)
        chip.scale.set(rr(0.8, 1.3), 0.6, rr(0.8, 1.3))
        chip.position.set(Math.cos(a) * d, 0.065, Math.sin(a) * d)
        chip.rotation.set(rnd(), rnd() * TAU, rnd())
        g.add(chip)
      }
      return g
    }

    type Floater = { obj: Object3D; radius: number; speed: number; phase: number; y: number; amp: number; spin: Vector3 }
    const orbit = new Group()
    orbit.rotation.set(0.07, 0, 0.1)
    scene.add(orbit)

    const builders: Array<() => Object3D> = [
      makeCupcake,
      () => makeMacaron('#ff7aa8'),
      makeCookie,
      makeDonut,
      () => makeMacaron('#6fd3ad'),
      makeCookie,
      () => makeMacaron('#ffc94d'),
    ]
    const radii = [3.3, 2.75, 3.5, 2.95, 3.25, 2.7, 3.4]
    const floaters: Floater[] = builders.map((build, i) => {
      const obj = build()
      obj.scale.setScalar(0.85)
      orbit.add(obj)
      return {
        obj,
        radius: radii[i],
        speed: 0.17 + (i % 3) * 0.035,
        phase: (i / builders.length) * TAU,
        y: 0.5 + (((i * 37) % 100) / 100) * 1.9,
        amp: rr(0.08, 0.16),
        spin: new Vector3(rr(-0.5, 0.5), rr(0.3, 0.9), rr(-0.4, 0.4)),
      }
    })

    // ───────── ابر شکرپاش ─────────
    const SPR = narrow ? 110 : 240
    const sprMat = track(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0 }))
    const sprinkles = new InstancedMesh(sprinkleGeo, sprMat, SPR)
    sprinkles.frustumCulled = false
    const home = new Float32Array(SPR * 3)
    const off = new Float32Array(SPR * 3)
    const vel = new Float32Array(SPR * 3)
    const ph = new Float32Array(SPR * 4)
    const tmpColor = new Color()
    for (let i = 0; i < SPR; i++) {
      const u = rnd() * 2 - 1
      const a = rnd() * TAU
      const s = Math.sqrt(1 - u * u)
      const dist = rr(2.0, 4.5)
      let x = Math.cos(a) * s * dist
      const y = u * dist * 0.72 + LOOK_Y
      let z = Math.sin(a) * s * dist
      const h = Math.hypot(x, z)
      if (h < 1.9) {
        x *= 1.9 / (h || 1)
        z *= 1.9 / (h || 1)
      }
      home.set([x, y, z], i * 3)
      ph.set([rnd() * TAU, rnd() * TAU, rr(0.4, 1.2), rr(0.6, 2.2)], i * 4)
      sprinkles.setColorAt(i, tmpColor.set(sprinkleColors[i % sprinkleColors.length]))
    }
    if (sprinkles.instanceColor) sprinkles.instanceColor.needsUpdate = true
    scene.add(sprinkles)

    // ───────── وضعیت و تعامل ─────────
    let yaw = 0.5
    let spin = 0
    let dragging = false
    let lastX = 0
    let moved = 0
    let tiltTX = 0
    let tiltTY = 0
    let tiltX = 0
    let tiltY = 0
    let orbitX = 1
    let orbitZ = 1
    let flameOffUntil = 0
    let relightAt = -1
    let popStart = -10
    let raf = 0
    let last = performance.now()
    let visible = true
    let disposed = false
    let readyFired = false
    let energy = 0
    const dummy = new Object3D()

    const layout = () => {
      const w = host.clientWidth || 1
      const h = host.clientHeight || 1
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      const dist = Math.max(2.4 / TAN, 2.05 / (TAN * camera.aspect))
      camera.position.set(0, 3.2, dist)
      camera.lookAt(0, LOOK_Y, 0)
      camera.updateProjectionMatrix()
      const halfW = TAN * dist * camera.aspect
      // صحنه تمام‌عرض است: روی صفحه‌های پهن شناورها و شکرپاش‌ها در عرض پخش می‌شوند (عمق محدود می‌ماند)
      const spread = (halfW * 0.9) / 3.6
      orbitX = clamp(spread, 0.78, 1.9)
      orbitZ = clamp(spread, 0.78, 1.1)
      request()
    }

    const burst = () => {
      for (let i = 0; i < SPR; i++) {
        const dx = home[i * 3]
        const dy = home[i * 3 + 1] - LOOK_Y
        const dz = home[i * 3 + 2]
        const len = Math.hypot(dx, dy, dz) || 1
        const sp = 3 + rnd() * 5
        vel[i * 3] += (dx / len) * sp
        vel[i * 3 + 1] += (dy / len) * sp + 1.2
        vel[i * 3 + 2] += (dz / len) * sp
      }
      energy = 1
      const now = performance.now()
      popStart = now / 1000
      flameOffUntil = now + 2300
      relightAt = flameOffUntil
      request()
    }

    const update = (now: number, dt: number) => {
      const t = animate ? now / 1000 : 0
      if (!dragging) {
        yaw += ((animate ? 0.32 : 0) + spin) * dt
        spin *= Math.exp(-dt * 2.4)
      }
      const scrollY = Math.min(window.scrollY, 900)
      tiltX += (tiltTX - tiltX) * Math.min(1, dt * 4)
      tiltY += (tiltTY - tiltY) * Math.min(1, dt * 4)

      const bob = Math.sin(t * 1.2) * 0.07
      cake.rotation.set(tiltY * 0.07, yaw + scrollY * 0.0035, -tiltX * 0.045)
      cake.position.y = bob - scrollY * 0.0007
      shadow.scale.setScalar(1 - bob * 0.9)
      shadowMat.opacity = 0.9 - bob * 1.2

      // «پاپ» لحظهٔ کلیک
      const pa = now / 1000 - popStart
      const sq = pa < 1.4 ? Math.exp(-pa * 5.5) * Math.sin(pa * 26) * 0.05 : 0
      cake.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5)

      // شمع
      const lit = now >= flameOffUntil
      flame.visible = lit
      glow.visible = lit
      if (lit) {
        const relightAge = relightAt > 0 ? (now - relightAt) / 1000 : 9
        const flare = relightAge < 0.5 ? 1 + (1 - relightAge / 0.5) * 0.5 : 1
        const fl = animate ? 1 + Math.sin(t * 17) * 0.04 + Math.sin(t * 9.3 + 1) * 0.05 : 1
        flame.scale.set(0.27 * fl * flare, 0.4 * (animate ? 1 + Math.sin(t * 13 + 2) * 0.07 : 1) * flare, 1)
        candleLight.intensity = (2.2 + (animate ? Math.sin(t * 15) * 0.25 : 0)) * flare
        glow.material.opacity = 0.85 + (animate ? Math.sin(t * 11) * 0.1 : 0)
      } else {
        candleLight.intensity = 0
      }

      // شناورها
      for (const f of floaters) {
        const a = f.phase + t * f.speed
        f.obj.position.set(Math.cos(a) * f.radius * orbitX, f.y + Math.sin(t * 0.9 + f.phase * 2) * f.amp, Math.sin(a) * f.radius * orbitZ * 0.85)
        f.obj.rotation.set(f.spin.x * t * 0.6, f.spin.y * t, f.spin.z * t * 0.6)
      }

      // شکرپاش‌ها: فنر برای برگشت پس از انفجار
      let e = 0
      const K = 6
      const damp = Math.exp(-dt * 1.9)
      for (let i = 0; i < SPR; i++) {
        for (let k = 0; k < 3; k++) {
          const idx = i * 3 + k
          vel[idx] += -K * off[idx] * dt
          vel[idx] *= damp
          off[idx] += vel[idx] * dt
          e += Math.abs(vel[idx]) + Math.abs(off[idx])
        }
        const p0 = ph[i * 4]
        const p1 = ph[i * 4 + 1]
        const sp = ph[i * 4 + 2]
        const rs = ph[i * 4 + 3]
        const wob = animate ? 1 : 0
        dummy.position.set(
          (home[i * 3] + Math.sin(t * sp + p0) * 0.09 * wob) * orbitX + off[i * 3],
          home[i * 3 + 1] + Math.sin(t * sp * 1.3 + p1) * 0.12 * wob + off[i * 3 + 1],
          (home[i * 3 + 2] + Math.cos(t * sp + p1) * 0.09 * wob) * orbitZ + off[i * 3 + 2],
        )
        dummy.rotation.set(p0 + t * rs * wob, p1 + t * rs * 0.7 * wob, p0 * 0.5)
        dummy.updateMatrix()
        sprinkles.setMatrixAt(i, dummy.matrix)
      }
      sprinkles.instanceMatrix.needsUpdate = true
      energy = e / (SPR * 3)
    }

    const frameMs = frameInterval(tier)
    let lastDrawn = 0
    const tick = (now: number) => {
      raf = 0
      if (disposed) return
      // دستگاه ضعیف: حداکثر ۳۰ فریم در ثانیه (نصف کار CPU/GPU)
      if (frameMs && now - lastDrawn < frameMs - 2) {
        if (visible && !document.hidden) request()
        return
      }
      lastDrawn = now
      const dt = Math.min((now - last) / 1000 || 0.016, 0.05)
      last = now
      const active = visible && !document.hidden
      if (!active) return
      update(now, dt)
      renderer.render(scene, camera)
      if (!readyFired) {
        readyFired = true
        onReady?.()
      }
      if (animate || dragging || Math.abs(spin) > 0.02 || energy > 0.002 || now < flameOffUntil + 600) request()
    }

    function request() {
      if (!raf && !disposed) raf = requestAnimationFrame(tick)
    }

    // ───────── رویدادها ─────────
    const onDown = (e: PointerEvent) => {
      dragging = true
      lastX = e.clientX
      moved = 0
      try {
        host.setPointerCapture(e.pointerId)
      } catch {
        /* ignore */
      }
      request()
    }
    const onHostMove = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      lastX = e.clientX
      moved += Math.abs(dx)
      yaw += dx * 0.01
      spin = clamp(dx * 0.6, -7, 7)
      request()
    }
    const onUp = () => {
      if (!dragging) return
      dragging = false
      if (moved < 6) burst()
      request()
    }
    const onWinMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect()
      tiltTX = clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1)
      tiltTY = clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1)
      if (!animate) request()
    }
    const onVisibility = () => {
      last = performance.now()
      request()
    }

    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onHostMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    window.addEventListener('pointermove', onWinMove, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      last = performance.now()
      if (visible) request()
    })
    io.observe(host)
    const ro = new ResizeObserver(layout)
    ro.observe(host)

    layout()

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      io.disconnect()
      ro.disconnect()
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onHostMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      window.removeEventListener('pointermove', onWinMove)
      document.removeEventListener('visibilitychange', onVisibility)
      sprinkles.dispose()
      disposables.forEach((d) => d.dispose())
      canvas.removeEventListener('webglcontextlost', onContextLost)
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }, [onReady, onFail, reducedMotion, tier])

  return <div ref={hostRef} className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing" />
}
