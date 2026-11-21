export { }

declare module '@nuxt/schema' {
	interface AppConfig {
		katluxToolkit?: {
			activePreset?: string | string[]
			presetList?: Array<{ name: string; value: string | string[] }>
		}
		katluxProviders?: {
			locale?: string
		}
	}
}
