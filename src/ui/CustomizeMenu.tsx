import { createSignal, For, Show } from 'solid-js'
import { render } from 'solid-js/web'
import { LOCALES, type LocaleCode, locale, t } from '../i18n'
import { LABEL_SCALE_MAX, LABEL_SCALE_MIN } from '../renderer/noteLabels'
import type { ParticleStyle, ParticleStyleInfo } from '../renderer/particleStyles'
import { accentCSS, type CustomColors, customPreview, type Theme } from '../renderer/theme'
import { TRANSPOSE_LIMIT } from '../store/state'
import { trackEvent } from '../telemetry'
import { ColorWheel } from './ColorWheel'
import { formatTranspose } from './ControlsView'
import { icons } from './icons'
import { FEEDBACK_URL, isNarrowViewport } from './utils'

// Aesthetics popover — collapses theme, particles, and chord overlay (three
// previously-separate topbar pills) into one trigger. Reduces topbar noise
// while keeping every option one tap away once opened.
//
// Pattern mirrors InstrumentMenu: a pill trigger anchored in the topbar +
// a fixed-position popover anchored under it (or rendered as a
// bottom sheet on narrow viewports via shared CSS).

export interface CustomizeMenuCallbacks {
  onSelectTheme: (index: number) => void
  onSelectParticle: (index: number) => void
  onToggleChord: () => void
  onToggleNoteLabels: () => void
  onSelectLocale: (code: LocaleCode) => void
  transpose: () => number
  canTranspose: () => boolean
  onTranspose: (semitones: number) => void
  volume: () => number
  onVolume: (v: number) => void
  labelScale: () => number
  onLabelScale: (scale: number) => void
  customColors: () => CustomColors
  onCustomColors: (c: CustomColors) => void
}

interface TriggerProps {
  label: () => string
  accent: () => string
  isOpen: () => boolean
  onToggle: () => void
  registerEl: (el: HTMLButtonElement) => void
}

function TriggerView(props: TriggerProps) {
  return (
    <button
      ref={(el) => props.registerEl(el)}
      class="ts-pill ts-pill--customize"
      classList={{ 'ts-pill--open': props.isOpen() }}
      id="ts-customize"
      type="button"
      aria-label={t('customize.aria')}
      aria-haspopup="dialog"
      aria-expanded={props.isOpen()}
      aria-controls="ts-appearance-panel"
      data-tip={t('customize.aria')}
      onClick={() => props.onToggle()}
    >
      <span
        class="ts-customize-icon"
        id="ts-customize-icon"
        aria-hidden="true"
        style={{ color: props.accent() }}
        innerHTML={icons.gear(18)}
      />
    </button>
  )
}

interface MenuProps {
  themes: readonly Theme[]
  particles: readonly ParticleStyleInfo[]
  themeIndex: () => number
  particleIndex: () => number
  chordOn: () => boolean
  noteLabelsOn: () => boolean
  isOpen: () => boolean
  isSheet: () => boolean
  onSelectTheme: (i: number) => void
  onSelectParticle: (i: number) => void
  onToggleChord: () => void
  onToggleNoteLabels: () => void
  onSelectLocale: (code: LocaleCode) => void
  transpose: () => number
  canTranspose: () => boolean
  onTranspose: (semitones: number) => void
  volume: () => number
  onVolume: (v: number) => void
  labelScale: () => number
  onLabelScale: (scale: number) => void
  customColors: () => CustomColors
  onCustomColors: (c: CustomColors) => void
  onClose: () => void
  registerEl: (el: HTMLElement) => void
}

type CustomTarget = keyof CustomColors
const CUSTOM_TARGETS: readonly CustomTarget[] = ['notes', 'sharps', 'letters']

// Custom theme: pick which colour to edit, then set it on the wheel.
function CustomColorsEditor(props: {
  colors: () => CustomColors
  onChange: (c: CustomColors) => void
}) {
  const [target, setTarget] = createSignal<CustomTarget>('notes')
  return (
    <div class="customize-custom">
      <div class="customize-custom-targets">
        <For each={CUSTOM_TARGETS}>
          {(key) => (
            <button
              type="button"
              class="customize-custom-target"
              classList={{ 'customize-custom-target--on': target() === key }}
              aria-pressed={target() === key}
              onClick={() => setTarget(key)}
            >
              <span
                class="customize-custom-swatch"
                aria-hidden="true"
                style={{ background: `#${props.colors()[key].toString(16).padStart(6, '0')}` }}
              />
              {t(`customize.custom.${key}`)}
            </button>
          )}
        </For>
      </div>
      <ColorWheel
        value={() => props.colors()[target()]}
        onChange={(rgb) => props.onChange({ ...props.colors(), [target()]: rgb })}
      />
    </div>
  )
}

