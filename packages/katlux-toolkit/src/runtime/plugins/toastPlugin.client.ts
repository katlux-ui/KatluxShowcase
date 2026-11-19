import { defineNuxtPlugin, onNuxtReady } from '#app'
import { createVNode, render } from 'vue'

export default defineNuxtPlugin((nuxtApp) => {
	if (typeof document === 'undefined') return

	onNuxtReady(async () => {
		if (!document.getElementById('katlux-toast-portal')) {
			const { default: KToastContainer } = await import('../components/KToastContainer/KToastContainer.global.vue')
			const portal = document.createElement('div')
			portal.id = 'katlux-toast-portal'
			document.body.appendChild(portal)

			const vnode = createVNode(KToastContainer)
			vnode.appContext = nuxtApp.vueApp._context
			render(vnode, portal)
		}
	})
})
