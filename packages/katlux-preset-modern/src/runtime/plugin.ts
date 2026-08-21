import { defineNuxtPlugin } from '#app'
// @ts-ignore: This is auto-exported by the toolkit Nuxt module in runtime
import { registerPresetComponents } from '#imports'

export default defineNuxtPlugin(() => {
	// 1. Gather all components in this preset package (Explicit imports prevent Vite node_modules ignore bugs)
	const loaders = {
		'./components/KBulkActions/KBulkActions.vue': () => import('./components/KBulkActions/KBulkActions.vue'),
		'./components/KButton/KButton.vue': () => import('./components/KButton/KButton.vue'),
		'./components/KCheckbox/KCheckbox.vue': () => import('./components/KCheckbox/KCheckbox.vue'),
		'./components/KDatatable/KDatatable.vue': () => import('./components/KDatatable/KDatatable.vue'),
		'./components/KMaskTextbox/KMaskTextbox.vue': () => import('./components/KMaskTextbox/KMaskTextbox.vue'),
		'./components/KPagination/KPagination.vue': () => import('./components/KPagination/KPagination.vue'),
		'./components/KRadiobox/KRadiobox.vue': () => import('./components/KRadiobox/KRadiobox.vue'),
		'./components/KRangeSlider/KRangeSlider.vue': () => import('./components/KRangeSlider/KRangeSlider.vue'),
		'./components/KSlider/KSlider.vue': () => import('./components/KSlider/KSlider.vue'),
		'./components/KTextarea/KTextarea.vue': () => import('./components/KTextarea/KTextarea.vue'),
		'./components/KTextbox/KTextbox.vue': () => import('./components/KTextbox/KTextbox.vue')
	}

	// 2. Register them to the common global toolkit registry
	if (typeof registerPresetComponents === 'function') {
		registerPresetComponents('modern', loaders)
	} else {
		console.warn('Katlux preset-modern: registerPresetComponents not found in imports. Ensure @katlux/toolkit is installed and loaded.')
	}
})
