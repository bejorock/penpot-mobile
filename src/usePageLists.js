import { onScopeDispose, shallowReactive, watch } from 'vue'
import { api } from './api.js'

const CONCURRENCY = 2

export function usePageLists(source) {
  const states = shallowReactive(new Map())
  const queued = new Set()
  const active = new Map()

  function loadNext() {
    for (const id of queued) {
      if (active.size >= CONCURRENCY) break
      queued.delete(id)
      const controller = new AbortController()
      const { signal } = controller
      active.set(id, controller)
      void api.filePages(id, signal).then(
        (pages) => { if (!signal.aborted) states.set(id, { pages }) },
        (error) => { if (!signal.aborted) states.set(id, { error: error.message }) },
      ).finally(() => {
        if (active.get(id) !== controller) return
        active.delete(id)
        loadNext()
      })
    }
  }

  function reset(files = []) {
    for (const controller of active.values()) controller.abort()
    active.clear()
    queued.clear()
    states.clear()
    for (const { id } of files) {
      states.set(id, { pending: true })
      queued.add(id)
    }
    loadNext()
  }

  watch(source, (files) => reset(files), { immediate: true, flush: 'sync' })
  onScopeDispose(() => reset())

  function retry(id) {
    if (!states.get(id)?.error || active.has(id)) return
    states.set(id, { pending: true })
    queued.add(id)
    loadNext()
  }

  return { states, retry }
}
