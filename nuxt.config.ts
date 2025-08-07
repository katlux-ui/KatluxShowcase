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
    '~/components/UIToolkit/plugins/registerDirectives.client.ts',
  ],
  devtools: { enabled: true },
  modules: [
	'@nuxt/eslint',
	'@nuxt/fonts',
	'@nuxt/icon',
	'@nuxtjs/google-fonts',
  ],
  vite: {
    plugins: [svgLoader()],
	css: {
	  preprocessorOptions: {
		scss: {
		  additionalData: `
		  @use "@/components/UIToolkit/assets/scss/UIStyles/colors" as *;
		  @use "@/components/UIToolkit/assets/scss/UIStyles/variables" as *;
		  @use "@/components/UIToolkit/assets/scss/UIStyles/index" as *;
		  @use "@/components/UIToolkit/assets/scss/index" as *;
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