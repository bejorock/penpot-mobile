<script setup>
import { ChevronRight } from '@lucide/vue'
import { RouterLink } from 'vue-router'

defineProps({ to: { type: Object, required: true }, title: { type: String, required: true }, detail: String })
</script>

<template>
  <RouterLink class="item-card" :to="to">
    <slot name="icon" />
    <span class="item-copy">
      <strong>{{ title }}</strong><small v-if="detail">{{ detail }}</small>
    </span>
    <ChevronRight class="card-arrow" :size="18" aria-hidden="true" />
  </RouterLink>
</template>