function MenuView(props: MenuProps) {
  return (
    <div
      ref={(el) => props.registerEl(el)}
      id="ts-appearance-panel"
      role="dialog"
      aria-labelledby="ts-appearance-title"
      aria-hidden={!props.isOpen()}
      inert={!props.isOpen()}
      class="ts-popover ts-customize-menu"
      classList={{
        'ts-popover--open': props.isOpen(),
        'popover--sheet': props.isSheet(),
      }}
    >
      <div class="panel-header">
        <span class="panel-label" id="ts-appearance-title">
          {t('customize.title')}
        </span>
        <button
          class="panel-close-btn"
          type="button"
          aria-label={t('midiPicker.close')}
          onClick={() => props.onClose()}
          innerHTML={icons.close(14)}
        />
      </div>

      <div class="ts-customize-body">
        <div class="customize-section">
          <div class="customize-section-head">
            <span class="customize-section-label">{t('customize.theme')}</span>
            <span class="customize-section-value">{props.themes[props.themeIndex()]?.name}</span>
          </div>
          <div class="customize-theme-grid">
            <For each={props.themes}>
              {(theme, index) => {
                const isNew = theme.id === 'opal' || theme.id === 'liquid-glass'
                return (
                  <button
                    class="customize-theme-tile"
                    classList={{
                      'customize-theme-tile--on': props.themeIndex() === index(),
                      'customize-theme-tile--material': !!theme.noteMaterial,
                      'customize-theme-tile--new': isNew,
                    }}
                    style={{
                      '--theme-accent':
                        theme.id === 'custom'
                          ? `#${props.customColors().notes.toString(16).padStart(6, '0')}`
                          : accentCSS(theme),
                    }}
                    data-material={theme.noteMaterial}
                    type="button"
                    title={theme.name}
                    aria-label={`${theme.name} theme`}
                    aria-describedby={isNew ? `new-theme-${theme.id}` : undefined}
                    aria-pressed={props.themeIndex() === index()}
                    onClick={() => props.onSelectTheme(index())}
                  >
                    <span
                      class="customize-theme-tile-dot"
                      aria-hidden="true"
                      style={{
                        background:
                          theme.id === 'custom'
                            ? customPreview(props.customColors())
                            : (theme.preview ?? accentCSS(theme)),
                      }}
                    />
                    <span class="customize-theme-tile-label">{theme.name}</span>
                    {isNew && (
                      <span class="customize-theme-new" id={`new-theme-${theme.id}`}>
                        {t('customize.new')}
                      </span>
                    )}
                  </button>
                )
              }}
            </For>
          </div>
          <Show when={props.themes[props.themeIndex()]?.id === 'custom'}>
            <CustomColorsEditor colors={props.customColors} onChange={props.onCustomColors} />
          </Show>
        </div>

        <div class="customize-section">
          <div class="customize-section-head">
            <span class="customize-section-label">{t('customize.particles')}</span>
            <span class="customize-section-value">
              {props.particles[props.particleIndex()]?.name}
            </span>
          </div>
          <div class="customize-particle-row">
            <For each={props.particles}>
              {(p, i) => (
                <button
                  class="customize-particle-chip"
                  classList={{ 'customize-particle-chip--on': props.particleIndex() === i() }}
                  type="button"
                  title={p.name}
                  aria-label={`${p.name} particles`}
                  aria-pressed={props.particleIndex() === i()}
                  onClick={() => props.onSelectParticle(i())}
                >
                  <span
                    class="customize-particle-chip-glyph"
                    data-style={p.id}
                    aria-hidden="true"
                    innerHTML={PARTICLE_GLYPHS[p.id] ?? PARTICLE_GLYPHS['sparks'] ?? ''}
                  />
                  <span class="customize-particle-chip-label">{p.name}</span>
                  <span
                    class="customize-particle-check"
                    aria-hidden="true"
                    innerHTML={icons.check(11)}
                  />
                </button>
              )}
            </For>
          </div>
        </div>

        <div class="customize-section">
          <div class="customize-section-head">
            <span class="customize-section-label">{t('customize.language')}</span>
          </div>
          <div class="customize-locale-row">
            <For each={LOCALES}>
              {(l) => (
                <button
                  class="customize-locale-chip"
                  classList={{ 'customize-locale-chip--on': l.code === locale.value }}
                  type="button"
                  data-locale={l.code}
                  aria-label={l.nativeName}
                  aria-pressed={l.code === locale.value}
                  onClick={() => props.onSelectLocale(l.code)}
                >
                  <span class="customize-locale-chip-label">{l.nativeName}</span>
                </button>
              )}
            </For>
          </div>
        </div>

        {/* Master volume for Play and Learn. Saved; the HUD keeps a mute. */}
        <div class="customize-section customize-volume">
          <span class="customize-toggle-body">
            <span class="customize-toggle-name">{t('customize.volume')}</span>
            <span class="customize-toggle-sub">{t('customize.volume.sub')}</span>
          </span>
          <span class="customize-volume-control">
            <input
              type="range"
              class="mini-slider"
              min="0"
              max="1"
              step="0.05"
              value={props.volume()}
              style={{ '--pct': `${props.volume() * 100}%` }}
              aria-label={t('customize.volume')}
              onInput={(e) => props.onVolume(parseFloat(e.currentTarget.value))}
            />
            <span class="customize-volume-val">{Math.round(props.volume() * 100)}%</span>
          </span>
        </div>

        {/* Per-song pitch shift, Play mode only. The value resets it to 0. */}
        <div class="customize-section customize-transpose">
          <span class="customize-toggle-body">
            <span class="customize-toggle-name">{t('customize.transpose')}</span>
            <span class="customize-toggle-sub">{t('customize.transpose.sub')}</span>
          </span>
          <span class="hud-transpose" classList={{ 'is-disabled': !props.canTranspose() }}>
            <button
              type="button"
              class="hud-transpose-step"
              aria-label={t('hud.aria.transposeDown')}
              disabled={!props.canTranspose() || props.transpose() <= -TRANSPOSE_LIMIT}
              onClick={() => props.onTranspose(props.transpose() - 1)}
            >
              −
            </button>
            <button
              type="button"
              class="hud-transpose-val"
              data-off={props.transpose() === 0 ? undefined : ''}
              aria-label={t('hud.aria.transposeReset')}
              disabled={!props.canTranspose()}
              onClick={() => props.onTranspose(0)}
            >
              {formatTranspose(props.transpose())}
            </button>
            <button
              type="button"
              class="hud-transpose-step"
              aria-label={t('hud.aria.transposeUp')}
              disabled={!props.canTranspose() || props.transpose() >= TRANSPOSE_LIMIT}
              onClick={() => props.onTranspose(props.transpose() + 1)}
            >
              +
            </button>
          </span>
        </div>

        <div class="customize-section customize-section--toggle">
          <button
            class="customize-toggle"
            classList={{ 'customize-toggle--on': props.chordOn() }}
            type="button"
            aria-pressed={props.chordOn() ? 'true' : 'false'}
            onClick={() => props.onToggleChord()}
          >
            <span class="customize-toggle-body">
              <span class="customize-toggle-name">{t('customize.chord')}</span>
              <span class="customize-toggle-sub">{t('customize.chord.sub')}</span>
            </span>
            <span class="customize-toggle-switch" aria-hidden="true">
              <span class="customize-toggle-knob"></span>
            </span>
          </button>
          <button
            class="customize-toggle"
            classList={{ 'customize-toggle--on': props.noteLabelsOn() }}
            type="button"
            aria-pressed={props.noteLabelsOn() ? 'true' : 'false'}
            onClick={() => props.onToggleNoteLabels()}
          >
            <span class="customize-toggle-body">
              <span class="customize-toggle-name">{t('customize.noteLabels')}</span>
              <span class="customize-toggle-sub">{t('customize.noteLabels.sub')}</span>
            </span>
            <span class="customize-toggle-switch" aria-hidden="true">
              <span class="customize-toggle-knob"></span>
            </span>
          </button>
          {/* Only meaningful while labels are on. */}
          <Show when={props.noteLabelsOn()}>
            <div class="customize-volume customize-label-size">
              <span class="customize-toggle-body">
                <span class="customize-toggle-name">{t('customize.labelSize')}</span>
              </span>
              <span class="customize-volume-control">
                <input
                  type="range"
                  class="mini-slider"
                  min={LABEL_SCALE_MIN}
                  max={LABEL_SCALE_MAX}
                  step="0.1"
                  value={props.labelScale()}
                  style={{
                    '--pct': `${((props.labelScale() - LABEL_SCALE_MIN) / (LABEL_SCALE_MAX - LABEL_SCALE_MIN)) * 100}%`,
                  }}
                  aria-label={t('customize.labelSize')}
                  onInput={(e) => props.onLabelScale(parseFloat(e.currentTarget.value))}
                />
                <span class="customize-volume-val">{Math.round(props.labelScale() * 100)}%</span>
              </span>
            </div>
          </Show>
        </div>

        <div class="customize-section customize-section--footer">
          <a
            class="customize-feedback-card"
            href={FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent('feedback_clicked', { source: 'customize_menu' })}
          >
            <span class="customize-feedback-icon" aria-hidden="true">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.9"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 9.6 9.6 0 0 1-4-.9L3 21l1.9-5.5a8.38 8.38 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3 8.38 8.38 0 0 1 21 11.5z" />
              </svg>
            </span>
            <span class="customize-feedback-label">{t('feedback.menu')}</span>
            <svg
              class="customize-feedback-arrow"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M7 17L17 7" />
              <path d="M8 7h9v9" />
            </svg>
          </a>
        </div>
      </div>
    </div>
  )
}

