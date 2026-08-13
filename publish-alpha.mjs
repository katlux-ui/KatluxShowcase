import { execSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import readline from 'readline'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Publish in dependency order
const packages = [
	'katlux-toolkit',
	'katlux-providers',
	'katlux-preset-modern',
	'katlux-preset-dark',
	'katlux-block-ecommerce',
	'katlux-block-charts'
]

const rl = readline.createInterface({
	input: process.stdin,
	output: process.stdout
})

const askOTP = () => new Promise((resolve) => {
	rl.question('🔑 Enter your npm 2FA OTP code (or press Enter to skip): ', (answer) => {
		resolve(answer.trim())
	})
})

async function run() {
	const otp = await askOTP()
	rl.close()

	const otpFlag = otp ? ` --otp=${otp}` : ''

	for (const pkg of packages) {
		const pkgDir = path.join(__dirname, 'packages', pkg)
		console.log(`\n📦 Publishing ${pkg}...`)

		try {
			// Bump prerelease version (e.g. 0.1.0-alpha.3 → 0.1.0-alpha.4)
			execSync('npm version prerelease --preid alpha', { cwd: pkgDir, stdio: 'inherit' })

			// Publish with alpha tag (prepublishOnly will run build automatically)
			execSync(`npm publish --tag alpha --access public${otpFlag}`, { cwd: pkgDir, stdio: 'inherit' })

			console.log(`✅ ${pkg} published successfully`)
		} catch (err) {
			console.error(`❌ Failed on ${pkg}:`, err.message)
			process.exit(1)
		}
	}

	console.log('\n🎉 All packages published!')
}

run()
