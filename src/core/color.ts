// HSV ⇄ packed 0xRRGGBB. Shared by the colour wheel (UI) and the Custom
// theme's derived track palette (renderer).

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

/** Rotate a colour's hue by `degrees`, keeping saturation and brightness. */
export function rotateHue(rgb: number, degrees: number): number {
  const c = rgbToHsv(rgb)
  return hsvToRgb({ ...c, h: (((c.h + degrees) % 360) + 360) % 360 })
}
