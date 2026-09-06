import { ref } from 'vue'

export const useAppConfig = () => ({
  katluxToolkit: {
    activePreset: ['default']
  }
})

export const useRuntimeConfig = () => ({})

export const useNuxtApp = () => ({
  $t: (key: string) => key,
  payload: { data: {} }
})

export const useNuxtData = (key: string) => ({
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

export const clearNuxtData = (key?: string) => {}

export const useCookie = (name: string) => ref('')

export const useRoute = () => ({
  query: {},
  params: {},
  path: '/'
})

export const useRouter = () => ({
  push: async () => {},
  replace: async () => {}
})

export const useId = () => Math.random().toString(36).substring(2, 9)

export const defineNuxtRouteMiddleware = (fn: any) => fn

export const onNuxtReady = (cb: any) => {
  if (typeof cb === 'function') cb()
}
