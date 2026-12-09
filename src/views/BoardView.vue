<script setup>
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Component, PanelsTopLeft } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import { api } from '../api.js'
import { dimensions, sortBoards } from '../boards.js'
import { boardRoute, pageRoute } from '../navigation.js'
import { useRequest } from '../useRequest.js'
import BackLink from '../components/BackLink.vue'
import BoardCanvas from '../components/BoardCanvas.vue'
import EmptyState from '../components/EmptyState.vue'
import RequestState from '../components/RequestState.vue'

const props = defineProps({ projectId: String, fileId: String, pageId: String, boardId: String })
const scope = () => props.fileId + '/' + props.pageId
const catalog = useRequest(scope, (_key, signal) => api.boards(props, signal))
const board = computed(() => catalog.data.value?.boards.find((entry) => entry.id === props.boardId))
const neighbors = computed(() => {
  if (!board.value) return { previous: null, next: null, position: 0, total: 0 }
  const items = sortBoards(catalog.data.value.boards.filter((entry) => entry.kind === board.value.kind))
  const index = items.findIndex((entry) => entry.id === board.value.id)
  return { previous: items[index - 1], next: items[index + 1], position: index + 1, total: items.length }
})
const { data: image, pending, error, retry } = useRequest(() => board.value?.id, (id, signal) => id ? api.image(props, signal) : null)
const imageUrl = ref(null)
const decodeError = ref(null)
watch(image, (blob, _old, onCleanup) => {
  imageUrl.value = blob ? URL.createObjectURL(blob) : null
  if (imageUrl.value) {
    const url = imageUrl.value
    onCleanup(() => URL.revokeObjectURL(url))
  }
})
const refresh = () => { decodeError.value = null; retry() }
watch(() => props.boardId, () => { decodeError.value = null })
const boardSize = computed(() => dimensions(board.value))
</script>

<template>
  <div class="content-width viewer-page">
    <BackLink :to="pageRoute(props)">{{ catalog.data.value?.page.name ?? 'Page boards' }}</BackLink>
    <RequestState :pending="catalog.pending.value" :error="catalog.error.value" loading-label="Finding your board…" @retry="catalog.retry">
      <EmptyState v-if="!board" title="Board not found" detail="This board may have moved or been removed from the page." />
      <template v-else>
        <header class="board-heading">
          <div class="board-title">
            <span class="eyebrow">
              <Component v-if="board.kind === 'component'" :size="15" aria-hidden="true" />
              <PanelsTopLeft v-else :size="15" aria-hidden="true" />
              {{ board.kind === 'component' ? 'COMPONENT' : 'SCREEN' }}
            </span>
            <h1>{{ board.name }}</h1>
            <span v-if="boardSize" class="board-dimensions">{{ boardSize }}</span>
          </div>
          <nav v-if="neighbors.total > 1" class="board-navigation" aria-label="Browse boards">
            <RouterLink v-if="neighbors.previous" :to="boardRoute(props, neighbors.previous.id)" class="button button-surface icon-button"
              aria-label="Previous board" title="Previous board"><ChevronLeft :size="19" aria-hidden="true" /></RouterLink>
            <button v-else class="button button-surface icon-button" type="button" aria-label="Previous board" disabled><ChevronLeft :size="19" aria-hidden="true" /></button>
            <span>{{ neighbors.position }} / {{ neighbors.total }}</span>
            <RouterLink v-if="neighbors.next" :to="boardRoute(props, neighbors.next.id)" class="button button-surface icon-button"
              aria-label="Next board" title="Next board"><ChevronRight :size="19" aria-hidden="true" /></RouterLink>
            <button v-else class="button button-surface icon-button" type="button" aria-label="Next board" disabled><ChevronRight :size="19" aria-hidden="true" /></button>
          </nav>
        </header>
        <div class="board-render">
          <RequestState :pending="pending" :error="error || decodeError" loading-label="Rendering your board in Penpot…" @retry="refresh">
            <BoardCanvas v-if="imageUrl" :src="imageUrl" :name="board.name" :design-width="board.width ?? undefined"
              @error="decodeError = 'This board image couldn’t be displayed.'" />
          </RequestState>
        </div>
      </template>
    </RequestState>
  </div>
</template>
