<script setup>
import { RouterLink } from 'vue-router'
import EmptyState from '../components/EmptyState.vue'
import { projectsRoute } from '../navigation.js'
</script>

<template>
  <div class="content-width browse-page">
    <EmptyState title="Page not found" detail="This link doesn’t point to a Boardview page.">
      <RouterLink class="button button-surface" :to="projectsRoute">Back to projects</RouterLink>
    </EmptyState>
  </div>
</template>
