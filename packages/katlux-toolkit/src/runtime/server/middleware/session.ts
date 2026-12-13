import { defineEventHandler, getCookie, setCookie, type H3Event } from 'h3'
import { AsyncLocalStorage } from 'node:async_hooks'
import type { IKatluxEventGlobal } from '@katlux/toolkit/types'

const ssrEventStorage = new AsyncLocalStorage<H3Event>()
const globalEventStore = globalThis as unknown as IKatluxEventGlobal<H3Event>
if (typeof globalThis !== 'undefined' && !globalEventStore.__katlux_get_event) {
	globalEventStore.__katlux_get_event = () => ssrEventStorage.getStore()
}

export default defineEventHandler((event) => {
	ssrEventStorage.enterWith(event)
	const path = event.path || event.node?.req?.url || ''
	if (path.startsWith('/_nuxt') || path.startsWith('/__') || /\.(js|css|png|jpg|jpeg|svg|ico|woff2?|map)$/i.test(path)) {
		return
	}

	let sessionId = getCookie(event, '_session_id')
	if (!sessionId) {
		if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
			sessionId = crypto.randomUUID()
		} else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
			const bytes = new Uint8Array(16)
			crypto.getRandomValues(bytes)
			bytes[6] = (bytes[6] & 0x0f) | 0x40
			bytes[8] = (bytes[8] & 0x3f) | 0x80
			const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
			sessionId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
		} else {
			sessionId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
				const r = (Math.random() * 16) | 0
				const v = c === 'x' ? r : (r & 0x3) | 0x8
				return v.toString(16)
			})
		}
		try {
			setCookie(event, '_session_id', sessionId, {
				path: '/',
				maxAge: 365 * 24 * 60 * 60,
				sameSite: 'lax',
				httpOnly: true
			})
		} catch {
			// Ignore if response headers are already sent
		}
	}
	event.context.sessionId = sessionId
})
