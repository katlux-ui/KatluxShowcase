#!/usr/bin/env node
import fs from 'fs'
import path from 'path'
import readline from 'readline'
import { execSync } from 'child_process'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const packagesDir = path.join(__dirname, 'packages')

function getCliOption(name) {
	for (let i = 0; i < process.argv.length; i++) {
		const arg = process.argv[i]
		if (arg === `--${name}` && i + 1 < process.argv.length) {
			return process.argv[i + 1]
		}
		if (arg.startsWith(`--${name}=`)) {
			return arg.slice(name.length + 3)
		}
	}
	return null
}

const isDryRun = process.argv.includes('--dry-run')
const isSyncTags = process.argv.includes('--sync-tags')
const targetPkgArg = getCliOption('package') || getCliOption('pkg')
const atomicTagArg = getCliOption('tag')

// ANSI styles
const c = {
	reset: '\x1b[0m',
	bold: '\x1b[1m',
	dim: '\x1b[2m',
	green: '\x1b[32m',
	cyan: '\x1b[36m',
	yellow: '\x1b[33m',
	red: '\x1b[31m',
	magenta: '\x1b[35m'
}

/**
 * Scan all subdirectories in packages/ that contain package.json
 */
function getPackages() {
	if (!fs.existsSync(packagesDir)) return []
	const dirs = fs.readdirSync(packagesDir, { withFileTypes: true })
		.filter(d => d.isDirectory())
		.map(d => d.name)

	const pkgs = []
	for (const folder of dirs) {
		const pkgJsonPath = path.join(packagesDir, folder, 'package.json')
		if (fs.existsSync(pkgJsonPath)) {
			try {
				const json = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'))
				pkgs.push({
					folder,
					dir: path.join(packagesDir, folder),
					jsonPath: pkgJsonPath,
					name: json.name || folder,
					version: json.version || '0.0.0',
					private: !!json.private
				})
			} catch (e) {
				console.warn(`${c.yellow}⚠️ Warning: Failed to parse ${pkgJsonPath}${c.reset}`)
			}
		}
	}
	return pkgs.filter(p => !p.private)
}

/**
 * Parse version string into channel and components
 * e.g. "0.1.1-alpha.101" -> { base: "0.1.1", channel: "alpha", num: 101 }
 * e.g. "1.2.0" -> { base: "1.2.0", channel: "latest", num: null }
 */
function parseVersion(version) {
	const prereleaseMatch = version.match(/^(\d+\.\d+\.\d+)-([a-zA-Z]+)(?:\.(\d+))?$/)
	if (prereleaseMatch) {
		return {
			base: prereleaseMatch[1],
			channel: prereleaseMatch[2],
			num: prereleaseMatch[3] !== undefined ? parseInt(prereleaseMatch[3], 10) : 0
		}
	}
	const semverMatch = version.match(/^(\d+)\.(\d+)\.(\d+)$/)
	if (semverMatch) {
		return {
			base: version,
			channel: 'latest',
			num: null
		}
	}
	return { base: version, channel: 'latest', num: null }
}

/**
 * Suggest next version based on current version and desired channel
 */
function suggestNextVersion(currentVersion, targetChannel) {
	const parsed = parseVersion(currentVersion)

	// If staying in the same channel
	if (parsed.channel === targetChannel) {
		if (targetChannel === 'latest') {
			const parts = parsed.base.split('.').map(Number)
			parts[2] += 1 // increment patch
			return parts.join('.')
		}
		const nextNum = (parsed.num !== null ? parsed.num : 0) + 1
		return `${parsed.base}-${targetChannel}.${nextNum}`
	}

	// If transitioning to a new prerelease channel (e.g. alpha -> beta)
	if (targetChannel !== 'latest') {
		return `${parsed.base}-${targetChannel}.0`
	}

	// If transitioning from prerelease to latest
	return parsed.base
}

