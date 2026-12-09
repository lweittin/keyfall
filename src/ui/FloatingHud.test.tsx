import { render } from 'solid-js/web'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FloatingHud } from './FloatingHud'

describe('FloatingHud drag', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('measures once per drag and applies moves once per frame', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb)
      return frames.length
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const host = document.createElement('div')
    document.body.append(host)
    const dispose = render(
      () => (
        <FloatingHud id="t-hud" dragBtnId="t-drag" storageKey="midee.test-hud">
          <span>body</span>
        </FloatingHud>
      ),
      host,
    )
    const root = host.querySelector<HTMLElement>('#t-hud')!
    const rect = vi
      .spyOn(root, 'getBoundingClientRect')
      .mockReturnValue({ width: 300, height: 100 } as DOMRect)
    frames.length = 0
    rect.mockClear()

    const grip = host.querySelector<HTMLElement>('#t-drag')!
    grip.dispatchEvent(new MouseEvent('pointerdown', { clientX: 0, clientY: 0, bubbles: true }))
    for (let i = 1; i <= 5; i++) {
      document.dispatchEvent(new MouseEvent('pointermove', { clientX: -i * 10, clientY: 0 }))
    }
    // Five moves, one queued frame, one measurement (at drag start).
    expect(frames).toHaveLength(1)
    expect(rect).toHaveBeenCalledTimes(1)
    frames[0]!(0)
    expect(root.style.getPropertyValue('--hud-dx')).toBe('-50px')
    document.dispatchEvent(new MouseEvent('pointerup', {}))
    dispose()
  })
})
