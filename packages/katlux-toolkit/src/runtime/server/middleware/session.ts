import { defineEventHandler, getCookie, setCookie } from 'h3'

export default defineEventHandler((event) => {
	let sessionId = getCookie(event, '_session_id')
	if (!sessionId) {
		sessionId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
			const r = (Math.random() * 16) | 0
			const v = c === 'x' ? r : (r & 0x3) | 0x8
			return v.toString(16)
		})
		try {
			setCookie(event, '_session_id', sessionId, {
				path: '/',
				maxAge: 365 * 24 * 60 * 60,
				sameSite: 'lax',
				httpOnly: false
			})
		} catch {
			// Ignore if response headers are already sent
		}
	}
	event.context.sessionId = sessionId
})
