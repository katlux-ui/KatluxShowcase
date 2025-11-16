// https://nuxt.com/docs/api/configuration/nuxt-config
import svgLoader from 'vite-svg-loader'

export default defineNuxtConfig({
  compatibilityDate: '2025-05-15',
  components: [
	{
		path: '~/components/UIToolkit',
		pathPrefix: false,
		extensions: ['vue'],
		global: true
	  },
  ],
  plugins: [
    '~/components/UIToolkit/plugins/registerDirectives.ts',
  ],
  devtools: { enabled: true },
  modules: [
	'@nuxt/eslint',
	'@nuxt/fonts',
	'@nuxt/icon',
	'@nuxtjs/google-fonts',
	'@pinia/nuxt',
  ],
  // Optional: Pinia module configuration
  pinia: {
	// Allows stores to be used in server-side functions outside of setup()
	storesDirs:['./stores/**']
  },
  vite: {
    plugins: [svgLoader()],
	css: {
	  preprocessorOptions: {
		scss: {
		  additionalData: `
		  @use "@/assets/scss/index.scss" as *;
		  `,
		},
	  },
	},
  },
  nitro: {
    compressPublicAssets: {
      gzip: true,
      brotli: true, // Also enable Brotli for even better compression
    },
  }
})