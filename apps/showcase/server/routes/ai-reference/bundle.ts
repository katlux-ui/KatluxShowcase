export default defineEventHandler(async (event) => {
	// Serves the full Katlux AI skills bundle as a single JSON object.
	// Used by `katlux-add-ref` to download all modular skills and fragmented atomic
	// component/provider specifications in a single fast HTTP request.

	const storage = useStorage('assets:ai-reference')
	const rawKeys = await storage.getKeys()

	const files: Record<string, string> = {}

	for (const rawKey of rawKeys) {
		// Ignore deprecated legacy monolithic document and non-markdown files
		if (rawKey === 'KATLUX_AI_REFERENCE.md' || rawKey.endsWith('.DS_Store') || !rawKey.endsWith('.md')) {
			continue
		}

		// Normalize unstorage colon notation to standard directory path
		// e.g. "katlux-components:components:KDatatable.md" -> "katlux-components/components/KDatatable.md"
		const relativePath = rawKey.replace(/:/g, '/')

		const content = await storage.getItem<string>(rawKey)
		if (content) {
			files[relativePath] = content
		}
	}

	setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8')
	setResponseHeader(event, 'Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=60')

	return {
		version: '1.0.0',
		totalFiles: Object.keys(files).length,
		files,
	}
})
