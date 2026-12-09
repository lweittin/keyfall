import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PARTICLE_STYLES } from '../renderer/particleStyles'
import { DEFAULT_CUSTOM_COLORS, THEMES } from '../renderer/theme'
import { CustomizeMenu } from './CustomizeMenu'

vi.mock('../telemetry', () => ({ trackEvent: vi.fn() }))

describe('Appearance panel lifecycle', () => {
  let menu: CustomizeMenu
  let triggerHost: HTMLDivElement
  let panelHost: HTMLDivElement
  let frames: Map<number, FrameRequestCallback>
  let nextFrame: number

  beforeEach(() => {
    vi.useFakeTimers()
    frames = new Map()
    nextFrame = 0
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        const id = ++nextFrame
        frames.set(id, callback)
        return id
      }),
    )
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((id: number) => frames.delete(id)),
    )
    triggerHost = document.createElement('div')
    panelHost = document.createElement('div')
    document.body.append(triggerHost, panelHost)
    menu = new CustomizeMenu(triggerHost, panelHost, THEMES, PARTICLE_STYLES, {
      onSelectTheme: vi.fn(),
      onSelectParticle: vi.fn(),
      onToggleChord: vi.fn(),
      onToggleNoteLabels: vi.fn(),
      transpose: () => 0,
      canTranspose: () => false,
      onTranspose: vi.fn(),
      volume: () => 1,
      onVolume: vi.fn(),
      labelScale: () => 1.4,
      onLabelScale: vi.fn(),
      customColors: () => DEFAULT_CUSTOM_COLORS,
      onCustomColors: vi.fn(),
      onSelectLocale: vi.fn(),
    })
  })

  afterEach(() => {
    menu.dispose()
    triggerHost.remove()
    panelHost.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function panel(): HTMLElement {
    return panelHost.querySelector<HTMLElement>('.ts-customize-menu')!
  }

  function advanceAnchor(): void {
    const [id, callback] = [...frames.entries()][0]!
    frames.delete(id)
    callback(16)
  }

  it('Escape closes the panel, returns focus, and stops following the anchor', () => {
    menu.trigger.click()
    expect(menu.trigger.getAttribute('aria-expanded')).toBe('true')
    expect(panel().getAttribute('aria-hidden')).toBe('false')
    expect(document.body.classList.contains('appearance-open')).toBe(true)
    expect(frames.size).toBe(1)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

    expect(menu.trigger.getAttribute('aria-expanded')).toBe('false')
    expect(panel().getAttribute('aria-hidden')).toBe('true')
    expect(document.activeElement).toBe(menu.trigger)
    expect(document.body.classList.contains('appearance-open')).toBe(false)
    expect(frames.size).toBe(0)
  })

  it('keeps the panel below a moving trigger without creating multiple frame loops', () => {
    let bottom = 80
    vi.spyOn(menu.trigger, 'getBoundingClientRect').mockImplementation(() => ({
      top: bottom - 32,
      bottom,
      left: 500,
      right: 640,
      width: 140,
      height: 32,
      x: 500,
      y: bottom - 32,
      toJSON: () => ({}),
    }))
    menu.trigger.click()
    expect(panel().style.top).toBe('88px')

    bottom = 116
    advanceAnchor()
    expect(panel().style.top).toBe('124px')
    expect(frames.size).toBe(1)
    const stableStyle = panel().getAttribute('style')
    advanceAnchor()
    expect(panel().getAttribute('style')).toBe(stableStyle)
    expect(frames.size).toBe(1)

    panel().querySelector<HTMLButtonElement>('.panel-close-btn')!.click()
    expect(frames.size).toBe(0)
    expect(document.activeElement).toBe(menu.trigger)
  })

  it('disposing immediately after opening leaves no delayed listeners, frame, or wrappers', () => {
    const addListener = vi.spyOn(document, 'addEventListener')
    menu.trigger.click()
    menu.dispose()
    const callsAtDispose = addListener.mock.calls.length
    vi.runOnlyPendingTimers()

    expect(addListener).toHaveBeenCalledTimes(callsAtDispose)
    expect(frames.size).toBe(0)
    expect(triggerHost.childElementCount).toBe(0)
    expect(panelHost.childElementCount).toBe(0)
    expect(document.body.classList.contains('appearance-open')).toBe(false)
  })
})