function createPrompt() {
	if (process.stdin.isPaused()) {
		process.stdin.resume()
	}
	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout,
		terminal: process.stdin.isTTY
	})
	const it = rl[Symbol.asyncIterator]()

	const ask = async (query) => {
		process.stdout.write(query)
		const next = await it.next()
		if (next.done) return ''
		return next.value.trim()
	}
	const close = () => rl.close()
	return { ask, close }
}

const ALLOWED_CHANNELS = ['alpha', 'beta', 'rc', 'latest']
const skipPreflight = process.argv.includes('--skip-preflight')

function sortPackagesTopologically(plan) {
	const priority = {
		'@katlux/providers': 1,
		'@katlux/toolkit': 2
	}
	return [...plan].sort((a, b) => {
		const prioA = priority[a.name] || 99
		const prioB = priority[b.name] || 99
		return prioA - prioB
	})
}

function runPreflight() {
	if (skipPreflight) {
		console.log(`${c.yellow}⚠️ Skipping pre-flight checks (--skip-preflight).${c.reset}\n`)
		return
	}
	console.log(`${c.bold}🔍 Running pre-flight checks (tests & builds)...${c.reset}`)
	try {
		console.log(`   Running vitest test suite...`)
		execSync('npm run test', { stdio: 'inherit' })
		console.log(`   Building all packages...`)
		execSync('npm run build:packages', { stdio: 'inherit' })
		console.log(`${c.green}✅ Pre-flight checks passed successfully!${c.reset}\n`)
	} catch (e) {
		console.error(`${c.red}❌ Pre-flight checks failed. Release aborted.${c.reset}`)
		process.exit(1)
	}
}

async function runSyncTags(pkgs) {
	console.log(`\n${c.bold}${c.cyan}🏷️  Katlux Dist-Tag Synchronizer${c.reset}\n`)
	console.log(`Fetching dist-tags from npm registry for ${pkgs.length} packages...\n`)

	const tagSummary = []
	for (const pkg of pkgs) {
		try {
			const raw = execSync(`npm view ${pkg.name} dist-tags --json`, { encoding: 'utf-8' })
			const tags = JSON.parse(raw)
			tagSummary.push({ name: pkg.name, localVersion: pkg.version, tags })
		} catch (e) {
			tagSummary.push({ name: pkg.name, localVersion: pkg.version, tags: null })
		}
	}

	console.log(`─────────────────────────────────────────────────────────────────────────────`)
	console.log(`${'Package'.padEnd(28)} ${'Local'.padEnd(16)} ${'latest Tag'.padEnd(16)} ${'alpha Tag'}`)
	console.log(`─────────────────────────────────────────────────────────────────────────────`)
	for (const item of tagSummary) {
		const latestTag = item.tags?.latest || 'none'
		const alphaTag = item.tags?.alpha || 'none'
		console.log(
			`${c.bold}${item.name.padEnd(28)}${c.reset} ${item.localVersion.padEnd(16)} ${c.green}${latestTag.padEnd(16)}${c.reset} ${c.cyan}${alphaTag}${c.reset}`
		)
	}
	console.log(`─────────────────────────────────────────────────────────────────────────────\n`)

	let targetTag = atomicTagArg ? atomicTagArg.toLowerCase() : null
	let otpFlag = ''

	if (!targetTag) {
		const prompt = createPrompt()
		const action = await prompt.ask(`${c.bold}Sync an npm dist-tag across packages? (Enter tag name, e.g. 'latest', or 'q' to quit): ${c.reset}`)
		if (!action || action.toLowerCase() === 'q') {
			prompt.close()
			return
		}

		targetTag = action.trim().toLowerCase()
		const otpAnswer = await prompt.ask(`🔑 Enter npm 2FA OTP code (if required, or press Enter to skip): `)
		prompt.close()
		otpFlag = otpAnswer ? ` --otp=${otpAnswer}` : ''
	}

	const packagesToSync = targetPkgArg
		? tagSummary.filter(item => item.name === targetPkgArg || item.name.includes(targetPkgArg))
		: tagSummary

	for (const item of packagesToSync) {
		const targetVer = item.localVersion
		console.log(`Setting dist-tag '${targetTag}' on ${item.name}@${targetVer}...`)
		try {
			execSync(`npm dist-tag add ${item.name}@${targetVer} ${targetTag}${otpFlag}`, { stdio: 'inherit' })
			console.log(`   ✅ ${c.green}Updated ${item.name} dist-tag '${targetTag}' -> ${targetVer}${c.reset}`)
		} catch (err) {
			console.error(`   ${c.red}❌ Failed to update ${item.name}:${c.reset}`, err.message)
		}
	}
	console.log(`\n${c.green}✅ Dist-tag synchronization complete!${c.reset}\n`)
}

