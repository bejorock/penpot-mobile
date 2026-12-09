<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Maximize, Minimize, Minus, Plus, ScanLine } from '@lucide/vue'

const props = defineProps({
  src: { type: String, required: true },
  name: { type: String, required: true },
  designWidth: Number,
})
const emit = defineEmits(['error'])
const frame = ref(null)
const viewport = ref(null)
const pixels = ref({ width: 0, height: 0 })
const available = ref({ width: 0, height: 0 })
const zoom = ref(null)
const expanded = ref(false)
const fullscreen = ref(false)
const MAX_SCALE = 4
let observer

const logical = computed(() => {
  if (!pixels.value.width) return { width: 0, height: 0 }
  const width = props.designWidth || pixels.value.width
  return { width, height: width * pixels.value.height / pixels.value.width }
})
const fitScale = computed(() => {
  if (!logical.value.width || !available.value.width) return 1
  return Math.max(0.001, Math.min(1, (available.value.width - 32) / logical.value.width, (available.value.height - 32) / logical.value.height))
})
const scale = computed(() => zoom.value ?? fitScale.value)
const minScale = computed(() => Math.min(fitScale.value, 0.1))
const percent = computed(() => Math.max(1, Math.round(scale.value * 100)))
const size = computed(() => ({
  '--image-width': Math.round(logical.value.width * scale.value) + 'px',
  '--image-height': Math.round(logical.value.height * scale.value) + 'px',
}))

function readViewport() {
  if (viewport.value) available.value = { width: viewport.value.clientWidth, height: viewport.value.clientHeight }
}
function readImage(event) {
  const { naturalWidth, naturalHeight } = event.target
  pixels.value = { width: naturalWidth, height: naturalHeight }
  readViewport()
}
function syncFullscreen() {
  fullscreen.value = document.fullscreenElement === frame.value
}
function closeOnEscape(event) {
  if (event.key === 'Escape' && expanded.value) expanded.value = false
}

onMounted(() => {
  observer = new ResizeObserver(readViewport)
  if (viewport.value) observer.observe(viewport.value)
  readViewport()
  document.addEventListener('fullscreenchange', syncFullscreen)
  document.addEventListener('keydown', closeOnEscape)
})
onUnmounted(() => {
  observer?.disconnect()
  document.removeEventListener('fullscreenchange', syncFullscreen)
  document.removeEventListener('keydown', closeOnEscape)
})
watch(() => props.src, () => {
  pixels.value = { width: 0, height: 0 }
  zoom.value = null
})

async function changeZoom(value) {
  if (!viewport.value) return
  const el = viewport.value
  const centerX = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth
  const centerY = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight
  zoom.value = value === null ? null : Math.max(minScale.value, Math.min(MAX_SCALE, value))
  await nextTick()
  if (viewport.value !== el) return
  el.scrollLeft = centerX * el.scrollWidth - el.clientWidth / 2
  el.scrollTop = centerY * el.scrollHeight - el.clientHeight / 2
}

async function toggleFullscreen() {
  if (expanded.value) {
    expanded.value = false
    return
  }
  if (fullscreen.value) {
    await document.exitFullscreen().catch(() => {})
    return
  }
  if (frame.value?.requestFullscreen && document.fullscreenEnabled) {
    try { await frame.value.requestFullscreen(); return } catch { /* Use in-page fullscreen on mobile. */ }
  }
  expanded.value = true
}
</script>

<template>
  <section ref="frame" class="viewer-frame" :class="{ 'viewer-expanded': expanded }" aria-label="Board image viewer">
    <div class="viewer-toolbar">
      <div class="viewer-tools">
        <div class="zoom-cluster" role="group" aria-label="Zoom">
          <button type="button" class="button button-quiet icon-button" aria-label="Zoom out" title="Zoom out"
            :disabled="!pixels.width || scale <= minScale" @click="changeZoom(scale / 1.4)"><Minus :size="18" aria-hidden="true" /></button>
          <output class="zoom-value" aria-label="Zoom level">{{ pixels.width ? percent + '%' : '—' }}</output>
          <button type="button" class="button button-quiet icon-button" aria-label="Zoom in" title="Zoom in"
            :disabled="!pixels.width || scale >= MAX_SCALE" @click="changeZoom(scale * 1.4)"><Plus :size="18" aria-hidden="true" /></button>
        </div>
        <button type="button" class="button button-surface fit-button" :aria-pressed="zoom === null" aria-label="Fit board"
          :disabled="!pixels.width" @click="changeZoom(null)"><ScanLine :size="17" aria-hidden="true" /> Fit</button>
      </div>
      <button type="button" class="button button-surface icon-button" :aria-label="expanded || fullscreen ? 'Exit fullscreen' : 'Fullscreen'"
        :title="expanded || fullscreen ? 'Exit fullscreen' : 'Fullscreen'" @click="toggleFullscreen">
        <Minimize v-if="expanded || fullscreen" :size="18" aria-hidden="true" /><Maximize v-else :size="18" aria-hidden="true" />
      </button>
    </div>
    <div ref="viewport" class="board-viewport" tabindex="0" role="region" :aria-label="'Pan and scroll ' + name">
      <div class="board-stage" :style="size">
        <img class="board-image" :src="src" :alt="'Penpot design: ' + name" draggable="false" @load="readImage" @error="emit('error')" />
      </div>
    </div>
  </section>
</template>
