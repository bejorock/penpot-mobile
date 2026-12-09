import { onScopeDispose, ref, shallowRef, watch } from 'vue'

export function useRequest(source, load) {
  const data = shallowRef(null)
  const pending = ref(true)
  const error = shallowRef(null)
  const revision = ref(0)
  let controller

  watch([source, revision], async ([key]) => {
    controller?.abort()
    const current = new AbortController()
    controller = current
    data.value = null
    error.value = null
    pending.value = true
    try {
      const result = await load(key, current.signal)
      if (!current.signal.aborted) data.value = result
    } catch (cause) {
      if (!current.signal.aborted) error.value = cause.message
    } finally {
      if (!current.signal.aborted) pending.value = false
    }
  }, { immediate: true })

  onScopeDispose(() => controller?.abort())
  return { data, pending, error, retry: () => revision.value++ }
}
