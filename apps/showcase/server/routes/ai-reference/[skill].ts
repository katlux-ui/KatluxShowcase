export default defineEventHandler(async (event) => {
	// Serves individual Katlux skill files:
	//   /ai-reference/katlux-config      → katlux-config/SKILL.md
	//   /ai-reference/katlux-components  → katlux-components/SKILL.md
	//   /ai-reference/katlux-providers   → katlux-providers/SKILL.md
	//   /ai-reference/katlux-presets     → katlux-presets/SKILL.md
	//   /ai-reference/katlux-tokens      → katlux-tokens/SKILL.md
	const skill = getRouterParam(event, 'skill')

	if (skill === 'index') {
		return sendRedirect(event, '/ai-reference', 307)
	}

	const SKILL_MAP: Record<string, string> = {
		'katlux-config': 'katlux-config/SKILL.md',
		'katlux-components': 'katlux-components/SKILL.md',
		'katlux-providers': 'katlux-providers/SKILL.md',
		'katlux-presets': 'katlux-presets/SKILL.md',
		'katlux-tokens': 'katlux-tokens/SKILL.md',
	}

	if (!skill || !SKILL_MAP[skill]) {
		setResponseStatus(event, 404)
		setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
		return `Unknown skill: "${skill}". Available: ${Object.keys(SKILL_MAP).join(', ')}`
	}

	const content = await useStorage('assets:ai-reference').getItem(SKILL_MAP[skill])

	if (!content) {
		setResponseStatus(event, 404)
		setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
		return `${SKILL_MAP[skill]} not found.`
	}

	setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
	setResponseHeader(event, 'Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=60')
	return content
})
