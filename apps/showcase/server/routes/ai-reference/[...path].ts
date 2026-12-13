export default defineEventHandler(async (event) => {
	// Serves any individual Katlux AI skill or atomic specification file:
	//   /ai-reference/katlux-config                         → katlux-config/SKILL.md
	//   /ai-reference/katlux-components                     → katlux-components/SKILL.md
	//   /ai-reference/katlux-components/SKILL.md            → katlux-components/SKILL.md
	//   /ai-reference/katlux-components/components/KDatatable.md → katlux-components/components/KDatatable.md
	//   /ai-reference/katlux-providers/providers/ADataProvider.md → katlux-providers/providers/ADataProvider.md
	let reqPath = getRouterParam(event, 'path') || ''

	// Strip leading slashes
	reqPath = reqPath.replace(/^\/+/, '')

	if (!reqPath || reqPath === 'index') {
		return sendRedirect(event, '/ai-reference', 307)
	}

	const storage = useStorage('assets:ai-reference')

	// Known root skill shorthands that point directly to their SKILL.md
	const ROOT_SKILLS: Record<string, string> = {
		'katlux-config': 'katlux-config/SKILL.md',
		'katlux-components': 'katlux-components/SKILL.md',
		'katlux-providers': 'katlux-providers/SKILL.md',
		'katlux-presets': 'katlux-presets/SKILL.md',
		'katlux-tokens': 'katlux-tokens/SKILL.md',
	}

	// Resolve target file path in storage
	const targetKey = ROOT_SKILLS[reqPath] || reqPath

	// Try with slash notation first, then unstorage colon notation if needed
	let content = await storage.getItem<string>(targetKey)
	if (!content) {
		const colonKey = targetKey.replace(/\//g, ':')
		content = await storage.getItem<string>(colonKey)
	}

	if (!content) {
		setResponseStatus(event, 404)
		setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
		return `File not found: "${targetKey}" under .agents/skills.`
	}

	setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
	setResponseHeader(event, 'Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=60')
	return content
})
