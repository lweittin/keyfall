# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

It's a Vite and TypeScript web app wrapped with Capacitor, and the APK is built by GitHub Actions on every push to your fork. You don't have Android Studio.
Your terminal is fish, so avoid bash-only syntax in commands it gives you.
Run npm run typecheck (or npm run check) before every commit. The Playwright e2e workflow fails upstream for unrelated reasons, so ignore it.
Strip the analytics (PostHog and Vercel) from the app build.
Features follow the pattern we used: Play mode gets a slider, Learn mode keeps toggles.
Builds are signed with a fixed release key (CI secrets; key backed up in ~/.config/midee-release), so a new APK installs over the old one. The fork is github.com/lweittin/keyfall; each push updates the release named after versionName in android/app/build.gradle (v1.0 now).

midee: a browser-native MIDI visualizer/studio (static Vite SPA, deployed to Vercel at midee.app). Plays `.mid` files on an 88-key PixiJS piano roll, takes live input (Web MIDI or QWERTY), loops/records, runs learning exercises, and exports MP4/MP3/WAV entirely client-side (WebCodecs + Mediabunny). Also wrapped as an Android app via Capacitor.

## Commands

```bash
npm run dev            # vite dev server, http://localhost:5173
npm run check          # typecheck + lint + unit tests (the local gate)
npm run typecheck      # tsc --noEmit
npm run lint           # biome check src   (lint:fix / format to write)
npm run test           # vitest run (jsdom)
npx vitest run src/core/midi/parser.test.ts   # single test file
npx vitest run -t "name of test"              # single test by name
npm run test:e2e       # Playwright, Chromium, codec-free subset
npm run test:e2e:heavy # adds MP4/AAC export specs (need H.264/AAC encoders: macOS Chromium, not Linux CI)
npx playwright test e2e/playback.spec.ts      # single e2e spec
npm run build          # tsc + vite build, then the postbuild chain
npm run bench          # export/encode benchmarks (builds to dist-bench/ with VITE_ENABLE_BENCH=1)
```

- `npm run build` triggers `postbuild`: renders `content/*.md` to static SEO pages (`scripts/build-content.mjs`, layout `content/_layout.html`), OG images, sitemap stamping, link checking, and PostHog sourcemap upload. Those steps do network I/O / need secrets; for a quick functional bundle use `npx vite build` (what Playwright's webServer uses).
- CI (`.github/workflows/ci.yml`, Node 20): typecheck, test and build are blocking; **lint is non-blocking** (warning only). The e2e job is blocking.
- Android: `npm run build && npx cap sync android && (cd android && ./gradlew assembleDebug)`. `android.yml` builds a debug APK on every push to master and publishes it to the `latest` GitHub release.

## Architecture

Entry: `src/main.tsx` → `initI18n()` → `createApp()` (`src/createApp.ts`) builds the Solid `AppStore` and the `App` class (`src/app.ts`, large) which orchestrates long-lived subsystems (renderer, synth, MIDI input, metronome, looper, export lifecycle). The returned `AppCtxValue` is provided via `<AppCtx.Provider>` to a Solid tree mounted at `#ui-overlay > #solid-root`.

**Hybrid UI (migration in progress).** Some UI is still imperative classes mounted directly into `#ui-overlay` by `App` (Controls, DropZone, TrackPanel, modals), while newer surfaces are Solid components (`.tsx`). Comments referencing tasks like "T2b", "T4+", "T17" refer to this port. Don't render Solid over `#ui-overlay` directly — it would wipe the legacy UI.

**State.** `src/store/state.ts` — single Solid store (`createAppStore`) holding `mode` (`home | play | live | learn`), playback `status`, `sourceMidi` (untransposed parse output) vs `loadedMidi` (what everything consumes, after `deriveMidi` transpose). Write via the store's intent methods for multi-field changes. Components read context with `useApp()` (`src/store/AppCtx.ts`).

**Modes.** `src/modes/` — `ModeSwitch` picks Home/Play/Live/Learn shells. `AppServices` (`src/core/services.ts`) is the cross-cutting bag (store, `MasterClock`, `SynthEngine`, `Metronome`, `PianoRollRenderer`, `InputBus`); mode-specific state must not go there. `MODE_CAPTURES_LIVE` in `ModeController.ts` gates live-input capture per mode. `LearnController` is lazy-loaded.

**Layering** (keep it):
- `core/` — pure logic, no DOM: MIDI types/parser (wraps `@tonejs/midi`; nothing downstream should import it directly), tempo map, sustain, `MasterClock`, `InputBus`, chord detection, persistence.
- `audio/` — Tone.js synth, sampled instruments (lazy), metronome, `OfflineAudioRenderer` for export.
- `renderer/` — PixiJS 8 scene; no audio knowledge. One `Graphics` per track for batching; glow applied only to active notes (baked glow by default). Note "materials" (`LiquidGlassNotes`, `LacquerNotes`, etc.) chosen via `createNoteMaterial`. `renderer/forLater/` is parked, unused work.
- `midi/` — Web MIDI input, QWERTY input, `LiveLooper`, session recorder, MIDI encoding.
- `export/` — `VideoExporter` (WebCodecs + Mediabunny, dynamically imported), AAC with WASM fallback, MP3 (lamejs), WAV, OPFS streaming sink. Export frames are driven by the render clock, not wall time, so output is deterministic.
- `learn/` — exercise framework: `Exercise`/`ExerciseDescriptor` contract (`learn/core/Exercise.ts`), `ExerciseRunner`, progress/scoring; exercises in `learn/exercises/<id>/` (play-along, sight-reading, intervals), registered in `learn/hub/catalog.ts`.
- `i18n/` — `locales/en.ts` is the source of truth and the only bundled locale. Every other locale is typed `Messages`, so **adding a key to `en.ts` requires adding it to all locale files** (fr, es, pt-BR, zh-CN, ja, pl) or typecheck fails. Use `t(key, vars)` / `tn(base, count)`.

**Build gotchas** (`vite.config.ts`): all of pixi.js is forced into one `pixi` chunk to avoid a circular-chunk TDZ crash; deps reached only via dynamic import from export paths are listed in `optimizeDeps.include`. Stale-chunk reloads after deploys are handled in `core/staleChunk.ts`. Env vars are validated in `src/env.ts` (`VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, `VITE_SHOW_FPS`, `VITE_ENABLE_BENCH`); the bench gate reads `import.meta.env` directly so it tree-shakes out of prod.

## Conventions & testing

- TypeScript strict with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Biome: 2-space, single quotes, no semicolons, trailing commas, 100 cols.
- Unit tests are colocated `*.test.ts(x)` under `src/`. Test helpers in `src/test/`: `renderWithApp` (Solid components with a real store and `vi.fn()` service stubs, no Pixi/WebGL/AudioContext), `fakeClock`, `fakeAudioContext`, `fakeOpfs`, `loadFixtureMidi` (reads the small deterministic `.mid` files in `fixtures/`, described in `fixtures/README.md`).
- Playwright runs with `workers: 1` on purpose (playback spec asserts real-time clock rate). Chromium launch flags in `playwright.config.ts` work around H.264 codec probing in headless mode.
- `CLAUDE.md`, `docs/`, `TODO.md`, and `*_RESEARCH.md` are gitignored.