async function main() {
	console.log(`\n${c.bold}${c.cyan}📦 Katlux Monorepo Release Tool${c.reset}${isDryRun ? ` ${c.yellow}(DRY-RUN MODE)${c.reset}` : ''}\n`)

	const pkgs = getPackages()
	if (pkgs.length === 0) {
		console.error(`${c.red}No publishable packages found in packages/ directory.${c.reset}`)
		process.exit(1)
	}

	if (isSyncTags) {
		await runSyncTags(pkgs)
		return
	}

	const prompt = createPrompt()

	let selectedPkgs = []
	if (targetPkgArg) {
		const query = targetPkgArg.trim().toLowerCase()
		selectedPkgs = pkgs.filter(p =>
			p.name.toLowerCase() === query ||
			p.folder.toLowerCase() === query ||
			p.name.toLowerCase().includes(query)
		)
		if (selectedPkgs.length === 0) {
			console.error(`${c.red}No package found matching '${targetPkgArg}'.${c.reset}`)
			process.exit(1)
		}
		console.log(`🎯 Targeting package(s): ${c.bold}${selectedPkgs.map(p => p.name).join(', ')}${c.reset}\n`)
	} else {
		console.log(`${c.bold}Available Packages:${c.reset}`)
		pkgs.forEach((p, idx) => {
			const parsed = parseVersion(p.version)
			const tagBadge = parsed.channel === 'latest' ? `${c.green}[latest]${c.reset}` : `${c.magenta}[${parsed.channel}]${c.reset}`
			console.log(`  ${c.cyan}${idx + 1}${c.reset}) ${c.bold}${p.name}${c.reset} ${c.dim}(current: ${p.version})${c.reset} ${tagBadge}`)
		})

		console.log(`  ${c.cyan}a${c.reset}) ${c.bold}Select ALL packages${c.reset}`)

		const selection = await prompt.ask(`\n${c.bold}Select package(s) to publish (e.g. 1,3 or 1-4 or 'a' for all): ${c.reset}`)

		const sel = selection.trim().toLowerCase()
		if (sel === 'a' || sel === 'all' || sel === '*') {
			selectedPkgs = [...pkgs]
		} else if (sel) {
			const indices = new Set()
			const parts = sel.split(/[\s,]+/)
			for (const part of parts) {
				if (part.includes('-')) {
					const [start, end] = part.split('-').map(n => parseInt(n, 10))
					if (!isNaN(start) && !isNaN(end)) {
						for (let i = start; i <= end; i++) {
							if (i >= 1 && i <= pkgs.length) indices.add(i - 1)
						}
					}
				} else {
					const idx = parseInt(part, 10)
					if (!isNaN(idx) && idx >= 1 && idx <= pkgs.length) {
						indices.add(idx - 1)
					}
				}
			}
			selectedPkgs = Array.from(indices).map(i => pkgs[i])
		}
	}

	if (selectedPkgs.length === 0) {
		console.log(`${c.yellow}No packages selected. Exiting.${c.reset}`)
		prompt.close()
		return
	}

	console.log(`\n${c.bold}Configuring release for ${selectedPkgs.length} package(s):${c.reset}\n`)

	let releasePlan = []

	for (const pkg of selectedPkgs) {
		const parsed = parseVersion(pkg.version)
		console.log(`─────────────────────────────────────────────────────`)
		console.log(`📦 ${c.bold}${pkg.name}${c.reset} ${c.dim}(current: ${pkg.version})${c.reset}`)

		// 1. Channel / Dist-tag with validation
		const defaultChannel = parsed.channel
		let targetChannel = defaultChannel
		if (atomicTagArg && ALLOWED_CHANNELS.includes(atomicTagArg.toLowerCase())) {
			targetChannel = atomicTagArg.toLowerCase()
			console.log(`   Channel / npm dist-tag set via --tag flag: ${c.green}${targetChannel}${c.reset}`)
		} else {
			while (true) {
				const channelAnswer = await prompt.ask(
					`   Channel / npm dist-tag [${c.cyan}alpha${c.reset}|${c.cyan}beta${c.reset}|${c.cyan}rc${c.reset}|${c.cyan}latest${c.reset}] (default: ${c.green}${defaultChannel}${c.reset}): `
				)
				const chosen = channelAnswer.trim().toLowerCase() || defaultChannel
				if (ALLOWED_CHANNELS.includes(chosen)) {
					targetChannel = chosen
					break
				}
				console.log(`   ${c.red}Invalid channel '${chosen}'. Must be one of: ${ALLOWED_CHANNELS.join(', ')}${c.reset}`)
			}
		}

		// 2. Target Version
		const suggestedVersion = suggestNextVersion(pkg.version, targetChannel)
		const versionAnswer = await prompt.ask(
			`   New version (default: ${c.green}${suggestedVersion}${c.reset}): `
		)
		const targetVersion = versionAnswer || suggestedVersion

		releasePlan.push({
			...pkg,
			currentVersion: pkg.version,
			targetVersion,
			targetChannel
		})
	}

	// Sort topologically: @katlux/providers -> @katlux/toolkit -> others
	releasePlan = sortPackagesTopologically(releasePlan)

	// Review release plan
	console.log(`\n${c.bold}📋 Release Plan Summary (Topologically Sorted):${c.reset}`)
	console.log(`─────────────────────────────────────────────────────────────────────────────`)
	console.log(
		`${'Package'.padEnd(30)} ${'Current'.padEnd(18)} ${'Next'.padEnd(18)} ${'Tag'}`
	)
	console.log(`─────────────────────────────────────────────────────────────────────────────`)
	for (const item of releasePlan) {
		console.log(
			`${c.bold}${item.name.padEnd(30)}${c.reset} ${item.currentVersion.padEnd(18)} ${c.green}${item.targetVersion.padEnd(18)}${c.reset} ${c.cyan}${item.targetChannel}${c.reset}`
		)
	}
	console.log(`─────────────────────────────────────────────────────────────────────────────\n`)

	const confirm = await prompt.ask(`${c.bold}Proceed with release? (Y/n): ${c.reset}`)
	prompt.close()

	if (confirm.toLowerCase() === 'n' || confirm.toLowerCase() === 'no') {
		console.log(`${c.yellow}Release cancelled.${c.reset}`)
		return
	}

	// Pre-flight validation gate runs BEFORE OTP prompt
	if (!isDryRun) {
		runPreflight()
	}

	let otpFlag = ''
	if (!isDryRun) {
		console.log(`\n${c.green}✅ Pre-flight checks passed!${c.reset}`)
		const otpPrompt = createPrompt()
		const otp = await otpPrompt.ask(`🔑 Enter your npm 2FA OTP code (or press Enter to skip): `)
		otpPrompt.close()
		otpFlag = otp ? ` --otp=${otp}` : ''
	}

	const toolkitItem = releasePlan.find(p => p.name === '@katlux/toolkit')
	const providersItem = releasePlan.find(p => p.name === '@katlux/providers')

/**
 * Update version strings in skill documentation files (.agents/skills/)
 */
function syncSkillDocs(releasePlan, dryRun = false) {
	const skillsDir = path.join(__dirname, '.agents', 'skills')
	if (!fs.existsSync(skillsDir)) return

	const targetFiles = [
		path.join(skillsDir, 'katlux-config', 'SKILL.md')
	]

	for (const file of targetFiles) {
		if (!fs.existsSync(file)) continue
		let content = fs.readFileSync(file, 'utf-8')
		let updated = false

		for (const item of releasePlan) {
			const escapedName = item.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
			const regex = new RegExp(`(\\|\\s*\`${escapedName}\`\\s*\\|\\s*\`)[^\`]+(\`\\s*\\|)`, 'g')
			if (regex.test(content)) {
				content = content.replace(regex, `$1${item.targetVersion}$2`)
				updated = true
			}
		}

		if (updated) {
			const relPath = path.relative(__dirname, file)
			if (dryRun) {
				console.log(`   ${c.dim}[dry-run] Sync skill doc versions in ${relPath}${c.reset}`)
			} else {
				fs.writeFileSync(file, content, 'utf-8')
				console.log(`   ${c.green}✅ Synced skill doc versions in ${relPath}${c.reset}`)
			}
		}
	}

	const aiInitFile = path.join(__dirname, 'packages/katlux-toolkit/bin/ai-init.mjs')
	if (fs.existsSync(aiInitFile)) {
		let aiInitContent = fs.readFileSync(aiInitFile, 'utf-8')
		let aiInitUpdated = false
		for (const item of releasePlan) {
			if (item.name === '@katlux/toolkit') {
				const regex = /(let toolkitVersion = ')[^']+(')/
				if (regex.test(aiInitContent)) {
					aiInitContent = aiInitContent.replace(regex, `$1${item.targetVersion}$2`)
					aiInitUpdated = true
				}
			} else if (item.name === '@katlux/mcp') {
				const regex = /(let mcpVersion = ')[^']+(')/
				if (regex.test(aiInitContent)) {
					aiInitContent = aiInitContent.replace(regex, `$1${item.targetVersion}$2`)
					aiInitUpdated = true
				}
			}
		}
		if (aiInitUpdated) {
			const relPath = path.relative(__dirname, aiInitFile)
			if (dryRun) {
				console.log(`   ${c.dim}[dry-run] Sync fallback versions in ${relPath}${c.reset}`)
			} else {
				fs.writeFileSync(aiInitFile, aiInitContent, 'utf-8')
				console.log(`   ${c.green}✅ Synced fallback versions in ${relPath}${c.reset}`)
			}
		}
	}
}

	// Execute release plan
	for (const item of releasePlan) {
		console.log(`\n🚀 Processing ${c.bold}${item.name}${c.reset} → ${c.green}${item.targetVersion}${c.reset} (${item.targetChannel})...`)

		const mcpItem = releasePlan.find(p => p.name === '@katlux/mcp')

		if (isDryRun) {
			console.log(`   ${c.dim}[dry-run] Update ${item.jsonPath} version to ${item.targetVersion}${c.reset}`)
			if (toolkitItem && item.name !== '@katlux/toolkit') {
				console.log(`   ${c.dim}[dry-run] Sync dependency @katlux/toolkit to ^${toolkitItem.targetVersion}${c.reset}`)
			}
			if (mcpItem && item.name === '@katlux/toolkit') {
				console.log(`   ${c.dim}[dry-run] Sync katlux.mcpVersion in @katlux/toolkit to ${mcpItem.targetVersion}${c.reset}`)
			}
			console.log(`   ${c.dim}[dry-run] cd ${item.dir} && npm publish --tag ${item.targetChannel} --access public${c.reset}`)
			console.log(`   ✅ ${item.name} simulated successfully`)
			continue
		}

		try {
			// Update package.json version
			const pkgJson = JSON.parse(fs.readFileSync(item.jsonPath, 'utf-8'))
			pkgJson.version = item.targetVersion

			// Sync internal dependencies
			if (toolkitItem && item.name !== '@katlux/toolkit' && pkgJson.dependencies?.['@katlux/toolkit']) {
				if (pkgJson.dependencies['@katlux/toolkit'] === '*' || pkgJson.dependencies['@katlux/toolkit'].startsWith('^')) {
					pkgJson.dependencies['@katlux/toolkit'] = `^${toolkitItem.targetVersion}`
				}
			}
			if (providersItem && pkgJson.dependencies?.['@katlux/providers']) {
				if (pkgJson.dependencies['@katlux/providers'] === '*' || pkgJson.dependencies['@katlux/providers'].startsWith('^')) {
					pkgJson.dependencies['@katlux/providers'] = `^${providersItem.targetVersion}`
				}
			}
			if (mcpItem && item.name === '@katlux/toolkit') {
				pkgJson.katlux = pkgJson.katlux || {}
				pkgJson.katlux.mcpVersion = mcpItem.targetVersion
			}

			fs.writeFileSync(item.jsonPath, JSON.stringify(pkgJson, null, '\t') + '\n')

			// Publish package with retry & OTP handling
			let published = false
			let attempt = 0
			const maxAttempts = 3
			while (!published && attempt < maxAttempts) {
				attempt++
				try {
					console.log(`   Publishing to npm with tag '${item.targetChannel}'...`)
					execSync(`npm publish --tag ${item.targetChannel} --access public${otpFlag}`, {
						cwd: item.dir,
						stdio: 'inherit'
					})
					published = true
					console.log(`   ✅ ${c.green}${item.name}@${item.targetVersion} published successfully!${c.reset}`)
				} catch (err) {
					console.error(`   ${c.red}❌ Publish failed on ${item.name} (attempt ${attempt}/${maxAttempts}):${c.reset}`, err.message)
					if (attempt < maxAttempts) {
						const retryPrompt = createPrompt()
						const retryAnswer = await retryPrompt.ask(`   🔑 Enter new 2FA OTP code to retry ${item.name} (or 's' to skip, 'a' to abort): `)
						retryPrompt.close()
						const ans = retryAnswer.trim()
						if (ans.toLowerCase() === 'a' || ans.toLowerCase() === 'abort') {
							console.error(`${c.yellow}Aborting subsequent package releases. Review package state.${c.reset}`)
							process.exit(1)
						}
						if (ans.toLowerCase() === 's' || ans.toLowerCase() === 'skip') {
							console.warn(`   ${c.yellow}⚠️ Skipping ${item.name}...${c.reset}`)
							break
						}
						if (ans) {
							otpFlag = ` --otp=${ans}`
						}
					} else {
						console.error(`\n${c.red}❌ Max publish retries reached for ${item.name}.${c.reset}`)
						console.error(`${c.yellow}💡 Recovery guidance:${c.reset}`)
						console.error(`   If publish succeeded on npm but tag assignment failed, run:`)
						console.error(`     npm dist-tag add ${item.name}@${item.targetVersion} ${item.targetChannel}`)
						console.error(`   To resume with remaining packages, re-run: node publish.mjs`)
						process.exit(1)
					}
				}
			}
		} catch (err) {
			console.error(`   ${c.red}❌ Error preparing ${item.name}:${c.reset}`, err.message)
			process.exit(1)
		}
	}

	// Sync skill documentation versions automatically
	syncSkillDocs(releasePlan, isDryRun)

	console.log(`\n${c.bold}${c.green}🎉 Release process finished successfully!${c.reset}\n`)
}

main().catch(err => {
	console.error(`${c.red}Fatal release error:${c.reset}`, err)
	process.exit(1)
})
