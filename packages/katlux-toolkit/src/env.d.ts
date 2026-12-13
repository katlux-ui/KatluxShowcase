/// <reference types="vite/client" />

declare module '*.vue' {
	import type { DefineComponent } from 'vue'
	const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
	export default component
}

declare module '#app' {
	import type { Ref } from 'vue'
	import type { IKatluxAppConfigCompat, IKatluxNuxtAppCompat } from '@katlux/toolkit/types'
	export type NuxtAppCompat = IKatluxNuxtAppCompat
	export type AppConfigCompat = IKatluxAppConfigCompat
	export const defineNuxtPlugin: <T = unknown>(plugin: (nuxtApp: IKatluxNuxtAppCompat) => T) => (nuxtApp: IKatluxNuxtAppCompat) => T
	export const useHead: (input: Record<string, unknown> | (() => Record<string, unknown>)) => void
	export const useAppConfig: () => IKatluxAppConfigCompat
	export const useState: <T = unknown>(key?: string, init?: () => T) => Ref<T>
	export const useCookie: <T = unknown>(name: string, opts?: Record<string, unknown>) => Ref<T | null | undefined>
	export const useId: () => string
	export const useNuxtApp: () => IKatluxNuxtAppCompat
	export const useAsyncData: <T = unknown>(key: string, handler: () => Promise<T>, opts?: Record<string, unknown>) => Promise<{ data: Ref<T | null> }>
	export const useNuxtData: <T = unknown>(key: string) => { data: Ref<T | null> }
	export const clearNuxtData: (key?: string | string[] | ((key: string) => boolean)) => void
	export const useRoute: () => {
		path: string
		fullPath: string
		query: Record<string, unknown>
		params: Record<string, unknown>
		name?: string | symbol | null
		[key: string]: unknown
	}
	export const useRouter: () => {
		push: (to: unknown) => Promise<void> | void
		replace: (to: unknown) => Promise<void> | void
		currentRoute: Ref<Record<string, unknown>>
		[key: string]: unknown
	}
	export const onNuxtReady: (cb: () => void) => void
	export const useRuntimeConfig: () => Record<string, unknown>
	export const useRequestEvent: (nuxtApp?: IKatluxNuxtAppCompat) => unknown
}
