import { defineNuxtPlugin } from '#app'
import { clickOutside } from '../directives'

export default defineNuxtPlugin((nuxtApp) => {
	nuxtApp.vueApp.directive('click-outside', clickOutside)
}) 