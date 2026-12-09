import { describe, expect, it } from 'vitest'
import { hsvToRgb, pointToHueSat, rgbToHsv } from './ColorWheel'

describe('colour wheel maths', () => {
  it('converts primaries both ways', () => {
    expect(hsvToRgb({ h: 0, s: 1, v: 1 })).toBe(0xff0000)
    expect(hsvToRgb({ h: 120, s: 1, v: 1 })).toBe(0x00ff00)
    expect(hsvToRgb({ h: 240, s: 1, v: 1 })).toBe(0x0000ff)
    expect(hsvToRgb({ h: 77, s: 0, v: 1 })).toBe(0xffffff)
    expect(rgbToHsv(0x0000ff)).toEqual({ h: 240, s: 1, v: 1 })
  })

  it('round-trips arbitrary colours', () => {
    for (const c of [0x60a5fa, 0x1e3a8a, 0x123456, 0xfedcba, 0x808080]) {
      expect(hsvToRgb(rgbToHsv(c))).toBe(c)
    }
  })

  it('maps wheel points to hue by angle and saturation by distance', () => {
    expect(pointToHueSat(1, 0)).toEqual({ h: 0, s: 1 })
    expect(pointToHueSat(0, 0.5)).toEqual({ h: 90, s: 0.5 })
    expect(pointToHueSat(-2, 0).s).toBe(1) // clamped outside the rim
  })
})
