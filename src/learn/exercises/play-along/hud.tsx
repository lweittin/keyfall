import { createEffect, createMemo, createSignal, onCleanup, onMount, Show } from 'solid-js'
import { t } from '../../../i18n'
import { watch } from '../../../store/watch'
import { formatSpeed } from '../../../ui/ControlsView'
import { FloatingHud } from '../../../ui/FloatingHud'
import { createMountHandle } from '../../ui/mountComponent'
import { cycleSpeedPreset, type PlayAlongEngine } from './engine'

function fmtTime(t: number): string {
  const s = Math.max(0, Math.floor(t))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r < 10 ? '0' : ''}${r}`
}

const PLAY_GLYPH =
  '<svg class="pa-hud__play-icon pa-hud__play-icon--play" viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M4 3 L13 8 L4 13 Z"/></svg>'
const PAUSE_GLYPH =
  '<svg class="pa-hud__play-icon pa-hud__play-icon--pause" viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="4" y="3" width="3" height="10" rx="0.5"/><rect x="9" y="3" width="3" height="10" rx="0.5"/></svg>'
const LOOP_GLYPH =
  '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a5 5 0 0 1 8-4M13 8a5 5 0 0 1-8 4"/><path d="M11 2v3h-3M5 14v-3h3"/></svg>'
const CLOSE_X_GLYPH =
  '<svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6"/></svg>'
const RESTART_GLYPH =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.6-3.7"/><path d="M13 2v3h-3"/></svg>'
const WAIT_GLYPH =
  '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 3h8M4 13h8M6 3c0 2 4 3 4 5s-4 3-4 5"/></svg>'

export interface PlayAlongHudOptions {
  engine: PlayAlongEngine
  onToggleLoop: () => void
  onSkipNote?: () => void
  onPrevNote?: () => void
}

function PlayAlongHudView(props: PlayAlongHudOptions) {
  const engine = props.engine

  let scrubberEl!: HTMLInputElement
  let wrapEl!: HTMLDivElement
  let timeEl!: HTMLSpanElement

  let scrubbing = false

  // Wake the HUD out of idle whenever transport state changes.
  let hudWake: (() => void) | null = null

  // Session-only collapse to a small draggable icon (same as the main HUD).
  const [collapsed, setCollapsed] = createSignal(false)

  onMount(() => {
    const stop = watch(
      () => engine.state.userWantsToPlay,
      () => hudWake?.(),
    )
    onCleanup(stop)
  })

  // Scrubber max reacts to duration change only (rare event).
  createEffect(() => {
    const d = engine.state.duration
    if (scrubberEl) scrubberEl.max = String(d || 1)
  })

  // Scrubber value + time label driven by 60 Hz MasterClock directly.
  // @reactive-scrubber-forbidden — see docs/done/SOLID_MIGRATION_PLAN.md §2 rule 4
  const tickUnsub = engine.services.clock.subscribe((t) => {
    if (!scrubbing && scrubberEl) {
      scrubberEl.value = String(t)
      const pct = (t / (Number(scrubberEl.max) || 1)) * 100
      // Set --pct on the WRAP, not the input: custom properties inherit
      // downward, so the input's track gradient still resolves it, and the loop
      // overlay (a sibling of the input) can read it too. That is what lets the
      // pending B edge track the playhead live while you hunt for the end.
      wrapEl?.style.setProperty('--pct', `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`)
    }
    if (timeEl) timeEl.textContent = fmtTime(t)
  })
  onCleanup(tickUnsub)

  // Read the reactive status signal, not the plain `isEnabled` getter: the
  // getter isn't tracked, so the button's on/off look never updated.
  const isWaitOn = () => engine.practice.status.value.enabled

  const loopLabel = (): string =>
    engine.state.loopRegion
      ? t('learn.pa.loopActiveLabel')
      : engine.state.loopPendingStart !== null
        ? t('learn.pa.loopMarkBLabel')
        : t('learn.pa.loopLabel')
  const loopTip = (): string =>
    engine.state.loopRegion
      ? t('learn.pa.loopOffTip')
      : engine.state.loopPendingStart !== null
        ? t('learn.pa.loopMarkBTip')
        : t('learn.pa.loopMarkATip')

  const loopBandStyle = createMemo<Record<string, string>>(() => {
    const dur = engine.state.duration
    const region = engine.state.loopRegion
    const pendingA = engine.state.loopPendingStart
    if (dur <= 0) return {}
    const pct = (t: number): string => `${((t / dur) * 100).toFixed(2)}%`
    if (region) return { '--loop-a-pct': pct(region.start), '--loop-b-pct': pct(region.end) }
    if (pendingA !== null) return { '--loop-a-pct': pct(pendingA) }
    return {}
  })

  return (
    <FloatingHud
      class="pa-hud"
      // Notes fall toward the now-line just above the keyboard, so the bottom
      // is where the reading happens; the top shows notes seconds away, which
      // is the cheapest place to cover.
      anchor="top"
      // Key deliberately NOT bumped with the anchor change. Saved offsets are
      // deltas from the old bottom anchor, but clampOffset() runs on mount and
      // pulls any stale value into view, rewriting the delta — so nobody is
      // stranded, and someone who deliberately positioned the HUD keeps a
      // position rather than having it wiped.
      storageKey="midee.learn.pa"
      idleEnabled={() => engine.state.userWantsToPlay}
      collapsed={collapsed}
      onClose={() => setCollapsed(true)}
      onReopen={() => setCollapsed(false)}
      collapsedContent={
        <span class="pa-hud__mini">
          {/* The pill is a drag handle whose tap reopens the HUD, so this
              button has to claim its own pointerdown or dragging the HUD by it
              would either fail to drag or fire a restart on release. */}
          <button
            class="pa-hud__mini-restart"
            type="button"
            data-tip={t('learn.pa.restartTip')}
            aria-label={t('learn.pa.restartAria')}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              engine.restart()
            }}
            innerHTML={RESTART_GLYPH}
          />
        </span>
      }
      wakeRef={(fn) => {
        hudWake = fn
      }}
    >
      <div class="pa-hud__body">
        <div class="pa-hud__transport">
          <button
            class="pa-hud__restart"
            type="button"
            data-tip={t('learn.pa.restartTip')}
            aria-label={t('learn.pa.restartAria')}
            onClick={() => engine.restart()}
            innerHTML={RESTART_GLYPH}
          />
          <button
            class="pa-hud__play"
            classList={{ 'is-playing': engine.state.userWantsToPlay }}
            type="button"
            aria-label={
              engine.state.userWantsToPlay ? t('learn.pa.pauseAria') : t('learn.pa.playAria')
            }
            data-tip={t('learn.pa.playTip')}
            onClick={() => engine.togglePlay()}
            innerHTML={engine.state.userWantsToPlay ? PAUSE_GLYPH : PLAY_GLYPH}
          />
          <div class="pa-hud__scrub">
            <span class="pa-hud__time" ref={timeEl}>
              0:00
            </span>
            <div
              class="pa-hud__scrubber-wrap"
              ref={wrapEl}
              classList={{
                'pa-hud__scrubber-wrap--loop': engine.state.loopRegion !== null,
                'pa-hud__scrubber-wrap--marking':
                  engine.state.loopRegion === null && engine.state.loopPendingStart !== null,
              }}
              style={loopBandStyle()}
            >
              {/* Loop markers, display only (set with the Loop button): a green A
                  at the start and a red B at the end, on a rail under the bar.
                  Outside the loop the bar is shaded down. */}
              <Show
                when={engine.state.loopRegion !== null || engine.state.loopPendingStart !== null}
              >
                <span class="pa-hud__loop-mark pa-hud__loop-mark--a" aria-hidden="true">
                  A
                </span>
              </Show>
              <Show when={engine.state.loopRegion !== null}>
                <span class="pa-hud__loop-mark pa-hud__loop-mark--b" aria-hidden="true">
                  B
                </span>
              </Show>
              <input
                class="pa-hud__scrubber"
                id="pa-scrubber"
                ref={scrubberEl}
                type="range"
                min="0"
                max="1"
                step="0.01"
                value="0"
                aria-label={t('learn.pa.scrubAria')}
                data-tip={t('learn.pa.scrubTip')}
                onPointerDown={() => {
                  scrubbing = true
                }}
                onInput={(e) => {
                  const el = e.currentTarget
                  const pct = (Number(el.value) / (Number(el.max) || 1)) * 100
                  wrapEl?.style.setProperty('--pct', `${pct.toFixed(1)}%`)
                  engine.seek(Number(el.value))
                }}
                onPointerUp={() => {
                  scrubbing = false
                }}
                onPointerCancel={() => {
                  scrubbing = false
                }}
                onChange={() => {
                  scrubbing = false
                }}
              />
            </div>
            <span class="pa-hud__time pa-hud__time--muted">{fmtTime(engine.state.duration)}</span>
          </div>
        </div>

        <div class="pa-hud__options">
          {/* Far left, where a thumb rests when holding the phone sideways. */}
          <fieldset class="pa-hud__step" aria-label={t('learn.pa.stepAria')}>
            <button
              class="pa-hud__speed-chip"
              type="button"
              data-tip={t('learn.pa.prevNoteTip')}
              aria-label={t('learn.pa.prevNoteAria')}
              onClick={() => props.onPrevNote?.()}
            >
              {t('learn.pa.prevNoteLabel')}
            </button>
            <button
              class="pa-hud__speed-chip"
              type="button"
              data-tip={t('learn.pa.nextNoteTip')}
              aria-label={t('learn.pa.nextNoteAria')}
              onClick={() => props.onSkipNote?.()}
            >
              {t('learn.pa.nextNoteLabel')}
            </button>
          </fieldset>
          {/* Same idea as the play-mode HUD chip: one control that cycles the
              presets, instead of three buttons of which two are always dead
              weight. Shift reverses, which also covers the keyboard since Enter
              on a focused button carries the modifier. */}
          <span class="pa-hud__seg-label">{t('learn.pa.speedLabel')}</span>
          <button
            class="pa-hud__speed-chip"
            type="button"
            classList={{ 'is-off': engine.state.speedPct !== 100 }}
            data-tip={t('learn.pa.speedCycleTip')}
            aria-label={t('learn.pa.speedCycleAria', {
              speed: formatSpeed(engine.state.speedPct / 100),
            })}
            onClick={(e) =>
              engine.setSpeedPreset(cycleSpeedPreset(engine.state.speedPct, e.shiftKey ? -1 : 1))
            }
          >
            {formatSpeed(engine.state.speedPct / 100)}
          </button>

          <fieldset class="pa-hud__segmented" aria-label={t('learn.pa.handsAria')}>
            <span class="pa-hud__seg-label">{t('learn.pa.handsLabel')}</span>
            <div class="pa-hud__seg-track">
              {(['left', 'right', 'both'] as const).map((h) => (
                <button
                  class="pa-hud__seg"
                  classList={{ 'is-active': engine.state.hand === h }}
                  type="button"
                  data-tip={
                    h === 'left'
                      ? t('learn.pa.handLeftTip')
                      : h === 'right'
                        ? t('learn.pa.handRightTip')
                        : t('learn.pa.handBothTip')
                  }
                  aria-label={
                    h === 'both'
                      ? t('learn.pa.handBothAria')
                      : h === 'left'
                        ? t('learn.pa.handLeftAria')
                        : t('learn.pa.handRightAria')
                  }
                  onClick={() => engine.setHand(h)}
                >
                  {h === 'left'
                    ? t('learn.pa.handLeftLabel')
                    : h === 'right'
                      ? t('learn.pa.handRightLabel')
                      : t('learn.pa.handBothLabel')}
                </button>
              ))}
            </div>
          </fieldset>

          <div
            class="pa-hud__loop"
            classList={{
              'pa-hud__loop--on': engine.state.loopRegion !== null,
              'pa-hud__loop--marking': engine.state.loopPendingStart !== null,
            }}
          >
            {/* Three taps: mark A, mark B (loop starts), turn the loop off.
                The x cancels a half-set loop or clears a running one. `L` too. */}
            <button
              class="pa-hud__pill pa-hud__pill--loop"
              id="pa-loop"
              type="button"
              data-tip={loopTip()}
              aria-label={loopTip()}
              onClick={() => props.onToggleLoop()}
            >
              <span innerHTML={LOOP_GLYPH} />
              <span>{loopLabel()}</span>
              <Show when={engine.state.loopRegion}>
                {(region) => (
                  <span class="pa-hud__pill-sub">
                    {(region().end - region().start).toFixed(1)}s
                  </span>
                )}
              </Show>
            </button>
            <Show when={engine.state.loopRegion !== null || engine.state.loopPendingStart !== null}>
              <button
                class="pa-hud__loop-clear"
                type="button"
                data-tip={t('learn.pa.loopClearTip')}
                aria-label={t('learn.pa.loopClearAria')}
                onClick={() => engine.clearLoop()}
                innerHTML={CLOSE_X_GLYPH}
              />
            </Show>
          </div>

          <button
            class="pa-hud__pill"
            type="button"
            aria-pressed={isWaitOn()}
            data-tip={t('learn.pa.waitTip')}
            aria-label={t('learn.pa.waitAria')}
            onClick={() => engine.setWaitEnabled(!isWaitOn())}
          >
            <span innerHTML={WAIT_GLYPH} />
            <span>{t('learn.pa.waitLabel')}</span>
          </button>
        </div>
      </div>
    </FloatingHud>
  )
}

export function createPlayAlongHud() {
  return createMountHandle(PlayAlongHudView)
}
