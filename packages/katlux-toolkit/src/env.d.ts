/// <reference types="vite/client" />

declare module '*.vue' {
	import type { DefineComponent } from 'vue'
	const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, any>
	export default component
}

declare module '#app' {
	import type { Ref } from 'vue'
	export const defineNuxtPlugin: <T = any>(plugin: (nuxtApp: any) => T) => (nuxtApp: any) => T
	export const useHead: (input: any) => void
	export const useAppConfig: () => Record<string, any>
	export const useState: <T = any>(key?: string, init?: () => T) => Ref<T>
	export const useCookie: <T = any>(name: string, opts?: any) => Ref<T | null | undefined>
	export const useId: () => string
	export const useNuxtApp: () => {
		runWithContext: <T>(fn: () => T) => T
		provide: (name: string, value: any) => void
		payload: { data: Record<string, any> }
		[key: string]: any
	}
	export const useAsyncData: <T = any>(key: string, handler: () => Promise<T>, opts?: any) => Promise<{ data: Ref<T | null> }>
	export const useNuxtData: <T = any>(key: string) => { data: Ref<T | null> }
	export const clearNuxtData: (key?: string | string[] | ((key: string) => boolean)) => void
	export const useRoute: () => any
	export const useRouter: () => any
	export const onNuxtReady: (cb: () => void) => void
	export const useRuntimeConfig: () => Record<string, any>
	export const useRequestEvent: (nuxtApp?: any) => any
}
