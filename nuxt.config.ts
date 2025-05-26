// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-05-15',
  devtools: { enabled: true },
  modules: [
    '@nuxt/eslint',
    '@nuxt/fonts',
    '@nuxt/icon',
    '@nuxtjs/google-fonts',
  ],
  vite: {
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: `
          @use "@/components/UIToolkit/assets/scss/colors.scss" as *;
          @use "@/components/UIToolkit/assets/scss/variables.scss" as *;
          @use "@/components/UIToolkit/assets/scss/mixins.scss" as *;
          `,
        },
      },
    },
  },
})