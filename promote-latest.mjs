import { execSync } from 'child_process'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import readline from 'readline'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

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
		const pkgJsonPath = path.join(__dirname, 'packages', pkg, 'package.json')
		const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'))
		const pkgName = pkgJson.name
		const pkgVersion = pkgJson.version

		console.log(`\n🏷️  Promoting ${pkgName}@${pkgVersion} to latest dist-tag...`)

		try {
			execSync(`npm dist-tag add ${pkgName}@${pkgVersion} latest${otpFlag}`, { stdio: 'inherit' })
			console.log(`✅ ${pkgName}@${pkgVersion} is now tagged as latest`)
		} catch (err) {
			console.error(`❌ Failed on ${pkgName}:`, err.message)
			process.exit(1)
		}
	}

	console.log('\n🎉 All packages promoted to latest!')
}

run()
