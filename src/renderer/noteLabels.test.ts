import { describe, expect, it } from 'vitest'
import {
  clampLabelScale,
  LABEL_SCALE_DEFAULT,
  pillColor,
  pillTop,
  pillWidth,
  pitchClassName,
} from './noteLabels'

describe('pitchClassName', () => {
  it('names pitches with sharps and the ♯ glyph', () => {
    expect(pitchClassName(60)).toBe('C')
    expect(pitchClassName(61)).toBe('C♯')
    expect(pitchClassName(70)).toBe('A♯')
    expect(pitchClassName(71)).toBe('B')
  })

  it('is octave-independent', () => {
    expect(pitchClassName(24)).toBe(pitchClassName(108))
    expect(pitchClassName(21)).toBe('A')
  })
})

describe('pillWidth', () => {
  it('uses the comfortable inset when the bar is wide', () => {
    // 24px white-key bar, 6px "C": pill = bar - 3px inset per side
    expect(pillWidth(6, 24, 40)).toBe(18)
  })

  it('widens past the bar edges for a two-glyph label on a black key', () => {
    // 14px black-key bar, 11.5px "F♯": needs 11.5 + 2×3 = 17.5 > preferred 8,
    // and fits within bar + 6px overhang per side = 26.
    expect(pillWidth(11.5, 14, 40)).toBe(17.5)
    // Narrower still: capped at the overhang limit (4 + 2×6 = 16), padding squeezes.
    expect(pillWidth(11.5, 4, 40)).toBe(16)
  })

  it('returns 0 when the text cannot fit with 1px padding, or the bar is short', () => {
    // 1px bar: 1 + 2×6 = 13 < 11.5 + 2×1.
    expect(pillWidth(11.5, 1, 40)).toBe(0)
    expect(pillWidth(6, 24, 7)).toBe(0)
  })
})

describe('pillTop', () => {
  it('sits inset above the bottom edge on tall bars', () => {
    expect(pillTop(100, 40)).toBe(100 - 4 - 14)
  })

  it('centres on the bar when there is no room to inset', () => {
    expect(pillTop(100, 20)).toBe(100 - 10 - 7)
    // Shorter than the pill: overhangs symmetrically.
    expect(pillTop(100, 8)).toBe(100 - 4 - 7)
  })
})

describe('pillColor', () => {
  it('is a darker shade of the bar colour, channel by channel', () => {
    expect(pillColor(0xffffff)).toBe(0x383838)
    expect(pillColor(0x6060ff)).toBe(0x151538)
    expect(pillColor(0x000000)).toBe(0x000000)
  })
})

describe('label scale', () => {
  it('scales the pill padding and inset with the letter size', () => {
    // 2×: 6px text on a wide bar keeps a 2×3px inset per side.
    expect(pillWidth(12, 40, 60, 2)).toBe(40 - 12)
    // 2× pill is 28px tall with an 8px inset on a tall bar.
    expect(pillTop(100, 60, 2)).toBe(100 - 8 - 28)
  })

  it('lets a big label still fit a narrow black-key bar via the scaled overhang', () => {
    // 16px "F♯" at 1.4×: bar 10px + 2×8.4px overhang = 26.8 ≥ 16 + 2×1.4.
    expect(pillWidth(16, 10, 40, 1.4)).toBeGreaterThan(0)
  })

  it('clamps the scale to 1–2 and falls back to the default on junk', () => {
    expect(clampLabelScale(0.5)).toBe(1)
    expect(clampLabelScale(3)).toBe(2)
    expect(clampLabelScale(Number.NaN)).toBe(LABEL_SCALE_DEFAULT)
  })
})
