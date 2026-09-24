import { defineNuxtPlugin, onNuxtReady } from '#app'
import { createVNode, render } from 'vue'
import KToastContainer from '../components/KToastContainer/KToastContainer.global.vue'

export default defineNuxtPlugin((nuxtApp) => {
	if (typeof document === 'undefined') return

	onNuxtReady(() => {
		if (!document.getElementById('katlux-toast-portal')) {
			const portal = document.createElement('div')
			portal.id = 'katlux-toast-portal'
			document.body.appendChild(portal)

			const vnode = createVNode(KToastContainer)
			vnode.appContext = nuxtApp.vueApp._context
			render(vnode, portal)
		}
	})
})
