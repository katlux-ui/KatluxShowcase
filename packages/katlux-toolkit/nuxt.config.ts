import { defineNuxtConfig } from 'nuxt/config'

export default defineNuxtConfig({
	alias: {
		'#toolkit': './src/runtime',
		'#toolkit/*': './src/runtime/*'
	}
})
