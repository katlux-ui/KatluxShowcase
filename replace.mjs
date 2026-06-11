import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const dir = '/home/cagatay/Desktop/projects/KatluxShowcase'

function walkDir(dirPath) {
	fs.readdirSync(dirPath).forEach(file => {
		const fullPath = path.join(dirPath, file)

		// Skip node_modules, .git, and build outputs
		if (fullPath.includes('node_modules') ||
			fullPath.includes('.git') ||
			fullPath.includes('/dist/') ||
			fullPath.includes('.nuxt') ||
			fullPath.includes('.output')) return;

		if (fs.statSync(fullPath).isDirectory()) {
			walkDir(fullPath)
		} else if (fullPath.endsWith('.ts') || fullPath.endsWith('.vue') || fullPath.endsWith('.pug') || fullPath.endsWith('.json')) {
			let content = fs.readFileSync(fullPath, 'utf8')
			let originalContent = content;

			// Replace IUI[A-Z] -> IK[A-Z]
			content = content.replace(/\bIUI([A-Z])/g, 'IK$1')

			// Replace useUI[A-Z] -> useK[A-Z]
			content = content.replace(/\buseUI([A-Z])/g, 'useK$1')

			// Replace _UI[A-Z] -> _K[A-Z]
			content = content.replace(/\b_UI([A-Z])/g, '_K$1')

			// Also replace UI presets -> Katlux presets in text? (In index.vue it said "Documentation for UI presets")
			content = content.replace(/\bUI presets\b/g, 'Katlux presets')

			if (content !== originalContent) {
				fs.writeFileSync(fullPath, content)
				console.log('Updated', fullPath)
			}
		}
	})
}

walkDir(dir)
console.log('Done replacing UI prefixes.')
