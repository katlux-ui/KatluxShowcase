import { ref } from 'vue'

export const useAppConfig = () => {
  if (typeof (globalThis as any).useAppConfig === 'function') {
    return (globalThis as any).useAppConfig()
  }
  return {
    katluxToolkit: {
      activePreset: ['default']
    }
  }
}

export const defineNuxtPlugin = (plugin: any) => plugin
export const useHead = (head: any) => head
export const useState = <T>(key: string, init?: () => T) => ref(init ? init() : undefined)

export const useRuntimeConfig = () => ({
  public: {}
})

export const useNuxtApp = () => {
  if (typeof (globalThis as any).useNuxtApp === 'function') {
    return (globalThis as any).useNuxtApp()
  }
  return {
    $t: (key: string) => key,
    payload: { data: {} }
  }
}

export const useNuxtData = (_key: string) => ({
  data: ref(null)
})

export const useAsyncData = async <T>(key: string, fetcher: () => Promise<T>) => {
  try {
    const res = await fetcher()
    return { data: ref(res), error: ref(null) }
  } catch (err) {
    return { data: ref(null), error: ref(err) }
  }
}

export const clearNuxtData = (_key?: string) => {}

export const useCookie = (_name: string) => ref('')

export const useRoute = () => {
  if (typeof (globalThis as any).useRoute === 'function') {
    return (globalThis as any).useRoute()
  }
  return {
    query: {},
    params: {},
    path: '/'
  }
}

export const useRouter = () => {
  if (typeof (globalThis as any).useRouter === 'function') {
    return (globalThis as any).useRouter()
  }
  return {
    push: async () => {},
    replace: async () => {}
  }
}

export const useId = () => Math.random().toString(36).substring(2, 9)

export const defineNuxtRouteMiddleware = (fn: any) => fn

export const onNuxtReady = (cb: any) => {
  if (typeof cb === 'function') cb()
}

export const useRequestEvent = () => {
  if (typeof (globalThis as any).useRequestEvent === 'function') {
    return (globalThis as any).useRequestEvent()
  }
  return null
}

export const useRequestHeaders = (include?: string[]) => {
  if (typeof (globalThis as any).useRequestHeaders === 'function') {
    return (globalThis as any).useRequestHeaders(include)
  }
  return {}
}
