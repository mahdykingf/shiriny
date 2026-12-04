// افکت صوتی کوچک و سنتز‌شده (بدون فایل صوتی): فقط پس از لمس کاربر ساخته می‌شود
let ctx: AudioContext | null = null

export function playSfx(kind: 'on' | 'off' | 'win', step = 0) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    const t0 = ctx.currentTime
    const notes = kind === 'win' ? [523, 659, 784, 1047] : [kind === 'on' ? 440 * Math.pow(2, (step % 6) / 12 * 2) : 300]
    notes.forEach((f, i) => {
      const o = ctx!.createOscillator()
      const g = ctx!.createGain()
      const t = t0 + i * 0.07
      o.type = kind === 'win' ? 'triangle' : 'sine'
      o.frequency.setValueAtTime(f, t)
      o.frequency.exponentialRampToValueAtTime(f * (kind === 'off' ? 0.7 : 1.6), t + 0.09)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.1, t + 0.012)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
      o.connect(g).connect(ctx!.destination)
      o.start(t)
      o.stop(t + 0.18)
    })
  } catch {
    /* صدا اختیاری است */
  }
}
