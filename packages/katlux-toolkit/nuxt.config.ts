import { defineNuxtConfig } from 'nuxt/config'
import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
	alias: {
		'#toolkit': fileURLToPath(new URL('./src/runtime', import.meta.url)),
		'#toolkit/*': fileURLToPath(new URL('./src/runtime/*', import.meta.url))
	}
})
