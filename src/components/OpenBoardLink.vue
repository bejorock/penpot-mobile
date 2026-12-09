<script setup>
import { onScopeDispose, ref, useId, watch } from 'vue'
import { ArrowRight, Link } from '@lucide/vue'
import { useRouter } from 'vue-router'
import { api } from '../api.js'
import { boardRoute } from '../navigation.js'

const router = useRouter()
const inputId = useId()
const value = ref('')
const error = ref(null)
const opening = ref(false)
let request

watch(value, () => { error.value = null })
onScopeDispose(() => request?.abort())

async function openBoard() {
  if (opening.value) return
  const url = value.value.trim()
  if (!url) {
    error.value = 'Paste a Penpot board link first.'
    return
  }
  const controller = new AbortController()
  request = controller
  opening.value = true
  error.value = null
  try {
    const target = await api.resolveBoardLink(url, controller.signal)
    if (!controller.signal.aborted) await router.push(boardRoute(target, target.boardId))
  } catch (cause) {
    if (!controller.signal.aborted) error.value = cause.message
  } finally {
    opening.value = false
    request = null
  }
}
</script>

<template>
  <form class="board-link-form form-field" novalidate @submit.prevent="openBoard">
    <label :for="inputId"><Link :size="17" aria-hidden="true" /> Open Penpot link</label>
    <div class="board-link-controls">
      <input :id="inputId" v-model="value" type="url" inputmode="url" enterkeyhint="go" spellcheck="false"
        autocomplete="off" autocapitalize="off" maxlength="2048" placeholder="Paste a Penpot board URL"
        :readonly="opening" :aria-invalid="error ? 'true' : undefined" :aria-describedby="error ? inputId + '-error' : undefined" />
      <button class="button button-primary" type="submit" :disabled="opening">
        {{ opening ? 'Opening…' : 'Go' }} <ArrowRight v-if="!opening" :size="17" aria-hidden="true" />
      </button>
    </div>
    <p v-if="error" :id="inputId + '-error'" class="notice form-error" role="alert">{{ error }}</p>
    <p v-else class="board-link-hint">Use the link from Penpot’s <strong>Copy link</strong> option to open a board directly.</p>
  </form>
</template>
