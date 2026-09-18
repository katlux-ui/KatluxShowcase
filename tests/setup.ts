import * as Vue from 'vue'
import { ref } from 'vue'
import { config } from '@vue/test-utils'
import { vi } from 'vitest'
import { RequestProvider } from '@katlux/providers'

// Make Vue reactivity primitives available globally for Nuxt auto-imports
Object.assign(globalThis, {
  ref: Vue.ref,
  computed: Vue.computed,
  reactive: Vue.reactive,
  unref: Vue.unref,
  watch: Vue.watch,
  onMounted: Vue.onMounted,
  nextTick: Vue.nextTick
})

// Shim vue-i18n globally
vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key,
    locale: ref('en')
  })
}))

// Shim Nuxt auto-imported useI18n globally for tests
;(globalThis as any).useI18n = () => ({
  t: (key: string) => key,
  locale: ref('en')
})

// Shim Nuxt macros & composables globally for tests
;(globalThis as any).useId = () => Math.random().toString(36).substring(2, 9)

// Auto-register Katlux logic composables globally
import { useKAlertLogic } from '#toolkit/components/KAlert/KAlert.logic'
import { useKModalLogic } from '#toolkit/components/KModal/KModal.logic'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'

Object.assign(globalThis, {
  useKAlertLogic,
  useKModalLogic,
  useKatluxI18n,
  usePresetComponent
})

;(globalThis as any).definePageMeta = (_meta: any) => {
  // Nuxt page compiler macro shim
}

;(globalThis as any).useHead = (_head: any) => {
  // Nuxt useHead macro shim
}

;(globalThis as any).onNuxtReady = (cb: any) => {
  if (typeof cb === 'function') cb()
}

;(globalThis as any).useRoute = () => ({
  path: '/',
  query: {},
  params: {}
})

;(globalThis as any).useRouter = () => ({
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn()
})

const globalStateMap = new Map<string, any>()
;(globalThis as any).useState = (key: string, init?: () => any) => {
  if (!globalStateMap.has(key)) {
    globalStateMap.set(key, ref(init ? init() : null))
  }
  return globalStateMap.get(key)
}

;(globalThis as any).usePageRefresh = (_fn: any) => {
  // No-op in test environment
}

;(globalThis as any).useNuxtData = (_key: string) => ({ data: ref(null) })
;(globalThis as any).clearNuxtData = (_key?: string) => {}

const originalRegisterRequest = RequestProvider.prototype.registerRequest

RequestProvider.prototype.registerRequest = async function (url?: any, options?: any): Promise<any> {
  const method = options?.method || 'GET'
  const shouldQueue = options?.queue ?? this.queue
  if (shouldQueue && method !== 'GET') {
    return originalRegisterRequest.call(this, url, options)
  }
  if ((this as any)._useRealRequest) {
    return originalRegisterRequest.call(this, url, options)
  }
  return {
    rows: [],
    rowCount: 0,
    success: true,
    data: []
  }
}

const mockResponse = { rows: [], rowCount: 0, success: true, data: [] }
;(globalThis as any).$fetch = vi.fn().mockResolvedValue(mockResponse)
if (typeof window !== 'undefined') {
  ;(window as any).$fetch = (globalThis as any).$fetch
  window.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => mockResponse,
    text: async () => JSON.stringify(mockResponse)
  }) as any
}

// Register global $t macro helper and directives for Vue component template rendering
config.global.mocks = {
  $t: (key: string) => key
}

config.global.directives = {
  'click-outside': () => {}
}

// Shim Nitro / h3 server auto-imports for server route testing
;(globalThis as any).defineEventHandler = (handler: any) => handler
;(globalThis as any).createError = (err: any) => {
  const error = new Error(err?.statusMessage || err?.message || 'Error')
  Object.assign(error, err)
  return error
}
;(globalThis as any).getCookie = (event: any, name: string) => {
  const cookieHeader = event?.node?.req?.headers?.cookie || ''
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : undefined
}
;(globalThis as any).getQuery = (event: any) => event?.query || {}
;(globalThis as any).readBody = async (event: any) => event?.body || {}

