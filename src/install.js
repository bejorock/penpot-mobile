import { readonly, shallowRef } from 'vue'

const promptEvent = shallowRef(null)

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  promptEvent.value = event
})
window.addEventListener('appinstalled', () => { promptEvent.value = null })

export function useInstall() {
  return {
    promptEvent: readonly(promptEvent),
    async install() {
      const event = promptEvent.value
      if (!event) return
      promptEvent.value = null
      await event.prompt()
    },
  }
}
