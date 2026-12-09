import { Context, setContext } from 'tone'

// Tone's default context asks for latencyHint 'interactive' — the smallest
// buffer the device allows. On Android WebView that buffer underruns as soon
// as a few synth voices or a reverb are busy, which is heard as crackle.
// 'balanced' trades a few tens of ms of latency for a buffer the phone can
// keep filled. Live MIDI is cut from this build, so latency matters little.
//
// Must run before any Tone node is created: nodes belong to the context that
// was current when they were built.
export function configureAudioContext(): void {
  try {
    setContext(new Context({ latencyHint: 'balanced' }))
  } catch (err) {
    console.warn('[audio] could not configure AudioContext, using default', err)
  }
}
