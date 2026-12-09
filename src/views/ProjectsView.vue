<script setup>
import { computed, ref } from 'vue'
import { Folder, Layers3 } from '@lucide/vue'
import { api } from '../api.js'
import { projectRoute } from '../navigation.js'
import { useRequest } from '../useRequest.js'
import EmptyState from '../components/EmptyState.vue'
import FilterInput from '../components/FilterInput.vue'
import ItemCard from '../components/ItemCard.vue'
import OpenBoardLink from '../components/OpenBoardLink.vue'
import RequestState from '../components/RequestState.vue'

const { data, error, pending, retry } = useRequest(() => 'all', (_key, signal) => api.projects(signal))
const query = ref('')
const total = computed(() => data.value?.reduce((sum, team) => sum + team.projects.length, 0) ?? 0)
const teams = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  return (data.value ?? []).map((team) => ({
    ...team, projects: team.projects.filter((project) =>
      !term || project.name.toLocaleLowerCase().includes(term) || team.name.toLocaleLowerCase().includes(term)),
  })).filter((team) => team.projects.length)
})
const counts = (count) => count === null ? 'Penpot project' : count + (count === 1 ? ' file' : ' files')
</script>

<template>
  <div class="content-width browse-page">
    <div class="page-heading projects-heading">
      <span class="eyebrow"><span class="eyebrow-dot" /> DESIGN LIBRARY</span>
      <h1>Projects</h1>
      <p>Pick a project to see its design pages and boards.</p>
    </div>
    <OpenBoardLink />
    <RequestState :pending="pending" :error="error" loading-label="Loading your projects…" @retry="retry">
      <div v-if="total" class="list-toolbar">
        <div class="toolbar-heading"><Layers3 :size="19" aria-hidden="true" /><h2>All projects</h2><span class="count-pill">{{ total }}</span></div>
        <FilterInput v-model="query" label="Search projects" />
      </div>
      <EmptyState v-if="!teams.length" :title="query ? 'No matches' : 'No projects yet'"
        :detail="query ? 'Try a different project or team name.' : 'Projects you can access in Penpot will appear here.'" />
      <section v-for="team in teams" :key="team.id" class="list-group" :aria-label="team.name">
        <h3 class="group-label">{{ team.name }}</h3>
        <div class="items-grid">
          <ItemCard v-for="project in team.projects" :key="project.id" :to="projectRoute(project.id)"
            :title="project.name" :detail="counts(project.fileCount)">
            <template #icon><span class="tile-icon tile-purple"><Folder :size="23" aria-hidden="true" /></span></template>
          </ItemCard>
        </div>
      </section>
    </RequestState>
  </div>
</template>
