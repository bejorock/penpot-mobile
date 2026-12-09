<script setup>
import { Search, X } from '@lucide/vue'

defineProps({ label: { type: String, required: true } })
const value = defineModel({ type: String, default: '' })
</script>

<template>
  <div class="filter-input">
    <Search :size="18" aria-hidden="true" />
    <input v-model="value" type="search" :aria-label="label" :placeholder="label" />
    <button v-if="value" type="button" class="button button-quiet icon-button" aria-label="Clear search" @click="value = ''">
      <X :size="16" aria-hidden="true" />
    </button>
  </div>
</template>
