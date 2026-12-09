// Play-along exercise — Exercise integration class.
// Composes PracticeEngine (wait-mode), LoopRegion helpers (loop set/clear +
// wrap), and a shared LearnOverlay (target zone + loop band) against
// the Exercise interface consumed by the learn runner. Reads the MIDI from
// LearnState (loaded before launch); the hub gates the start-card when none
// is loaded.

import { getContext } from 'tone'
import type { BusNoteEvent } from '../../../core/input/InputBus'
import { t } from '../../../i18n'
import { watch } from '../../../store/watch'
import type { Exercise, ExerciseDescriptor } from '../../core/Exercise'
import type { ExerciseContext } from '../../core/ExerciseContext'
import { createExerciseHarness } from '../../core/exerciseHarness'
import { isKeyboardShortcutIgnored, isSpaceActivatedControl } from '../../core/keyboard'
import type { ExerciseResult } from '../../core/Result'
import { standardResult } from '../../core/resultHelpers'
import { cycleSpeedPreset, PlayAlongEngine } from './engine'
import { createPlayAlongHud, type PlayAlongHudOptions } from './hud'

// Aggressive Tone scheduler headroom while Play-Along is active — 5 ms,
// roughly an order of magnitude below Tone's 100 ms default. Pairs with
// `ENGAGE_LEAD_SEC = 0.01` in `PracticeEngine.ts` (5 ms of safety margin)
// to keep the visible "wait engaged" gap to ~one frame. Snapshot + restore
// around the session so Play / Live keep the default headroom — they don't
// need the tight pairing and the default is more forgiving on weaker
// machines under CPU pressure.
const PLAY_ALONG_LOOK_AHEAD_SEC = 0.005

export const playAlongDescriptor: ExerciseDescriptor = {
  id: 'play-along',
  // `title` / `blurb` are getters so the hub re-reads them after a locale
  // flip — the descriptor object itself is constructed once at module load.
  get title() {
    return t('learn.exercise.playAlong.title')
  },
  category: 'play-along',
  difficulty: 'beginner',
  get blurb() {
    return t('learn.exercise.playAlong.blurb')
  },
  factory: (ctx) => new PlayAlongExercise(ctx),
}

// Synthesia-class play-along. Composes PracticeEngine (wait mode), LoopRegion
// helpers (loop set/clear + wrap), and a shared LearnOverlay (target
// zone + loop band) behind a single Exercise surface. Reads the MIDI from
// the shared app store — it must be loaded before launch; the hub gates the
// card when it isn't.
// How far before a held note's onset A sits (and B before the next onset).
const LOOP_LEAD_IN_SEC = 0.05

class PlayAlongExercise implements Exercise {
  readonly descriptor = playAlongDescriptor
  private engine: PlayAlongEngine
  private hud: ReturnType<typeof createPlayAlongHud>
  private readonly hudOpts: PlayAlongHudOptions
  private harness: ReturnType<typeof createExerciseHarness>
  private prevLookAhead: number | null = null
  private unsubs: Array<() => void> = []

  constructor(private ctx: ExerciseContext) {
    this.engine = new PlayAlongEngine({
      services: ctx.services,
      learnState: ctx.learnState,
      onCleanPass: () => this.onCleanPass(),
    })
    this.hud = createPlayAlongHud()
    this.hudOpts = {
      engine: this.engine,
      onToggleLoop: () => this.toggleLoop(),
      onSkipNote: () => this.skipToNextNote(),
      onPrevNote: () => this.stepBackOneNote(),
    }
    this.harness = createExerciseHarness({
      hud: this.hud,
      hudOpts: this.hudOpts,
      onKeyDown: this.onKeyDown,
    })
  }

  mount(host: HTMLElement): void {
    this.harness.mountHud(host)
    const midi = this.ctx.learnState.state.loadedMidi
    if (midi) {
      this.ctx.services.renderer.loadMidi(midi)
    }
    this.ctx.overlay.pulseTargetZone(this.ctx.services.renderer.currentTheme.nowLine)
  }

  start(): void {
    try {
      const ctx = getContext()
      this.prevLookAhead = ctx.lookAhead
      ctx.lookAhead = PLAY_ALONG_LOOK_AHEAD_SEC
    } catch {
      this.prevLookAhead = null
    }
    const midi = this.ctx.learnState.state.loadedMidi
    this.engine.attach(midi)
    this.engine.setWaitEnabled(true)
    this.ctx.overlay.drawLoopBand(null)
    this.unsubs.push(
      watch(
        () => this.engine.state.loopRegion,
        (region) => {
          if (!region) {
            this.ctx.overlay.drawLoopBand(null)
          } else {
            this.ctx.overlay.drawLoopBand({
              startTime: region.start,
              endTime: region.end,
              color: this.ctx.services.renderer.currentTheme.accent,
            })
          }
        },
      ),
      this.engine.practice.status.subscribe((status) => {
        if (!status.waiting) {
          this.ctx.services.renderer.setPracticeHints(null, null)
          return
        }
        this.ctx.services.renderer.setPracticeHints(status.pending, status.accepted)
      }),
    )
    this.engine.play()
    this.harness.attachKeys()
  }

  stop(): void {
    this.harness.detachKeys()
    for (const off of this.unsubs) off()
    this.unsubs = []
    this.ctx.services.renderer.setPracticeHints(null, null)
    this.engine.detach()
    if (this.prevLookAhead !== null) {
      try {
        getContext().lookAhead = this.prevLookAhead
      } catch {
        // Best effort.
      }
      this.prevLookAhead = null
    }
  }

  unmount(): void {
    this.harness.unmountHud()
    this.ctx.overlay.drawLoopBand(null)
    this.ctx.services.renderer.setPracticeHints(null, null)
  }

