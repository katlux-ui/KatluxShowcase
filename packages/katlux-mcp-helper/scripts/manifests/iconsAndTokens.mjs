import { readdirSync, readFileSync, writeFileSync, existsSync } from 'fs'
import { resolve, join, basename } from 'path'

/** Generate `icons.manifest.json` from default preset SVG assets. */
export function buildIconsManifest(rootDir, dataDir) {
	const svgDir = resolve(rootDir, 'packages/katlux-toolkit/src/runtime/presets/default/assets/svg')
	const iconFiles = existsSync(svgDir)
		? readdirSync(svgDir).filter(f => f.endsWith('.svg')).map(f => basename(f, '.svg')).sort()
		: []

	writeFileSync(
		join(dataDir, 'icons.manifest.json'),
		JSON.stringify(iconFiles, null, 2),
		'utf-8'
	)
	console.log(`  ✔ icons.manifest.json: ${iconFiles.length} SVG icons cataloged`)
}

/** Generate `tokens.manifest.json` from preset CSS variable declarations. */
export function buildTokensManifest(rootDir, dataDir) {
	const scssPath = resolve(rootDir, 'packages/katlux-preset-modern/src/runtime/assets/scss/css-variables.scss')
	const scssContent = existsSync(scssPath) ? readFileSync(scssPath, 'utf-8') : ''

	const tokenCategories = {
		color: { category: 'color', description: 'Primary, state, and neutral color scales', tokens: [] },
		surface: { category: 'surface', description: 'Backgrounds, surfaces, and card layers', tokens: [] },
		border: { category: 'border', description: 'Border colors and radii', tokens: [] },
		typography: { category: 'typography', description: 'Font families, weights, and text colors', tokens: [] },
		button: { category: 'button', description: 'Button backgrounds, borders, and states', tokens: [] },
		input: { category: 'input', description: 'Input surfaces, borders, and focus rings', tokens: [] },
		table: { category: 'table', description: 'Datatable headers, rows, alternating stripes, and selections', tokens: [] },
		other: { category: 'other', description: 'General layout and miscellaneous variables', tokens: [] }
	}

	const cssVarRegex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g
	let match
	while ((match = cssVarRegex.exec(scssContent)) !== null) {
		const name = match[1].trim()
		const value = match[2].trim()

		let category = 'other'
		if (name.includes('primary') || name.includes('color') || name.includes('success') || name.includes('danger') || name.includes('warning') || name.includes('info')) {
			category = 'color'
		} else if (name.includes('surface') || name.includes('bg') || name.includes('background')) {
			category = 'surface'
		} else if (name.includes('border') || name.includes('radius')) {
			category = 'border'
		} else if (name.includes('font') || name.includes('text') || name.includes('line-height')) {
			category = 'typography'
		} else if (name.includes('button')) {
			category = 'button'
		} else if (name.includes('input') || name.includes('checkbox') || name.includes('radio')) {
			category = 'input'
		} else if (name.includes('table')) {
			category = 'table'
		}

		tokenCategories[category].tokens.push({ name, value })
	}

	writeFileSync(
		join(dataDir, 'tokens.manifest.json'),
		JSON.stringify(Object.values(tokenCategories), null, 2),
		'utf-8'
	)
	const totalTokens = Object.values(tokenCategories).reduce((acc, c) => acc + c.tokens.length, 0)
	console.log(`  ✔ tokens.manifest.json: ${totalTokens} design tokens across ${Object.keys(tokenCategories).length} categories`)
}

