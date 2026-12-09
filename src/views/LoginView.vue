<script setup>
import { ref } from 'vue'
import { ArrowRight, Eye, EyeOff, Frame, LockKeyhole, Monitor, Smartphone } from '@lucide/vue'
import { useSession } from '../session.js'

const { login } = useSession()
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const error = ref(null)

async function signIn() {
  busy.value = true
  error.value = null
  try {
    await login({ email: email.value.trim(), password: password.value })
  } catch (cause) {
    error.value = cause.message
  } finally {
    password.value = ''
    showPassword.value = false
    busy.value = false
  }
}
</script>

<template>
  <div class="content-width login-layout">
    <section class="login-panel" aria-labelledby="sign-in-title">
      <span class="eyebrow"><span class="eyebrow-dot" /> THE VIEWER FOR PENPOT</span>
      <h1 id="sign-in-title">Your designs,<br />without the editor.</h1>
      <p class="login-intro">Open your Penpot boards and components on any screen. Sign in with your existing Penpot account.</p>
      <form class="login-form" @submit.prevent="signIn">
        <div class="form-field">
          <label for="login-email">Email address</label>
          <input id="login-email" v-model="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false"
            placeholder="you@example.com" :disabled="busy" maxlength="320" required />
        </div>
        <div class="form-field">
          <label for="login-password">Password</label>
          <div class="password-field">
            <input id="login-password" v-model="password" :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password" placeholder="Your Penpot password" :disabled="busy" maxlength="500" required />
            <button type="button" class="button button-quiet icon-button" :aria-label="showPassword ? 'Hide password' : 'Show password'"
              :disabled="busy" @click="showPassword = !showPassword">
              <EyeOff v-if="showPassword" :size="18" aria-hidden="true" /><Eye v-else :size="18" aria-hidden="true" />
            </button>
          </div>
        </div>
        <p v-if="error" class="notice form-error" role="alert">{{ error }}</p>
        <button type="submit" class="button button-primary login-submit" :disabled="busy">
          <span>{{ busy ? 'Signing in…' : 'Sign in to Penpot' }}</span><ArrowRight v-if="!busy" :size="19" aria-hidden="true" />
        </button>
      </form>
      <p class="login-note"><LockKeyhole :size="15" aria-hidden="true" /> Read-only. You’ll only see designs you have access to.</p>
    </section>
    <aside class="login-art" aria-hidden="true">
      <div class="art-caption"><Frame :size="16" /> DESIGN REVIEW, SIMPLIFIED</div>
      <div class="art-display">
        <div class="art-window">
          <div class="art-window-bar"><span /><span /><span /><b /></div>
          <div class="art-window-body">
            <div class="art-window-side"><i /><i /><i /></div>
            <div class="art-window-content"><div class="art-window-hero"><span /></div><div class="art-window-tiles"><i /><i /><i /></div></div>
          </div>
        </div>
        <div class="art-phone"><div class="art-phone-cutout" /><i /><i /><b /><span /><span /></div>
      </div>
      <div class="art-footer"><div><strong>One place to view your work</strong><span>From your laptop to your pocket.</span></div><div class="art-device"><Monitor :size="18" /><Smartphone :size="17" /></div></div>
    </aside>
  </div>
</template>
