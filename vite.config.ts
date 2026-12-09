/// <reference types="vitest" />
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import solid from 'vite-plugin-solid'

// Preload the body font (Inter 400) so the woff2 fetch starts in parallel
// with HTML parse, not after CSS is parsed. Saves ~100-200 ms on LCP for
// first-time visitors. Other weights / Instrument Serif / JetBrains Mono
// load lazily via @font-face when the CSS resolves — fine, they're not
// above-the-fold.
const preloadBodyFont = (): Plugin => ({
  name: 'preload-body-font',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      const bundle = ctx.bundle
      if (!bundle) return html
      const inter400 = Object.values(bundle).find(
        (c) => c.type === 'asset' && /(^|\/)inter-latin-400-normal-[^/]+\.woff2$/.test(c.fileName),
      )
      if (!inter400) return html
      const tag = `    <link rel="preload" as="font" type="font/woff2" crossorigin href="/${inter400.fileName}">\n`
      return html.replace('</head>', `${tag}</head>`)
    },
  },
})

// App version, single source of truth: versionName in the Android build file
// (it also names the GitHub release). Shown on the startup splash.
const APP_VERSION = (() => {
  try {
    const gradle = readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8')
    return gradle.match(/versionName\s+"([^"]+)"/)?.[1] ?? 'dev'
  } catch {
    return 'dev'
  }
})()

const injectVersion = (): Plugin => ({
  name: 'inject-app-version',
  transformIndexHtml: (html) => html.replaceAll('%APP_VERSION%', APP_VERSION),
})

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  plugins: [solid(), preloadBodyFont(), injectVersion()],
  // Pre-bundle deps reached only via dynamic `import()` from the export path. Lazy
  // discovery can re-run the dep optimizer while the tab still references old
  // `node_modules/.vite/deps/*` URLs → 504 (Outdated Optimize Dep) + failed dynamic
  // import. Mediabunny → `import('./export/VideoExporter')`; its AAC extension → WASM
  // fallback in `export/aacEncoder.ts`; lamejs → MP3 audio export.
  optimizeDeps: {
    include: ['mediabunny', '@mediabunny/aac-encoder', '@breezystack/lamejs'],
  },
  resolve: {
    alias: {
      // @tonejs/piano's MidiInput module imports Node's 'events' — polyfill for browser
      events: 'events',
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Force every pixi.js module into a single `pixi` chunk.
        //
        // Why: pixi's `Application.init()` dynamic-imports its renderer
        // (`./gl/WebGLRenderer.mjs` etc. — see autoDetectRenderer.mjs).
        // When rolldown's chunk-graph optimizer kicks in (any time pixi
        // is shared between two dynamic boundaries — e.g. the main entry
        // and a lazy LearnController), it splits the renderer into a
        // separate chunk AND emits a top-level `new BaseClass()` in
        // CanvasRenderer that depends on a class living in a sibling
        // chunk. The two chunks form a circular dep at module-eval time
        // → TDZ crash: `Uncaught TypeError: _ is not a constructor`.
        //
        // Bundling all of pixi into one chunk makes those dynamic
        // imports same-chunk (transparent) and removes the cycle.
        // Single 'pixi' chunk is fetched in parallel with the entry
        // (Vite auto-preloads it as a static dep of index), so
        // first-paint latency is effectively the same as inlining,
        // with the bonus that the chunk stays cached across reloads
        // even when the app shell changes.
        manualChunks(id) {
          if (id.includes('node_modules/pixi.js')) return 'pixi'
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      // Advisory only — no thresholds yet. `npm run test:coverage` prints a
      // text summary and writes an HTML report to coverage/. Provider is v8
      // (@vitest/coverage-v8) to match the installed vitest major.
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/test/**',
        'src/**/*.d.ts',
      ],
    },
  },
})
