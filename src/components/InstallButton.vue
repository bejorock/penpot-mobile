<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { Download, Share, X } from '@lucide/vue'
import { useInstall } from '../install.js'

const { promptEvent, install } = useInstall()
const help = ref(null)
const standalone = ref(false)
const media = window.matchMedia('(display-mode: standalone)')
const check = () => { standalone.value = media.matches || window.navigator.standalone === true }

onMounted(() => {
  check()
  media.addEventListener('change', check)
  window.addEventListener('appinstalled', check)
})
onUnmounted(() => {
  media.removeEventListener('change', check)
  window.removeEventListener('appinstalled', check)
})

async function showInstall() {
  if (promptEvent.value) {
    try { await install(); return } catch { /* Show browser instructions instead. */ }
  }
  help.value?.showModal()
}
</script>

<template>
  <button v-if="!standalone" class="button button-quiet header-action" type="button" aria-label="Install app" title="Install app"
    @click="showInstall">
    <Download :size="17" aria-hidden="true" /><span class="header-action-label">Install app</span>
  </button>
  <dialog ref="help" class="install-dialog" aria-labelledby="install-title" @click.self="help?.close()">
    <div class="dialog-inner">
      <button class="button button-quiet icon-button dialog-close" type="button" aria-label="Close" @click="help?.close()">
        <X :size="19" aria-hidden="true" />
      </button>
      <span class="tile-icon tile-purple"><Download :size="22" aria-hidden="true" /></span>
      <h2 id="install-title">Install Boardview</h2>
      <p>Open it from your home screen or dock, just like an app.</p>
      <div class="install-step"><strong>iPhone or iPad</strong>
        <span>In Safari, tap Share <Share :size="15" aria-hidden="true" /> → Add to Home Screen.</span>
      </div>
      <div class="install-step"><strong>Android or laptop</strong>
        <span>Open the browser menu and choose Install app or Add to Home Screen, if available.</span>
      </div>
    </div>
  </dialog>
</template>
