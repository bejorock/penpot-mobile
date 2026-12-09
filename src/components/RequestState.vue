<script setup>
import { CircleAlert, RefreshCw } from '@lucide/vue'

defineProps({ pending: Boolean, error: String, loadingLabel: { type: String, default: 'Loading from Penpot…' } })
defineEmits(['retry'])
</script>

<template>
  <div v-if="pending" class="state-panel" role="status">
    <span class="spinner" aria-hidden="true" />
    <p>{{ loadingLabel }}</p>
  </div>
  <div v-else-if="error" class="state-panel state-error">
    <CircleAlert :size="28" aria-hidden="true" />
    <p role="alert">{{ error }}</p>
    <button type="button" class="button button-surface" @click="$emit('retry')"><RefreshCw :size="16" aria-hidden="true" /> Try again</button>
  </div>
  <slot v-else />
</template>
