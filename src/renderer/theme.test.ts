import { describe, expect, it } from 'vitest'
import { type MidiTrack, TRACK_COLOR_SLOTS } from '../core/midi/types'
import {
  ALL_THEMES,
  accentCSS,
  applyCustomColors,
  customTheme,
  customTrackColors,
  DEFAULT_CUSTOM_COLORS,
  getTrackColor,
  liveNoteColor,
  parseCustomColors,
  pitchColor,
  sharpShade,
  slotColors,
  THEMES,
  type Theme,
  type ThemeId,
} from './theme'

// Compile-time exhaustiveness over the `ThemeId` union.
const EXPECTED_THEME_IDS: Record<ThemeId, true> = {
  dark: true,
  midnight: true,
  neon: true,
  sunset: true,
  ocean: true,
  'smoked-glass': true,
  'aurora-silk': true,
  'lacquer-gold': true,
  opal: true,
  'liquid-glass': true,
  'ember-mist': true,
  custom: true,
}

const track = (colorIndex: number): MidiTrack => ({
  id: 't',
  name: 't',
  channel: 0,
  instrument: 0,
  isDrum: false,
  notes: [],
  colorIndex,
})

describe('getTrackColor', () => {
  // The TrackPanel swatch resolves through this function so the dropdown
  // colour matches the on-canvas note. If this drifts, swatches lie about
  // which track is which — the bug we just fixed.
  it.each(THEMES)('returns the theme palette colour for $name', (theme) => {
    for (let i = 0; i < theme.trackColors.length; i++) {
      expect(getTrackColor(track(i), theme)).toBe(theme.trackColors[i])
    }
  })

  it('wraps colorIndex past the palette length so a 9th track still gets a colour', () => {
    const theme = THEMES[0]!
    const len = theme.trackColors.length
    expect(getTrackColor(track(len), theme)).toBe(theme.trackColors[0])
    expect(getTrackColor(track(len + 3), theme)).toBe(theme.trackColors[3])
  })
})

describe('accentCSS', () => {
  it('renders the numeric accent as a #rrggbb string', () => {
    expect(accentCSS({ accent: 0xf97316 } as Theme)).toBe('#f97316')
    expect(accentCSS({ accent: 0x0000ff } as Theme)).toBe('#0000ff')
  })

  it('every built-in theme has a unique id and an in-range accent', () => {
    const ids = new Set(THEMES.map((t) => t.id))
    expect(ids.size).toBe(THEMES.length)
    for (const theme of THEMES) {
      expect(theme.accent).toBeGreaterThanOrEqual(0)
      expect(theme.accent).toBeLessThanOrEqual(0xffffff)
    }
  })
})

describe('liveNoteColor', () => {
  it('uses the first track palette slot', () => {
    const theme = THEMES[0]!
    expect(liveNoteColor(theme)).toBe(theme.trackColors[0])
  })

  it('falls back to the now-line colour for an empty palette', () => {
    expect(liveNoteColor({ trackColors: [], nowLine: 0xabcdef } as unknown as Theme)).toBe(0xabcdef)
  })
})

describe('theme roster', () => {
  it('retains exactly one catalog entry per persisted ThemeId', () => {
    const ids = ALL_THEMES.map((t) => t.id)
    expect([...ids].sort()).toEqual(Object.keys(EXPECTED_THEME_IDS).sort())
  })

  it.each(THEMES)('$name has exactly TRACK_COLOR_SLOTS track colours', (theme) => {
    expect(theme.trackColors).toHaveLength(TRACK_COLOR_SLOTS)
  })
})

describe('custom theme', () => {
  it('applies picked colours: every track slot, sharps, letters, accent', () => {
    applyCustomColors({ notes: 0x112233, sharps: 0x445566, letters: 0x778899 })
    expect(customTheme.trackColors).toHaveLength(TRACK_COLOR_SLOTS)
    expect(customTheme.trackColors[0]).toBe(0x112233)
    expect(customTheme.sharpColors?.[0]).toBe(0x445566)
    expect(customTheme.labelColor).toBe(0x778899)
    expect(customTheme.accent).toBe(0x112233)
    applyCustomColors(DEFAULT_CUSTOM_COLORS)
  })

  it('rejects malformed saved colours', () => {
    expect(parseCustomColors({ notes: 1, sharps: 2, letters: 3 })).toEqual({
      notes: 1,
      sharps: 2,
      letters: 3,
    })
    expect(parseCustomColors({ notes: 'red', sharps: 2, letters: 3 })).toEqual(
      DEFAULT_CUSTOM_COLORS,
    )
    expect(parseCustomColors(null)).toEqual(DEFAULT_CUSTOM_COLORS)
    expect(parseCustomColors({ notes: 0x1000000, sharps: 0, letters: 0 })).toEqual(
      DEFAULT_CUSTOM_COLORS,
    )
  })
})

describe('custom track palette', () => {
  it('gives every track slot its own colour, track 1 being the pick', () => {
    const { notes, sharps } = customTrackColors({
      notes: 0xff0000,
      sharps: 0x730000,
      letters: 0xffffff,
    })
    expect(notes[0]).toBe(0xff0000)
    expect(notes[1]).toBe(0x00ff00) // +120°
    expect(notes[2]).toBe(0x0000ff) // +240°
    expect(new Set(notes).size).toBe(TRACK_COLOR_SLOTS)
    expect(sharps).toHaveLength(TRACK_COLOR_SLOTS)
    expect(new Set(sharps).size).toBe(TRACK_COLOR_SLOTS)
  })

  it("darkens each track's sharps the way the picked Sharps darkens Notes", () => {
    const { sharps } = customTrackColors({ notes: 0xff0000, sharps: 0x730000, letters: 0 })
    expect(sharps[0]).toBe(0x730000)
    expect(sharps[1]).toBe(0x007300) // same brightness, track 2's hue
  })

  it('keeps grey sharps grey on every track', () => {
    const { sharps } = customTrackColors({ notes: 0xff0000, sharps: 0x404040, letters: 0 })
    expect(new Set(sharps)).toEqual(new Set([0x404040]))
  })
})

describe('pitchColor', () => {
  it('gives sharps the sharp shade and naturals the track colour, per slot', () => {
    const theme = THEMES[0]!
    const { natural, sharp } = slotColors(theme, 2)
    expect(natural).toBe(theme.trackColors[2])
    expect(sharp).toBe(sharpShade(natural))
    expect(pitchColor(theme, 2, 60)).toBe(natural) // C
    expect(pitchColor(theme, 2, 61)).toBe(sharp) // C♯
  })

  it("uses the Custom theme's own sharp for each track", () => {
    applyCustomColors({ notes: 0xff0000, sharps: 0x730000, letters: 0xffffff })
    expect(pitchColor(customTheme, 1, 61)).toBe(customTheme.sharpColors![1])
    expect(pitchColor(customTheme, 1, 60)).toBe(customTheme.trackColors[1])
    applyCustomColors(DEFAULT_CUSTOM_COLORS)
  })
})
