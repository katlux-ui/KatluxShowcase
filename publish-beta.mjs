import { execSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Publish in dependency order
const packages = [
	'katlux-toolkit',
	'katlux-providers',
	'katlux-preset-modern',
	'katlux-block-ecommerce',
	'katlux-block-charts'
]

for (const pkg of packages) {
	const pkgDir = path.join(__dirname, 'packages', pkg)
	console.log(`\n📦 Publishing ${pkg}...`)

	try {
		// Bump prerelease version (e.g. 0.1.0-beta.3 → 0.1.0-beta.4)
		execSync('npm version prerelease --preid beta', { cwd: pkgDir, stdio: 'inherit' })

		// Publish with beta tag (prepublishOnly will run build automatically)
		execSync('npm publish --tag beta --access public', { cwd: pkgDir, stdio: 'inherit' })

		console.log(`✅ ${pkg} published successfully`)
	} catch (err) {
		console.error(`❌ Failed on ${pkg}:`, err.message)
		process.exit(1)
	}
}

console.log('\n🎉 All packages published!')
