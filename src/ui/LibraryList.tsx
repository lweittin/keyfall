import { createMemo, createSignal, For, onMount, Show } from 'solid-js'
import { forgetRecent, listRecents, type RecentMidi, renameRecent } from '../core/recentMidi'
import { t } from '../i18n'
import { icons } from './icons'

// The song library: every MIDI the player has opened, newest (or most recently
// played) first. Tap a row to open it; the pencil renames, the × deletes. The
// list is the default place to pick a song — the phone's file picker is only
// for adding new ones.

function formatDuration(s: number): string {
  const m = Math.floor(s / 60)
  const sec = Math.round(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

// Case-insensitive match on the shown name or the original file name.
export function filterLibrary(list: readonly RecentMidi[], query: string): RecentMidi[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...list]
  return list.filter(
    (e) => e.displayName.toLowerCase().includes(q) || e.fileName.toLowerCase().includes(q),
  )
}

// Search only earns its space once the list scrolls.
const SEARCH_FROM = 6

interface Props {
  onSelect: (id: string) => void
  registerRefresh: (fn: () => void) => void
  // Dialogs are injectable for tests; the WebView provides the real ones.
  confirm?: (message: string) => boolean
  prompt?: (message: string, value: string) => string | null
}

export function LibraryList(props: Props) {
  const [entries, setEntries] = createSignal<RecentMidi[]>([])
  const [query, setQuery] = createSignal('')
  const shown = createMemo(() => filterLibrary(entries(), query()))

  const refresh = (): void => {
    void listRecents().then(setEntries)
  }
  onMount(() => {
    props.registerRefresh(refresh)
    refresh()
  })

  const ask = props.confirm ?? ((m: string) => window.confirm(m))
  const askName = props.prompt ?? ((m: string, v: string) => window.prompt(m, v))

  const remove = (e: RecentMidi): void => {
    if (!ask(t('library.deleteConfirm', { name: e.displayName }))) return
    void forgetRecent(e.id).then(refresh)
  }
  const rename = (e: RecentMidi): void => {
    const next = askName(t('library.renamePrompt'), e.displayName)
    if (next === null || !next.trim() || next.trim() === e.displayName) return
    void renameRecent(e.id, next).then(refresh)
  }

  return (
    <Show when={entries().length > 0}>
      <section class="library">
        <div class="midi-picker-section-label">
          {t('library.label')} · {entries().length}
        </div>
        <Show when={entries().length >= SEARCH_FROM}>
          <input
            type="search"
            class="library-search"
            placeholder={t('library.search')}
            aria-label={t('library.search')}
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />
        </Show>
        <ul class="library-list">
          <For each={shown()} fallback={<li class="library-empty">{t('library.noMatch')}</li>}>
            {(e) => (
              <li class="library-row">
                <button type="button" class="library-open" onClick={() => props.onSelect(e.id)}>
                  <span class="library-name">{e.displayName}</span>
                  <span class="library-meta">
                    {formatDuration(e.durationS)} · {t('library.notes', { count: e.noteCount })}
                  </span>
                </button>
                <button
                  type="button"
                  class="library-action"
                  aria-label={t('library.rename', { name: e.displayName })}
                  onClick={() => rename(e)}
                  innerHTML={icons.pencil(14)}
                />
                <button
                  type="button"
                  class="library-action library-action--delete"
                  aria-label={t('library.delete', { name: e.displayName })}
                  onClick={() => remove(e)}
                  innerHTML={icons.close(12)}
                />
              </li>
            )}
          </For>
        </ul>
      </section>
    </Show>
  )
}