export class CustomizeMenu {
  private triggerElement!: HTMLButtonElement

  // Component refreshes replace the DOM node while this controller survives.
  // Always anchor and handle outside clicks against the current button.
  get trigger(): HTMLButtonElement {
    return this.triggerElement
  }
  private menu!: HTMLElement
  private isOpen = false
  private disposeTrigger: (() => void) | null = null
  private disposeMenu: (() => void) | null = null
  private menuWrapper: HTMLDivElement | null = null
  private triggerWrapper: HTMLDivElement | null = null
  private anchorFrame = 0

  private readonly setThemeIdx: (v: number) => void
  private readonly themeIdxFn: () => number
  private readonly setParticleIdx: (v: number) => void
  private readonly particleIdxFn: () => number
  private readonly setChordOn: (v: boolean) => void
  private readonly chordOnFn: () => boolean
  private readonly setNoteLabelsOn: (v: boolean) => void
  private readonly setIsOpen: (v: boolean) => void
  private readonly setIsSheet: (v: boolean) => void
  private readonly setLabel: (v: string) => void
  private readonly setAccent: (v: string) => void

  private onDocPointer = (e: PointerEvent): void => {
    const target = e.target as Node
    if (this.menu.contains(target)) return
    if (this.trigger.contains(target)) return
    this.close()
  }
  private onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.isOpen) {
      e.preventDefault()
      this.close(true)
    }
  }
  private onResize = (): void => {
    if (!this.isOpen) return
    if (this.menu.classList.contains('popover--sheet') || isNarrowViewport()) {
      this.close()
      return
    }
    this.positionUnder()
  }
  // A theme label or the top strip's responsive/entrance transition can move
  // the trigger after the opening click. Follow its actual screen rectangle
  // while open so the panel never covers its own trigger during that motion.
  private followAnchor = (): void => {
    if (!this.isOpen) return
    if (!this.menu.classList.contains('popover--sheet')) this.positionUnder()
    this.anchorFrame = requestAnimationFrame(this.followAnchor)
  }

  constructor(
    triggerHost: HTMLElement,
    popoverHost: HTMLElement,
    private themes: readonly Theme[],
    particles: readonly ParticleStyleInfo[],
    callbacks: CustomizeMenuCallbacks,
  ) {
    const [themeIdx, setThemeIdx] = createSignal(0)
    const [particleIdx, setParticleIdx] = createSignal(0)
    const [chordOn, setChordOn] = createSignal(false)
    const [noteLabelsOn, setNoteLabelsOn] = createSignal(false)
    const [isOpen, setIsOpen] = createSignal(false)
    const [isSheet, setIsSheet] = createSignal(false)
    const [label, setLabel] = createSignal(t('customize.theme'))
    const [accent, setAccent] = createSignal('var(--accent)')

    this.themeIdxFn = themeIdx
    this.setThemeIdx = setThemeIdx
    this.particleIdxFn = particleIdx
    this.setParticleIdx = setParticleIdx
    this.chordOnFn = chordOn
    this.setChordOn = setChordOn
    this.setNoteLabelsOn = setNoteLabelsOn
    this.setIsOpen = setIsOpen
    this.setIsSheet = setIsSheet
    this.setLabel = setLabel
    this.setAccent = setAccent

    // Trigger: render into its own wrapper so the host gets exactly our pill
    // and nothing else. We capture the button ref so existing callers can
    // continue treating `.trigger` as a real DOM node.
    const triggerWrapper = document.createElement('div')
    triggerWrapper.style.display = 'contents'
    triggerHost.appendChild(triggerWrapper)
    this.triggerWrapper = triggerWrapper
    this.disposeTrigger = render(
      () => (
        <TriggerView
          label={label}
          accent={accent}
          isOpen={isOpen}
          onToggle={() => this.toggle()}
          registerEl={(el) => {
            this.triggerElement = el
          }}
        />
      ),
      triggerWrapper,
    )

    const menuWrapper = document.createElement('div')
    popoverHost.appendChild(menuWrapper)
    this.menuWrapper = menuWrapper
    this.disposeMenu = render(
      () => (
        <MenuView
          themes={themes}
          particles={particles}
          themeIndex={themeIdx}
          particleIndex={particleIdx}
          chordOn={chordOn}
          noteLabelsOn={noteLabelsOn}
          isOpen={isOpen}
          isSheet={isSheet}
          onSelectTheme={(i) => callbacks.onSelectTheme(i)}
          onSelectParticle={(i) => callbacks.onSelectParticle(i)}
          onToggleChord={() => callbacks.onToggleChord()}
          onToggleNoteLabels={() => callbacks.onToggleNoteLabels()}
          onSelectLocale={(code) => callbacks.onSelectLocale(code)}
          transpose={() => callbacks.transpose()}
          canTranspose={() => callbacks.canTranspose()}
          onTranspose={(n) => callbacks.onTranspose(n)}
          volume={() => callbacks.volume()}
          onVolume={(v) => callbacks.onVolume(v)}
          labelScale={() => callbacks.labelScale()}
          onLabelScale={(k) => callbacks.onLabelScale(k)}
          customColors={() => callbacks.customColors()}
          onCustomColors={(c) => callbacks.onCustomColors(c)}
          onClose={() => this.close(true)}
          registerEl={(el) => {
            this.menu = el
          }}
        />
      ),
      menuWrapper,
    )
  }

  // ── Public state setters (App pushes the active selection in) ──────────
  setTheme(index: number): void {
    this.setThemeIdx(index)
    const theme = this.themes[index]
    if (!theme) return
    // Tint the palette glyph with the active theme accent — keeps the live
    // "current theme" signal the old colour swatch carried.
    this.setAccent(accentCSS(theme))
    this.setLabel(theme.name)
  }

  setParticle(index: number): void {
    this.setParticleIdx(index)
  }

  setChord(on: boolean): void {
    this.setChordOn(on)
  }

  setNoteLabels(on: boolean): void {
    this.setNoteLabelsOn(on)
  }

  // ── Open / close ──────────────────────────────────────────────────────
  private toggle(): void {
    this.isOpen ? this.close() : this.open()
  }

  private open(): void {
    if (this.isOpen) return
    this.isOpen = true
    document.body.classList.add('appearance-open')
    this.setIsOpen(true)
    if (isNarrowViewport()) {
      this.setIsSheet(true)
      this.menu.style.top = ''
      this.menu.style.right = ''
      this.menu.style.left = ''
    } else {
      this.setIsSheet(false)
      this.positionUnder()
    }
    // The triggering pointerdown has already finished before this click. Add
    // listeners now, avoiding a deferred callback that could survive close/dispose.
    document.addEventListener('pointerdown', this.onDocPointer)
    document.addEventListener('keydown', this.onKey)
    window.addEventListener('resize', this.onResize)
    this.anchorFrame = requestAnimationFrame(this.followAnchor)
    this.menu.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
  }

  private close(returnFocus = false): void {
    if (!this.isOpen) return
    this.isOpen = false
    document.body.classList.remove('appearance-open')
    cancelAnimationFrame(this.anchorFrame)
    this.anchorFrame = 0
    this.setIsOpen(false)
    this.setIsSheet(false)
    document.removeEventListener('pointerdown', this.onDocPointer)
    document.removeEventListener('keydown', this.onKey)
    window.removeEventListener('resize', this.onResize)
    if (returnFocus) this.trigger.focus({ preventScroll: true })
  }

  private positionUnder(): void {
    const rect = this.trigger.getBoundingClientRect()
    const menuW = this.menu.offsetWidth || 340
    const right = Math.min(
      Math.max(12, window.innerWidth - rect.right),
      Math.max(12, window.innerWidth - menuW - 12),
    )
    const top = rect.bottom + 8
    const rightValue = `${Math.round(right)}px`
    const topValue = `${Math.ceil(top)}px`
    if (this.menu.style.right !== rightValue) this.menu.style.right = rightValue
    if (this.menu.style.top !== topValue) this.menu.style.top = topValue
    const availableHeight = `${Math.max(0, Math.floor(window.innerHeight - top - 12))}px`
    if (this.menu.style.getPropertyValue('--customize-available-height') !== availableHeight) {
      this.menu.style.setProperty('--customize-available-height', availableHeight)
    }
  }

  getCurrentTheme(): number {
    return this.themeIdxFn()
  }
  getCurrentParticle(): number {
    return this.particleIdxFn()
  }
  isChordOn(): boolean {
    return this.chordOnFn()
  }

  dispose(): void {
    this.close()
    this.disposeTrigger?.()
    this.disposeMenu?.()
    this.disposeTrigger = null
    this.disposeMenu = null
    this.triggerWrapper?.remove()
    this.triggerWrapper = null
    this.menuWrapper?.remove()
    this.menuWrapper = null
  }
}

