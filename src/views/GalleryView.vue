<script setup>
import { computed, ref, watch } from 'vue'
import { Component, PanelsTopLeft } from '@lucide/vue'
import { api } from '../api.js'
import { sortBoards } from '../boards.js'
import { boardRoute, projectRoute, projectsRoute } from '../navigation.js'
import { useRequest } from '../useRequest.js'
import BackLink from '../components/BackLink.vue'
import BoardCard from '../components/BoardCard.vue'
import EmptyState from '../components/EmptyState.vue'
import FilterInput from '../components/FilterInput.vue'
import RequestState from '../components/RequestState.vue'

const props = defineProps({ projectId: String, fileId: String, pageId: String })
const scope = () => props.fileId + '/' + props.pageId
const { data, pending, error, retry } = useRequest(scope, (_key, signal) => api.boards(props, signal))
const query = ref('')
const active = ref('screen')
const screens = computed(() => data.value?.boards.filter((board) => board.kind === 'screen') ?? [])
const components = computed(() => data.value?.boards.filter((board) => board.kind === 'component') ?? [])
const boards = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  const list = active.value === 'screen' ? screens.value : components.value
  return sortBoards(list.filter((board) => !term || board.name.toLocaleLowerCase().includes(term)))
})

watch(scope, () => { query.value = '' })
watch(data, (value) => { if (value) active.value = !screens.value.length && components.value.length ? 'component' : 'screen' })
</script>

<template>
  <div class="content-width browse-page">
    <BackLink :to="projectId ? projectRoute(projectId) : projectsRoute">{{ projectId ? 'Pages' : 'Projects' }}</BackLink>
    <div class="page-heading">
      <span class="eyebrow"><span class="eyebrow-dot" /> DESIGN PAGE</span>
      <h1>{{ data?.page.name ?? 'Page boards' }}</h1>
      <p>Open a screen or component to view it in detail.</p>
    </div>
    <RequestState :pending="pending" :error="error" loading-label="Loading boards…" @retry="retry">
      <div v-if="screens.length || components.length" class="list-toolbar gallery-toolbar">
        <div class="segmented" role="group" aria-label="Design type">
          <button class="button" type="button" :aria-pressed="active === 'screen'" @click="active = 'screen'">
            <PanelsTopLeft :size="17" aria-hidden="true" /> Screens <span class="count-pill">{{ screens.length }}</span>
          </button>
          <button class="button" type="button" :aria-pressed="active === 'component'" @click="active = 'component'">
            <Component :size="17" aria-hidden="true" /> Components <span class="count-pill">{{ components.length }}</span>
          </button>
        </div>
        <FilterInput v-model="query" :label="active === 'screen' ? 'Search screens' : 'Search components'" />
      </div>
      <EmptyState v-if="!boards.length" :title="query ? 'No matches' : active === 'screen' ? 'No screens on this page' : 'No components on this page'"
        :detail="query ? 'Try a different name.' : active === 'screen' ? 'Top-level boards that are visible in Penpot’s view mode will appear here.' : 'Reusable components used on this page will appear here.'" />
      <div v-else class="board-grid">
        <BoardCard v-for="board in boards" :key="board.id" :board="board" :to="boardRoute(props, board.id)"
          :thumbnail="board.hasThumbnail ? api.thumbnail(props, board.id) : undefined" />
      </div>
    </RequestState>
  </div>
</template>