  onNoteOn(evt: BusNoteEvent): void {
    const kind = this.engine.onNoteOn(evt)
    if (kind === 'advanced') {
      this.ctx.log.hit(evt.pitch)
    } else if (kind === 'rejected') {
      this.ctx.log.error()
    }
    if (this.engine.practice.isWaiting === false) {
      // A press that advanced past the wait or landed without one is "good":
      // pulse the target zone in the accent color.
      this.ctx.overlay.pulseTargetZone(0xfbd38d)
    }
  }

  onNoteOff(evt: BusNoteEvent): void {
    // Routed so the engine can maintain its `pressedPitches` set for the
    // legato held-tick bonus. No score side-effect on its own.
    this.engine.onNoteOff(evt)
  }

  result(): ExerciseResult | null {
    return standardResult({
      exerciseId: this.descriptor.id,
      hits: this.engine.state.perfect + this.engine.state.good,
      misses: this.engine.state.errors,
      difficultyWeight: 1,
      completed: true,
    })
  }

  // ── Local helpers ─────────────────────────────────────────────────────

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.shiftKey || isKeyboardShortcutIgnored(e)) return
    // Space is the transport key in every mode; the sustain pedal moved to
    // Shift so it no longer competes. A focused button/checkbox keeps its own
    // Space, otherwise Tab-ing to a HUD control would make it unusable.
    if (e.code === 'Space') {
      if (isSpaceActivatedControl(e.target)) return
      e.preventDefault()
      this.engine.togglePlay()
    } else if (e.code === 'KeyL') {
      e.preventDefault()
      this.toggleLoop()
    } else if (e.code === 'KeyR') {
      // The play → go back → repeat loop, without reaching for the scrubber
      // (which the collapsed HUD doesn't show at all).
      e.preventDefault()
      this.engine.restart()
    } else if (e.code === 'BracketLeft') {
      e.preventDefault()
      this.stepSpeed(-1)
    } else if (e.code === 'BracketRight') {
      e.preventDefault()
      this.stepSpeed(1)
    }
  }

  // Loop on/off. Switching it on seeds a region at the playhead which the
  // bracket handles then trim. The HUD button and the `L` shortcut both route
  // here so the two stay in sync.
  // Loop button / L: 1st tap marks A, 2nd marks B and starts looping, 3rd
  // turns the loop off. Holding at a note (Wait, or Prev/Next) places A just
  // before it and B just after it, so both marked notes are in the loop.
  private toggleLoop(): void {
    if (!this.ctx.learnState.state.loadedMidi) return
    const engine = this.engine
    const practice = engine.practice
    const now = this.ctx.services.clock.currentTime
    const held = practice.isWaiting ? practice.peekNextStep() : null

    if (engine.state.loopRegion) {
      engine.clearLoop()
      return
    }
    if (engine.state.loopPendingStart === null) {
      engine.markLoopStart(held ? held.time - LOOP_LEAD_IN_SEC : now)
      return
    }
    let end = now
    if (held) {
      // Through the held note's sound, but clear of the next note's onset so
      // Wait doesn't stop on a note outside the loop before it wraps.
      const following = practice.peekStepAfterNext()
      end = held.latestEnd
      if (following) end = Math.min(end, following.time - LOOP_LEAD_IN_SEC)
      end = Math.max(end, held.time + LOOP_LEAD_IN_SEC)
    }
    const region = engine.markLoopEnd(end)
    if (!region) return
    // Start the loop from A; with Wait on, hold at its first note.
    engine.seek(region.start)
    practice.holdAtNextStep()
  }

  private stepSpeed(delta: number): void {
    this.engine.setSpeedPreset(cycleSpeedPreset(this.engine.state.speedPct, delta))
  }

  // Practice without a MIDI keyboard. Plays the notes the roll is waiting on
  // through the same input bus a real key press uses, so sound, keyboard
  // highlight and scoring behave exactly as if you had pressed the keys.
  private skipToNextNote(): void {
    const practice = this.engine.practice
    // Stepping only makes sense with Wait on. While Wait is off the engine
    // doesn't track the next step (it could point back in time) and ignores
    // presses, so turn it on first; that re-finds the step from the playhead.
    if (!practice.isEnabled) this.engine.setWaitEnabled(true)
    const step = practice.peekNextStep()
    if (!step) return
    const { clock, input } = this.ctx.services
    if (!practice.isWaiting) {
      // Park the playhead just before the chord so the engine accepts it.
      this.engine.seek(Math.max(0, step.time - 0.02))
    }
    const pitches = [...step.pitches]
    const clockTime = clock.currentTime
    for (const pitch of pitches) {
      input.emitNoteOn({ pitch, velocity: 0.8, clockTime }, 'touch')
    }
    window.setTimeout(() => {
      for (const pitch of pitches) {
        input.emitNoteOff({ pitch, velocity: 0, clockTime: clock.currentTime }, 'touch')
      }
    }, 180)
  }

  // Back up one note and hold the roll there without playing it, so Next note
  // replays it. Turns Wait on: holding at a note is what Wait does.
  private stepBackOneNote(): void {
    const practice = this.engine.practice
    if (!practice.isEnabled) this.engine.setWaitEnabled(true)
    const step = practice.peekPreviousStep()
    if (!step) return
    // Just before the onset: the seek re-points the cursor at this step and
    // the hold stops the roll on it.
    this.engine.seek(Math.max(0, step.time - 0.02))
    practice.holdAtNextStep()
  }

  private onCleanPass(): void {
    // Subtle swell at the now-line — no sound, just a breath.
    const viewport = this.ctx.services.renderer.currentViewport
    this.ctx.overlay.celebrationSwell(viewport.config.canvasWidth / 2, viewport.nowLineY, 0xfbd38d)
  }
}
