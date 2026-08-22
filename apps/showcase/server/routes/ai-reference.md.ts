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
	// Cache at Cloudflare CDN edge for 5 minutes (s-maxage=300) to protect origin,
	// while keeping client browser cache short (max-age=60) for fast update propagation.
	setResponseHeader(event, 'Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=60')

	return content
})
