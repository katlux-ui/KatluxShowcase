export default defineEventHandler(async (event) => {
	// The file is bundled into the server via nitro.serverAssets in nuxt.config.ts.
	// useStorage('assets:ai-reference') resolves correctly in both dev and production.
	const content = await useStorage('assets:ai-reference').getItem('KATLUX_AI_REFERENCE.md')

	if (!content) {
		setResponseStatus(event, 404)
		setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
		return 'KATLUX_AI_REFERENCE.md not found.'
	}

	setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
	// Allow CDN/browser caching for 1 hour, stale-while-revalidate for 1 day
	setResponseHeader(event, 'Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400')

	return content
})
