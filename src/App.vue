<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { LogOut, WifiOff } from '@lucide/vue'
import InstallButton from './components/InstallButton.vue'
import RequestState from './components/RequestState.vue'
import { afterLogin, projectsRoute } from './navigation.js'
import { useSession } from './session.js'

const router = useRouter()
const route = useRoute()
const { profile, status, error, initialize, logout } = useSession()
const signingOut = ref(false)
const logoutError = ref(null)
const online = ref(navigator.onLine)
const main = ref(null)
const markOnline = () => { online.value = navigator.onLine }
const initial = computed(() => Array.from(profile.value?.name?.trim() || 'P')[0]?.toLocaleUpperCase())

onMounted(() => {
  window.addEventListener('online', markOnline)
  window.addEventListener('offline', markOnline)
  void initialize()
})
onUnmounted(() => {
  window.removeEventListener('online', markOnline)
  window.removeEventListener('offline', markOnline)
})

watch([status, () => route.name], ([state, name]) => {
  if (!name || signingOut.value) return
  if (state === 'signed-out' && name !== 'login') {
    void router.replace({ name: 'login', query: name === 'projects' ? {} : { next: route.fullPath } })
  } else if (state === 'signed-in' && name === 'login') {
    void router.replace(afterLogin(route, router))
  }
}, { immediate: true })

watch(() => route.path, async () => {
  await nextTick()
  main.value?.focus({ preventScroll: true })
})

async function signOut() {
  signingOut.value = true
  logoutError.value = null
  try {
    await logout()
    await router.replace({ name: 'login' })
  } catch (cause) {
    logoutError.value = cause.message
  } finally {
    signingOut.value = false
  }
}
</script>

<template>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header class="topbar">
    <div class="content-width topbar-inner">
      <RouterLink class="brand" :to="status === 'signed-in' ? projectsRoute : { name: 'login' }">
        <img src="/icons/boardview.svg" width="36" height="36" alt="" />
        <span>Boardview <small>FOR PENPOT</small></span>
      </RouterLink>
      <div class="topbar-actions">
        <InstallButton />
        <template v-if="profile">
          <span class="topbar-divider" aria-hidden="true" />
          <span class="avatar" :title="profile.name" :aria-label="'Signed in as ' + profile.name">{{ initial }}</span>
          <button class="button button-quiet header-action" type="button" aria-label="Sign out" title="Sign out"
            :disabled="signingOut" @click="signOut">
            <LogOut :size="17" aria-hidden="true" /><span class="header-action-label">Sign out</span>
          </button>
        </template>
      </div>
    </div>
  </header>
  <div v-if="!online" class="notice network-notice" role="status">
    <WifiOff :size="17" aria-hidden="true" /> You’re offline. Reconnect to open Penpot boards.
  </div>
  <div v-if="logoutError" class="notice network-notice" role="alert">{{ logoutError }}</div>
  <main id="main-content" ref="main" tabindex="-1">
    <div v-if="status === 'checking' || status === 'unavailable'" class="content-width startup-panel">
      <RequestState :pending="status === 'checking'" :error="error" loading-label="Checking your Penpot session…" @retry="initialize" />
    </div>
    <RouterView v-else-if="(status === 'signed-in' && route.name !== 'login') || (status === 'signed-out' && route.name === 'login')" />
  </main>
</template>
