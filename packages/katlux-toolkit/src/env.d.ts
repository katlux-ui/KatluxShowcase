/// <reference types="vite/client" />

declare module '*.vue' {
	import type { DefineComponent } from 'vue'
	const component: DefineComponent<{}, {}, any>
	export default component
}

declare module '#app' {
	export const defineNuxtPlugin: (plugin: (nuxtApp: any) => void) => any
	export const useHead: any
	export const useAppConfig: any
	export const useState: <T = any>(key?: string, init?: () => T) => { value: T }
	export const useCookie: any
	export const useId: any
	export const useNuxtApp: any
	export const useAsyncData: any
	export const useNuxtData: any
	export const clearNuxtData: any
	export const useRoute: any
	export const useRouter: any
	export const onNuxtReady: any
	export const useRuntimeConfig: any
}
