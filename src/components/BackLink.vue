<script setup>
import { ArrowLeft } from '@lucide/vue'
import { RouterLink } from 'vue-router'

defineProps({ to: { type: [String, Object], required: true } })
</script>

<template>
  <RouterLink class="back-link" :to="to"><ArrowLeft :size="17" aria-hidden="true" /><slot /></RouterLink>
</template>