describe('Settings transpose row', () => {
  function build(opts: { value: number; can: boolean }) {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
    const triggerHost = document.createElement('div')
    const panelHost = document.createElement('div')
    document.body.append(triggerHost, panelHost)
    const onTranspose = vi.fn()
    const menu = new CustomizeMenu(triggerHost, panelHost, THEMES, PARTICLE_STYLES, {
      onSelectTheme: vi.fn(),
      onSelectParticle: vi.fn(),
      onToggleChord: vi.fn(),
      onToggleNoteLabels: vi.fn(),
      onSelectLocale: vi.fn(),
      transpose: () => opts.value,
      canTranspose: () => opts.can,
      onTranspose,
      volume: () => 1,
      onVolume: vi.fn(),
      labelScale: () => 1.4,
      onLabelScale: vi.fn(),
      customColors: () => DEFAULT_CUSTOM_COLORS,
      onCustomColors: vi.fn(),
    })
    const btn = (label: string) =>
      panelHost.querySelector<HTMLButtonElement>(`.customize-transpose [aria-label="${label}"]`)!
    return { menu, onTranspose, btn, panelHost }
  }

  afterEach(() => {
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('steps and resets the song transpose in Play mode', () => {
    const { menu, onTranspose, btn, panelHost } = build({ value: 2, can: true })
    expect(panelHost.querySelector('.customize-transpose .hud-transpose-val')!.textContent).toBe(
      '+2',
    )
    btn('Transpose up one semitone').click()
    btn('Transpose down one semitone').click()
    btn('Reset transpose to zero').click()
    expect(onTranspose.mock.calls).toEqual([[3], [1], [0]])
    menu.dispose()
  })

  it('shows the volume as a percent and reports slider moves', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
    const panelHost = document.createElement('div')
    const triggerHost = document.createElement('div')
    document.body.append(triggerHost, panelHost)
    const onVolume = vi.fn()
    const menu = new CustomizeMenu(triggerHost, panelHost, THEMES, PARTICLE_STYLES, {
      onSelectTheme: vi.fn(),
      onSelectParticle: vi.fn(),
      onToggleChord: vi.fn(),
      onToggleNoteLabels: vi.fn(),
      onSelectLocale: vi.fn(),
      transpose: () => 0,
      canTranspose: () => false,
      onTranspose: vi.fn(),
      volume: () => 1,
      onVolume,
      labelScale: () => 1.4,
      onLabelScale: vi.fn(),
      customColors: () => DEFAULT_CUSTOM_COLORS,
      onCustomColors: vi.fn(),
    })
    expect(panelHost.querySelector('.customize-volume-val')!.textContent).toBe('100%')
    const slider = panelHost.querySelector<HTMLInputElement>('.customize-volume input')!
    slider.value = '0.45'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    expect(onVolume).toHaveBeenCalledWith(0.45)
    menu.dispose()
  })

  it('shows the Custom colour editor only for the Custom theme and edits the chosen target', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
    const triggerHost = document.createElement('div')
    const panelHost = document.createElement('div')
    document.body.append(triggerHost, panelHost)
    const onCustomColors = vi.fn()
    const menu = new CustomizeMenu(triggerHost, panelHost, THEMES, PARTICLE_STYLES, {
      onSelectTheme: vi.fn(),
      onSelectParticle: vi.fn(),
      onToggleChord: vi.fn(),
      onToggleNoteLabels: vi.fn(),
      onSelectLocale: vi.fn(),
      transpose: () => 0,
      canTranspose: () => false,
      onTranspose: vi.fn(),
      volume: () => 1,
      onVolume: vi.fn(),
      labelScale: () => 1.4,
      onLabelScale: vi.fn(),
      customColors: () => DEFAULT_CUSTOM_COLORS,
      onCustomColors,
    })
    expect(panelHost.querySelector('.customize-custom')).toBeNull()
    menu.setTheme(THEMES.findIndex((th) => th.id === 'custom'))
    expect(panelHost.querySelector('.customize-custom')).not.toBeNull()
    const targets = panelHost.querySelectorAll<HTMLButtonElement>('.customize-custom-target')
    expect(targets).toHaveLength(3)
    targets[1]!.click() // Sharps
    const value = panelHost.querySelector<HTMLInputElement>('.color-wheel__value')!
    value.value = '1'
    value.dispatchEvent(new Event('input', { bubbles: true }))
    const sent = onCustomColors.mock.calls[0]![0]
    expect(sent.notes).toBe(DEFAULT_CUSTOM_COLORS.notes)
    expect(sent.letters).toBe(DEFAULT_CUSTOM_COLORS.letters)
    expect(sent.sharps).not.toBe(DEFAULT_CUSTOM_COLORS.sharps)
    menu.dispose()
  })

  it('is disabled when there is no song in Play mode', () => {
    const { menu, btn } = build({ value: 0, can: false })
    expect(btn('Transpose up one semitone').disabled).toBe(true)
    expect(btn('Transpose down one semitone').disabled).toBe(true)
    expect(btn('Reset transpose to zero').disabled).toBe(true)
    menu.dispose()
  })
})
