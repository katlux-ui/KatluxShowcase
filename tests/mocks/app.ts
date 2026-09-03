import { ref } from 'vue'

export const useAppConfig = () => ({
  katluxToolkit: {
    activePreset: ['default']
  }
})

export const useNuxtApp = () => ({
  $t: (key: string) => key
})

export const useId = () => Math.random().toString(36).substring(2, 9)

export const defineNuxtRouteMiddleware = (fn: any) => fn

