<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowUpRight, Component, PanelsTopLeft } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import { dimensions } from '../boards.js'

const props = defineProps({ board: { type: Object, required: true }, to: { type: Object, required: true }, thumbnail: String })
const imageState = ref('waiting')
watch(() => props.thumbnail, () => { imageState.value = 'waiting' })
const size = computed(() => dimensions(props.board) || (props.board.kind === 'component' ? 'Component' : 'Screen'))
</script>

<template>
  <RouterLink class="board-card" :to="to">
    <div class="board-card-media" :class="{ 'board-card-component': board.kind === 'component' }">
      <span v-if="imageState !== 'ready'" class="preview-symbol" aria-hidden="true">
        <Component v-if="board.kind === 'component'" :size="24" /><PanelsTopLeft v-else :size="24" />
      </span>
      <img v-if="thumbnail && imageState !== 'failed'" :src="thumbnail" alt="" loading="lazy" decoding="async"
        :class="{ 'thumb-ready': imageState === 'ready' }" @load="imageState = 'ready'" @error="imageState = 'failed'" />
    </div>
    <div class="board-card-info">
      <div class="item-copy"><strong>{{ board.name }}</strong><small>{{ size }}</small></div>
      <ArrowUpRight :size="17" class="card-arrow" aria-hidden="true" />
    </div>
  </RouterLink>
</template>
