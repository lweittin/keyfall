import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../core/recentMidi', () => ({
  listRecents: async () => [
    {
      id: 'r1',
      fileName: 'moon.mid',
      displayName: 'Moonlight',
      sizeBytes: 1,
      durationS: 60,
      trackCount: 1,
      noteCount: 10,
      sparkline: [],
      addedAt: 0,
    },
  ],
  forgetRecent: vi.fn(),
  renameRecent: vi.fn(),
}))

const { DropZone } = await import('./DropZone')
const flush = () => new Promise((r) => setTimeout(r, 0))

describe('start menu', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('has an X that closes it, and lists the library', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const onRecent = vi.fn()
    let dz: InstanceType<typeof DropZone>
    const onClose = vi.fn(() => dz.hide())
    dz = new DropZone(host, vi.fn(), undefined, vi.fn(), vi.fn(), onRecent, onClose)
    await flush()

    host.querySelector<HTMLButtonElement>('.library-open')!.click()
    expect(onRecent).toHaveBeenCalledWith('r1')

    expect(dz.isHidden).toBe(false)
    host.querySelector<HTMLButtonElement>('.home-close')!.click()
    expect(onClose).toHaveBeenCalled()
    expect(dz.isHidden).toBe(true)
    expect(host.querySelector('#dropzone')!.classList.contains('dz--hidden')).toBe(true)
    dz.show()
    expect(dz.isHidden).toBe(false)
    dz.dispose()
  })
})
