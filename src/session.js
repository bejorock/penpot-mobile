import { readonly, shallowRef } from 'vue'
import { api, onSessionExpired } from './api.js'

const profile = shallowRef(null)
const status = shallowRef('checking')
const error = shallowRef(null)
let pending

function setProfile(value) {
  profile.value = value
  status.value = value ? 'signed-in' : 'signed-out'
  error.value = null
}

onSessionExpired(() => setProfile(null))

export function useSession() {
  return {
    profile: readonly(profile), status: readonly(status), error: readonly(error),
    initialize() {
      if (pending) return pending
      if (['signed-in', 'signed-out'].includes(status.value)) return Promise.resolve()
      status.value = 'checking'
      error.value = null
      pending = api.session()
        .then(setProfile)
        .catch((cause) => {
          if (cause.status === 401) setProfile(null)
          else {
            error.value = cause.message
            status.value = 'unavailable'
          }
        })
        .finally(() => { pending = null })
      return pending
    },
    async login(data) {
      setProfile(await api.login(data))
    },
    async logout() {
      await api.logout()
      setProfile(null)
    },
  }
}
