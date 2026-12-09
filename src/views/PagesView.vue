<script setup>
import { computed, ref, watch } from 'vue'
import { File, Files, RefreshCw } from '@lucide/vue'
import { api } from '../api.js'
import { pageRoute, projectsRoute } from '../navigation.js'
import { usePageLists } from '../usePageLists.js'
import { useRequest } from '../useRequest.js'
import BackLink from '../components/BackLink.vue'
import EmptyState from '../components/EmptyState.vue'
import FilterInput from '../components/FilterInput.vue'
import ItemCard from '../components/ItemCard.vue'
import RequestState from '../components/RequestState.vue'

const props = defineProps({ projectId: { type: String, required: true } })
const { data, pending, error, retry } = useRequest(() => props.projectId, (id, signal) => api.projectFiles(id, signal))
const { states, retry: retryFile } = usePageLists(() => data.value?.files)
const query = ref('')
const term = computed(() => query.value.trim().toLocaleLowerCase())
watch(() => props.projectId, () => { query.value = '' })

const files = computed(() => (data.value?.files ?? []).map((file) => ({ ...file, ...states.get(file.id) })))
const total = computed(() => files.value.reduce((sum, file) => sum + (file.pages?.length ?? 0), 0))
const hasUnloaded = computed(() => files.value.some((file) => file.pending || file.error))
const groups = computed(() => files.value.flatMap((file) => {
  if (file.pending || file.error) return [file]
  const pages = (file.pages ?? []).filter((page) =>
    !term.value || page.name.toLocaleLowerCase().includes(term.value) || file.name.toLocaleLowerCase().includes(term.value))
  return pages.length ? [{ ...file, pages }] : []
}))
</script>

<template>
  <div class="content-width browse-page">
    <BackLink :to="projectsRoute">Projects</BackLink>
    <div class="page-heading">
      <span class="eyebrow"><span class="eyebrow-dot" /> PROJECT</span>
      <h1>{{ data?.project.name ?? 'Design pages' }}</h1>
      <p>Choose a page to see its screens and components.</p>
    </div>
    <RequestState :pending="pending" :error="error" loading-label="Opening project…" @retry="retry">
      <div v-if="total || hasUnloaded" class="list-toolbar">
        <div class="toolbar-heading"><Files :size="19" aria-hidden="true" /><h2>Pages</h2><span v-if="total" class="count-pill">{{ total }}</span></div>
        <FilterInput v-if="total" v-model="query" label="Search pages" />
      </div>
      <EmptyState v-if="!groups.length" :title="term ? 'No matches' : 'No pages yet'"
        :detail="term ? 'Try a different page or file name.' : 'This project doesn’t have any design pages you can view yet.'" />
      <section v-for="file in groups" :key="file.id" class="list-group" :aria-label="file.name">
        <h3 class="group-label"><File :size="16" aria-hidden="true" /> {{ file.name }}</h3>
        <div v-if="file.pending" class="notice file-loading" role="status">
          <span class="spinner" aria-hidden="true" /> Loading pages… Large Penpot files may take longer.
        </div>
        <div v-else-if="file.error" class="notice file-error">
          <span role="alert">{{ file.error }}</span>
          <button type="button" class="button button-surface" :aria-label="'Retry pages for ' + file.name" @click="retryFile(file.id)">
            <RefreshCw :size="15" aria-hidden="true" /> Retry
          </button>
        </div>
        <div v-else class="items-grid">
          <ItemCard v-for="page in file.pages" :key="page.id" :title="page.name" detail="View page boards"
            :to="pageRoute({ projectId, fileId: file.id, pageId: page.id })">
            <template #icon><span class="tile-icon tile-blue"><Files :size="21" aria-hidden="true" /></span></template>
          </ItemCard>
        </div>
      </section>
    </RequestState>
  </div>
</template>
