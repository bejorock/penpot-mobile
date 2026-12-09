<script setup>
import { Layers3 } from '@lucide/vue'

defineProps({ title: { type: String, required: true }, detail: String })
</script>

<template>
  <section class="state-panel empty-state">
    <span class="tile-icon tile-purple"><Layers3 :size="22" aria-hidden="true" /></span>
    <h2>{{ title }}</h2>
    <p v-if="detail">{{ detail }}</p>
    <slot />
  </section>
</template>
