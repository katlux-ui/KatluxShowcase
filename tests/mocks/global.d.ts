declare const useNuxtApp: (() => any) | undefined
declare function definePageMeta(meta: any): void

interface ImportMeta {
	hot?: {
		accept: (cb?: () => void) => void
	}
}