// Kept for call sites that still import the ParticleStyle type by name.
export type { ParticleStyle }

// Lightweight inline SVGs that hint at each particle style's behaviour.
// All use currentColor so they pick up theme accent on hover / when active.
const PARTICLE_GLYPHS: Record<string, string> = {
  mist: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M3 8c5-5 9 3 14-1s6-2 4 0M2 13c6-5 10 4 17-1M5 18c5-3 8 2 13-1"/><path d="m4 4 .1 0m17 15 .1 0" opacity=".5"/></svg>`,
  silk: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"><path d="m4 17 2-5m5 7 2-6m4-2 2-5"/><path d="m8 8 1-3m9 15 1-3m-6-7 1-3" opacity=".45"/></svg>`,
  gold: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2"><path d="m5 4 10 3 4 10-12 3-4-9zM5 4l7 9 7 4M12 13 7 20"/><path d="m19 2 1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="currentColor"/></svg>`,
  pearl: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1"><path d="m9 9 4 2-1 5-5-2zm9-5 3 2-2 3-2-2z"/><path d="m4 5 1 1m0 12 1 1m11-3 1 1m-7-14 1 1" stroke-linecap="round" opacity=".55"/></svg>`,
  liquid: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"><path d="m5 8 1 1m4-5 1 1m6 3 1 1m-6 4 1 1m-9 5 1 1m5 2 1-1m7-4 2-2"/><path d="m6 14 1-1m9 7 1 1m5-11 1 1" opacity=".4"/></svg>`,
  glass: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="m12 2 2 8 7 2-7 2-2 8-2-8-7-2 7-2z"/><path d="m19 3 .7 2.3L22 6l-2.3.7L19 9l-.7-2.3L16 6l2.3-.7z" opacity=".5"/></svg>`,
  sparks: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
    <path d="M12 3v4"/><path d="M12 17v4"/><path d="M3 12h4"/><path d="M17 12h4"/>
    <path d="M5.6 5.6l2.8 2.8"/><path d="M15.6 15.6l2.8 2.8"/>
    <path d="M5.6 18.4l2.8-2.8"/><path d="M15.6 8.4l2.8-2.8"/>
  </svg>`,
  embers: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="8" cy="17" r="1.6"/>
    <circle cx="13" cy="13" r="2" opacity="0.85"/>
    <circle cx="17" cy="8" r="1.3" opacity="0.7"/>
    <circle cx="10" cy="9" r="1" opacity="0.55"/>
    <circle cx="6" cy="11" r="0.8" opacity="0.45"/>
  </svg>`,
  bloom: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
    <circle cx="12" cy="12" r="3" fill="currentColor"/>
    <circle cx="12" cy="12" r="6" opacity="0.6"/>
    <circle cx="12" cy="12" r="9.5" opacity="0.3"/>
  </svg>`,
  sparkle: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 4l1 4 4 1-4 1-1 4-1-4-4-1 4-1 1-4z"/>
    <path d="M19 14l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" opacity="0.7"/>
  </svg>`,
  none: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="8" opacity="0.5"/>
    <line x1="6" y1="18" x2="18" y2="6" opacity="0.7"/>
  </svg>`,
}
