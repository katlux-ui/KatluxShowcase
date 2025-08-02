import { clickOutside } from '~/components/UIToolkit/directives'

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.directive('click-outside', clickOutside)
}) 