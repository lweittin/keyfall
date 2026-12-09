import { createEffect, createSignal, onMount } from 'solid-js'
import { t } from '../i18n'

// HSV colour wheel: hue around the ring, saturation from centre to edge, and a
// brightness slider underneath — the picker most paint programs use. Drawn
// once into a canvas at full brightness; dragging only moves the marker.

export interface Hsv {
  h: number // 0–360
  s: number // 0–1
  v: number // 0–1
}

export function hsvToRgb({ h, s, v }: Hsv): number {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
  }
  return (f(5) << 16) | (f(3) << 8) | f(1)
}

export function rgbToHsv(rgb: number): Hsv {
  const r = ((rgb >> 16) & 0xff) / 255
  const g = ((rgb >> 8) & 0xff) / 255
  const b = (rgb & 0xff) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

// Point on the wheel (relative to its centre, radius-normalised) → hue + sat.
export function pointToHueSat(dx: number, dy: number): { h: number; s: number } {
  let h = (Math.atan2(dy, dx) * 180) / Math.PI
  if (h < 0) h += 360
  return { h, s: Math.min(1, Math.hypot(dx, dy)) }
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`

interface Props {
  value: () => number
  onChange: (rgb: number) => void
  size?: number
}

export function ColorWheel(props: Props) {
  const size = props.size ?? 176
  const [hsv, setHsv] = createSignal<Hsv>(rgbToHsv(props.value()))
  let canvas!: HTMLCanvasElement

  // Follow outside changes (switching Notes → Sharps) but keep our own hue
  // while it still maps to the same colour (grey and black lose hue).
  createEffect(() => {
    const v = props.value()
    if (hsvToRgb(hsv()) !== v) setHsv(rgbToHsv(v))
  })

  const commit = (next: Hsv) => {
    setHsv(next)
    props.onChange(hsvToRgb(next))
  }

  onMount(() => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const px = Math.round(size * dpr)
    canvas.width = px
    canvas.height = px
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(px, px)
    const r = px / 2
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const dx = (x + 0.5 - r) / r
        const dy = (y + 0.5 - r) / r
        const dist = Math.hypot(dx, dy)
        if (dist > 1) continue
        const { h, s } = pointToHueSat(dx, dy)
        const c = hsvToRgb({ h, s, v: 1 })
        const i = (y * px + x) * 4
        img.data[i] = (c >> 16) & 0xff
        img.data[i + 1] = (c >> 8) & 0xff
        img.data[i + 2] = c & 0xff
        // Soft 1px edge.
        img.data[i + 3] = Math.round(255 * Math.min(1, (1 - dist) * r))
      }
    }
    ctx.putImageData(img, 0, 0)
  })

  const pick = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    const rad = rect.width / 2
    const { h, s } = pointToHueSat(
      (e.clientX - rect.left - rad) / rad,
      (e.clientY - rect.top - rad) / rad,
    )
    // Picking on the wheel at zero brightness would do nothing visible.
    commit({ h, s, v: hsv().v < 0.05 ? 1 : hsv().v })
  }

  const marker = () => {
    const { h, s } = hsv()
    const a = (h * Math.PI) / 180
    return {
      left: `${50 + Math.cos(a) * s * 50}%`,
      top: `${50 + Math.sin(a) * s * 50}%`,
      background: hex(hsvToRgb(hsv())),
    }
  }

  return (
    <div class="color-wheel">
      <div
        class="color-wheel__disc"
        style={{ width: `${size}px`, height: `${size}px` }}
        role="slider"
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv().h)}
        aria-label={t('customize.custom.wheel')}
        aria-valuetext={hex(props.value())}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId)
          pick(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) pick(e)
        }}
      >
        <canvas ref={canvas} style={{ width: '100%', height: '100%' }} />
        {/* Wheel is drawn at full brightness; darken it to match the slider. */}
        <span
          class="color-wheel__shade"
          style={{ opacity: String(1 - hsv().v) }}
          aria-hidden="true"
        />
        <span class="color-wheel__marker" style={marker()} />
      </div>
      <input
        type="range"
        class="color-wheel__value"
        min="0"
        max="1"
        step="0.01"
        value={hsv().v}
        aria-label={t('customize.custom.brightness')}
        style={{
          background: `linear-gradient(to right, #000, ${hex(hsvToRgb({ ...hsv(), v: 1 }))})`,
        }}
        onInput={(e) => commit({ ...hsv(), v: parseFloat(e.currentTarget.value) })}
      />
      <span class="color-wheel__hex">{hex(props.value())}</span>
    </div>
  )
}
