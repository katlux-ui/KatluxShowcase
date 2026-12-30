import * as Vue from 'vue'
import { ref } from 'vue'
import { config } from '@vue/test-utils'
import { vi, beforeEach, afterEach, expect } from 'vitest'
import * as Providers from '@katlux/providers'
import { useKAlertLogic } from '#toolkit/components/KAlert/KAlert.logic'
import { useKModalLogic } from '#toolkit/components/KModal/KModal.logic'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'
import KBaseLink from '#toolkit/components/KBaseLink/KBaseLink.global.vue'
import KGrid from '#toolkit/components/KGrid/KGrid.global.vue'
import KButton from '#toolkit/components/KButton/KButton.global.vue'
import KTextbox from '#toolkit/components/KTextbox/KTextbox.global.vue'
import KDropdown from '#toolkit/components/KDropdown/KDropdown.global.vue'
import KLoader from '#toolkit/components/KLoader/KLoader.global.vue'
import KPanel from '#toolkit/components/KPanel/KPanel.global.vue'
import KAccordion from '#toolkit/components/KAccordion/KAccordion.global.vue'
import KAccordionItem from '#toolkit/components/KAccordion/KAccordionItem.global.vue'
import KTabItem from '#toolkit/components/KTabs/KTabItem.global.vue'
import KCalendarMonth from '#toolkit/components/KCalendar/KCalendarMonth.global.vue'
import KCalendarWeek from '#toolkit/components/KCalendar/KCalendarWeek.global.vue'
import KHourSelect from '#toolkit/components/KHourSelect/KHourSelect.global.vue'
import KMaskTextbox from '#toolkit/components/KMaskTextbox/KMaskTextbox.global.vue'
import KBulkActions from '#toolkit/components/KBulkActions/KBulkActions.global.vue'
import KCombobox from '#toolkit/components/KCombobox/KCombobox.global.vue'
import KCheckbox from '#toolkit/components/KCheckbox/KCheckbox.global.vue'
import KTooltip from '#toolkit/components/KTooltip/KTooltip.global.vue'
import KCalendar from '#toolkit/components/KCalendar/KCalendar.global.vue'
import KTabs from '#toolkit/components/KTabs/KTabs.global.vue'
import KTextarea from '#toolkit/components/KTextarea/KTextarea.global.vue'
import KDatePicker from '#toolkit/components/KDatePicker/KDatePicker.global.vue'
import KDateTimePicker from '#toolkit/components/KDateTimePicker/KDateTimePicker.global.vue'
import KHourPicker from '#toolkit/components/KHourPicker/KHourPicker.global.vue'
import CodeBlock from '~/components/CodeBlock.vue'
import DemoCryptoNotice from '~/components/DemoCryptoNotice.vue'
import KatluxLogo from '~/components/KatluxLogo.vue'

// Make Vue reactivity primitives and Katlux Providers available globally for Nuxt auto-imports
Object.assign(globalThis, {
  ...Providers,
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
}));

// Shim Nuxt auto-imported useI18n globally for tests
;(globalThis as any).useI18n = () => ({
  t: (key: string) => key,
  locale: ref('en')
})

// Shim Nuxt macros & composables globally for tests
;(globalThis as any).useId = () => Math.random().toString(36).substring(2, 9)

// Shim HTMLDialogElement if needed
if (typeof HTMLDialogElement !== 'undefined') {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.open = false
      this.dispatchEvent(new Event('close'))
    }
  }
}

Object.assign(globalThis, {
  useKAlertLogic,
  useKModalLogic,
  useKatluxI18n,
  usePresetComponent
})

config.global.components = {
  KIcon,
  KBaseLink,
  KGrid,
  KButton,
  KTextbox,
  KDropdown,
  KLoader,
  KPanel,
  KAccordion,
  KAccordionItem,
  KTabItem,
  KCalendarMonth,
  KCalendarWeek,
  KHourSelect,
  KMaskTextbox,
  KBulkActions,
  KCombobox,
  KCheckbox,
  KTooltip,
  KCalendar,
  KTabs,
  KTextarea,
  KDatePicker,
  KDateTimePicker,
  KHourPicker,
  CodeBlock,
  DemoCryptoNotice,
  KatluxLogo
}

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




// Register global $t macro helper and directives for Vue component template rendering
config.global.mocks = {
  $t: (key: string) => key
}

config.global.stubs = {
  NuxtLink: true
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

// Enforce zero unexpected console.warn, console.error, and Vue warnHandler warnings
let unexpectedWarnings: string[] = []
let isWarningAllowed = false
let warnSpy: ReturnType<typeof vi.spyOn> | null = null
let errorSpy: ReturnType<typeof vi.spyOn> | null = null

export function allowExpectedWarnings<T = void>(fn?: () => T): T {
  if (!fn) {
    isWarningAllowed = true
    return undefined as T
  }
  isWarningAllowed = true
  try {
    const res = fn()
    if (res && typeof (res as any).finally === 'function') {
      return (res as any).finally(() => {
        isWarningAllowed = false
      })
    }
    isWarningAllowed = false
    return res
  } catch (err) {
    isWarningAllowed = false
    throw err
  }
}

;(globalThis as any).allowExpectedWarnings = allowExpectedWarnings

function isUnitTest(): boolean {
  const testPath = (expect.getState().testPath || '').replace(/\\/g, '/')
  return (
    /\/tests\/.*\.test\.ts$/.test(testPath) ||
    /\/packages\/[^/]+\/tests\/.*\.spec\.ts$/.test(testPath) ||
    /\/apps\/.*\.spec\.ts$/.test(testPath)
  )
}

beforeEach(() => {
  unexpectedWarnings = []
  isWarningAllowed = false

  if (!isUnitTest()) return

  warnSpy = vi.spyOn(console, 'warn').mockImplementation((...args: any[]) => {
    if (!isWarningAllowed) {
      unexpectedWarnings.push(`[console.warn] ${args.map(String).join(' ')}`)
    }
  })

  errorSpy = vi.spyOn(console, 'error').mockImplementation((...args: any[]) => {
    if (!isWarningAllowed) {
      unexpectedWarnings.push(`[console.error] ${args.map(String).join(' ')}`)
    }
  })

  config.global.config.warnHandler = (msg: string, _instance: any, trace: string) => {
    if (!isWarningAllowed) {
      unexpectedWarnings.push(`[Vue warn] ${msg}${trace ? `\n${trace}` : ''}`)
    }
  }
})

afterEach(() => {
  if (!isUnitTest()) return

  warnSpy?.mockRestore()
  errorSpy?.mockRestore()
  warnSpy = null
  errorSpy = null
  delete config.global.config.warnHandler

  if (unexpectedWarnings.length > 0) {
    const messages = unexpectedWarnings.join('\n')
    unexpectedWarnings = []
    throw new Error(`Unexpected console/Vue warnings detected:\n${messages}`)
  }
})


