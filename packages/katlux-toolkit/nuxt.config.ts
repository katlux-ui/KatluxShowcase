import { defineNuxtConfig } from 'nuxt/config'
import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
	alias: {
		'@katlux/toolkit/types': fileURLToPath(new URL('./types.ts', import.meta.url)),
		'#toolkit': fileURLToPath(new URL('./src/runtime', import.meta.url)),
		'#toolkit/*': fileURLToPath(new URL('./src/runtime/*', import.meta.url))
	}
})
