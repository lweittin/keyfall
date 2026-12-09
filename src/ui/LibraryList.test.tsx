import { render } from 'solid-js/web'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecentMidi } from '../core/recentMidi'

const entry = (id: string, displayName: string): RecentMidi => ({
  id,
  fileName: `${id}.mid`,
  displayName,
  sizeBytes: 100,
  durationS: 75,
  trackCount: 1,
  noteCount: 120,
  sparkline: [],
  addedAt: 0,
})

const store = vi.hoisted(() => ({ list: [] as RecentMidi[] }))
const forgetRecent = vi.fn(async (id: string) => {
  store.list = store.list.filter((e) => e.id !== id)
})
const renameRecent = vi.fn(async (id: string, name: string) => {
  store.list = store.list.map((e) => (e.id === id ? { ...e, displayName: name } : e))
})
vi.mock('../core/recentMidi', () => ({
  listRecents: async () => store.list,
  forgetRecent: (id: string) => forgetRecent(id),
  renameRecent: (id: string, name: string) => renameRecent(id, name),
}))

const { filterLibrary, LibraryList } = await import('./LibraryList')

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('filterLibrary', () => {
  it('matches the shown name or the file name, ignoring case', () => {
    const list = [entry('moon', 'Moonlight'), entry('fur-elise', 'Für Elise')]
    expect(filterLibrary(list, 'MOON').map((e) => e.id)).toEqual(['moon'])
    expect(filterLibrary(list, 'fur-').map((e) => e.id)).toEqual(['fur-elise'])
    expect(filterLibrary(list, '  ')).toHaveLength(2)
  })
})

describe('LibraryList', () => {
  let host: HTMLDivElement
  let dispose: () => void
  beforeEach(() => {
    store.list = [entry('a', 'Alpha'), entry('b', 'Beta')]
    forgetRecent.mockClear()
    renameRecent.mockClear()
    host = document.createElement('div')
    document.body.append(host)
  })
  afterEach(() => {
    dispose()
    host.remove()
  })

  it('lists songs, opens, renames and deletes them', async () => {
    const onSelect = vi.fn()
    const confirm = vi.fn(() => true)
    const prompt = vi.fn(() => 'Gamma')
    dispose = render(
      () => (
        <LibraryList
          onSelect={onSelect}
          registerRefresh={() => {}}
          confirm={confirm}
          prompt={prompt}
        />
      ),
      host,
    )
    await flush()
    const names = () => [...host.querySelectorAll('.library-name')].map((n) => n.textContent)
    expect(names()).toEqual(['Alpha', 'Beta'])
    expect(host.querySelector('.library-meta')!.textContent).toContain('1:15')

    host.querySelector<HTMLButtonElement>('.library-open')!.click()
    expect(onSelect).toHaveBeenCalledWith('a')

    host.querySelector<HTMLButtonElement>('.library-action')!.click()
    await flush()
    expect(renameRecent).toHaveBeenCalledWith('a', 'Gamma')
    expect(names()).toEqual(['Gamma', 'Beta'])

    host.querySelectorAll<HTMLButtonElement>('.library-action--delete')[1]!.click()
    await flush()
    expect(forgetRecent).toHaveBeenCalledWith('b')
    expect(names()).toEqual(['Gamma'])
  })

  it('keeps the song when delete is not confirmed, and hides when empty', async () => {
    dispose = render(
      () => <LibraryList onSelect={vi.fn()} registerRefresh={() => {}} confirm={() => false} />,
      host,
    )
    await flush()
    host.querySelector<HTMLButtonElement>('.library-action--delete')!.click()
    expect(forgetRecent).not.toHaveBeenCalled()
    dispose()
    store.list = []
    dispose = render(() => <LibraryList onSelect={vi.fn()} registerRefresh={() => {}} />, host)
    await flush()
    expect(host.querySelector('.library')).toBeNull()
  })
})
