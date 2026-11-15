#!/usr/bin/env node
import fs from 'fs'
import path from 'path'
import readline from 'readline'
import { execSync } from 'child_process'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const packagesDir = path.join(__dirname, 'packages')

export function getCliOption(name) {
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

export function hasCliFlag(...names) {
	return names.some(name => {
		if (name.startsWith('-')) {
			return process.argv.includes(name)
		}
		return process.argv.includes(`--${name}`) || process.argv.includes(name)
	})
}

export const isDryRun = hasCliFlag('dry-run')
export const isSyncTags = hasCliFlag('sync-tags', 'dist-tag', 'dist-tags', 'sync-tags')
export const isYes = hasCliFlag('yes', '-y')
export const isAll = hasCliFlag('all')
export const forceLatest = hasCliFlag('force-latest', 'force')
export const targetPkgArg = getCliOption('package') || getCliOption('pkg')
export const atomicTagArg = getCliOption('tag') || getCliOption('channel')
export const explicitVersionArg = getCliOption('version') || getCliOption('ver')
export const explicitOtpArg = getCliOption('otp')
export const skipPreflight = hasCliFlag('skip-preflight')
export const skipChangelog = hasCliFlag('skip-changelog')
export const updateChangelog = hasCliFlag('update-changelog', 'changelog')

// ANSI styles
export const c = {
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
export function getPackages(customDir = packagesDir) {
	if (!fs.existsSync(customDir)) return []
	const dirs = fs.readdirSync(customDir, { withFileTypes: true })
		.filter(d => d.isDirectory())
		.map(d => d.name)

	const pkgs = []
	for (const folder of dirs) {
		const pkgJsonPath = path.join(customDir, folder, 'package.json')
		if (fs.existsSync(pkgJsonPath)) {
			try {
				const json = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'))
				pkgs.push({
					folder,
					dir: path.join(customDir, folder),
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
export function parseVersion(version) {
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
 * Determine whether a semver string contains a pre-release identifier (e.g. -alpha.1, -beta.0, -rc.1)
 */
export function isPrereleaseVersion(version) {
	if (!version || typeof version !== 'string') return false
	return /^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/.test(version.trim())
}

/**
 * Suggest next version based on current version and desired channel
 */
export function suggestNextVersion(currentVersion, targetChannel) {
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

export function createPrompt() {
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

export const ALLOWED_CHANNELS = ['alpha', 'beta', 'rc', 'latest']

/**
 * Sort packages topologically so core dependencies are built and released first:
 * @katlux/providers -> @katlux/toolkit -> presets and blocks -> @katlux/mcp
 */
export function sortPackagesTopologically(plan) {
	const priority = {
		'@katlux/providers': 1,
		'@katlux/toolkit': 2,
		'@katlux/preset-modern': 10,
		'@katlux/preset-dark': 11,
		'@katlux/block-ecommerce': 20,
		'@katlux/block-charts': 21,
		'@katlux/mcp': 30
	}
	return [...plan].sort((a, b) => {
		const prioA = priority[a.name] || 99
		const prioB = priority[b.name] || 99
		return prioA - prioB
	})
}

/**
 * Takes an in-memory snapshot of each package's package.json content
 * @param {Array<{ jsonPath: string }>} pkgs
 * @returns {Map<string, string>}
 */
export function snapshotPackageJsons(pkgs) {
	const snapshots = new Map()
	for (const pkg of pkgs) {
		if (fs.existsSync(pkg.jsonPath)) {
			snapshots.set(pkg.jsonPath, fs.readFileSync(pkg.jsonPath, 'utf-8'))
		}
	}
	return snapshots
}

/**
 * Restores original package.json contents for any package that was not successfully published.
 * @param {Array<{ jsonPath: string, name: string }>} pkgs
 * @param {Set<string>} publishedPackageNames
 * @param {Map<string, string>} snapshots
 * @returns {Array<string>} list of package names that were restored
 */
export function restoreUnpublishedPackages(pkgs, publishedPackageNames, snapshots) {
	const restored = []
	for (const pkg of pkgs) {
		if (!publishedPackageNames.has(pkg.name)) {
			const originalContent = snapshots.get(pkg.jsonPath)
			if (originalContent !== undefined && fs.existsSync(pkg.jsonPath)) {
				const currentContent = fs.readFileSync(pkg.jsonPath, 'utf-8')
				if (currentContent !== originalContent) {
					fs.writeFileSync(pkg.jsonPath, originalContent, 'utf-8')
					restored.push(pkg.name)
				}
			}
		}
	}
	return restored
}

/**
 * Format a summary table showing release or dist-tag results
 */
export function formatSummaryTable(results, { title = 'Release Execution Summary', isDryRun = false } = {}) {
	const lines = []
	const prefix = isDryRun ? '[DRY-RUN] ' : ''
	lines.push(`\n${c.bold}📋 ${prefix}${title}:${c.reset}`)
	lines.push(`─────────────────────────────────────────────────────────────────────────────────────────────`)
	lines.push(
		`${'Package'.padEnd(28)} ${'Version'.padEnd(18)} ${'Dist-Tag'.padEnd(12)} ${'Status'.padEnd(14)} ${'Details'}`
	)
	lines.push(`─────────────────────────────────────────────────────────────────────────────────────────────`)

	let publishedCount = 0
	let skippedCount = 0
	let revertedCount = 0
	let failedCount = 0

	for (const item of results) {
		let statusStr = item.status
		if (item.status === 'published' || item.status === 'simulated' || item.status === 'updated') {
			statusStr = `${c.green}${item.status}${c.reset}`
			publishedCount++
		} else if (item.status === 'skipped') {
			statusStr = `${c.yellow}${item.status}${c.reset}`
			skippedCount++
		} else if (item.status === 'failed') {
			statusStr = `${c.red}${item.status}${c.reset}`
			failedCount++
		} else if (item.status === 'reverted') {
			statusStr = `${c.magenta}${item.status}${c.reset}`
			revertedCount++
		}

		const verStr = item.targetVersion || item.localVersion || '-'
		const tagStr = item.targetChannel || item.tag || '-'
		const detailsStr = item.details || ''

		lines.push(
			`${c.bold}${item.name.padEnd(28)}${c.reset} ${verStr.padEnd(18)} ${tagStr.padEnd(12)} ${statusStr.padEnd(14 + (statusStr.length - item.status.length))} ${detailsStr}`
		)
	}

	lines.push(`─────────────────────────────────────────────────────────────────────────────────────────────`)
	const summaryStats = []
	if (publishedCount > 0) summaryStats.push(`${c.green}${publishedCount} ${isDryRun ? 'Simulated' : (title.includes('Dist-Tag') ? 'Updated' : 'Published')}${c.reset}`)
	if (skippedCount > 0) summaryStats.push(`${c.yellow}${skippedCount} Skipped${c.reset}`)
	if (revertedCount > 0) summaryStats.push(`${c.magenta}${revertedCount} Reverted${c.reset}`)
	if (failedCount > 0) summaryStats.push(`${c.red}${failedCount} Failed${c.reset}`)
	lines.push(`Summary: ${summaryStats.join(', ') || '0 items'}\n`)

	return lines.join('\n')
}

export const CORE_PACKAGES = new Set(['@katlux/providers', '@katlux/toolkit'])

/**
 * Checks whether a package depends on a given upstream package name,
 * inspecting its package.json dependencies/peerDependencies plus workspace core rules.
 */
export function isDependentOnPackage(pkg, upstreamName, pkgJson = null) {
	if (pkg.name === upstreamName) return false
	if (pkgJson) {
		if (pkgJson.dependencies?.[upstreamName] || pkgJson.peerDependencies?.[upstreamName]) {
			return true
		}
	}
	if (upstreamName === '@katlux/providers') {
		return (
			pkg.name === '@katlux/toolkit' ||
			pkg.name.startsWith('@katlux/preset-') ||
			pkg.name.startsWith('@katlux/block-')
		)
	}
	if (upstreamName === '@katlux/toolkit') {
		return (
			pkg.name.startsWith('@katlux/preset-') ||
			pkg.name.startsWith('@katlux/block-')
		)
	}
	return false
}

/**
 * Returns the name of the first unavailable upstream package that blocks `pkg`, or null.
 */
export function findBlockedUpstream(pkg, unavailablePackages) {
	if (!unavailablePackages || unavailablePackages.size === 0) return null
	let pkgJson = null
	if (pkg.jsonPath && fs.existsSync(pkg.jsonPath)) {
		try {
			pkgJson = JSON.parse(fs.readFileSync(pkg.jsonPath, 'utf-8'))
		} catch {
			pkgJson = null
		}
	}
	for (const upstream of unavailablePackages) {
		if (isDependentOnPackage(pkg, upstream, pkgJson)) {
			return upstream
		}
	}
	return null
}

/**
 * Apply target versions and internal workspace dependency updates to all package.json files
 * in the release plan prior to building so build artifacts (e.g. dist/module.json) embed
 * the new target version.
 */
export function applyReleasePlanToPackageJsons(releasePlan, { isDryRun = false } = {}) {
	const toolkitItem = releasePlan.find(p => p.name === '@katlux/toolkit')
	const providersItem = releasePlan.find(p => p.name === '@katlux/providers')
	const mcpItem = releasePlan.find(p => p.name === '@katlux/mcp')

	for (const item of releasePlan) {
		if (isDryRun) {
			console.log(`   ${c.dim}[dry-run] Pre-bump ${item.jsonPath} version to ${item.targetVersion}${c.reset}`)
			continue
		}
		const pkgJson = JSON.parse(fs.readFileSync(item.jsonPath, 'utf-8'))
		pkgJson.version = item.targetVersion

		// Sync internal dependencies
		if (toolkitItem && item.name !== '@katlux/toolkit' && pkgJson.dependencies?.['@katlux/toolkit']) {
			if (pkgJson.dependencies['@katlux/toolkit'] === '*' || pkgJson.dependencies['@katlux/toolkit'].startsWith('^')) {
				pkgJson.dependencies['@katlux/toolkit'] = `^${toolkitItem.targetVersion}`
			}
		}
		if (providersItem && item.name !== '@katlux/providers' && pkgJson.dependencies?.['@katlux/providers']) {
			if (pkgJson.dependencies['@katlux/providers'] === '*' || pkgJson.dependencies['@katlux/providers'].startsWith('^')) {
				pkgJson.dependencies['@katlux/providers'] = `^${providersItem.targetVersion}`
			}
		}
		if (mcpItem && item.name === '@katlux/toolkit') {
			pkgJson.katlux = pkgJson.katlux || {}
			pkgJson.katlux.mcpVersion = mcpItem.targetVersion
		}

		fs.writeFileSync(item.jsonPath, JSON.stringify(pkgJson, null, '\t') + '\n')
	}
}

/**
 * Pre-build all selected packages in topological order before OTP prompt.
 * This guarantees packages are built upfront so back-to-back npm publish calls
 * with --ignore-scripts take only seconds and fit well within a 30s TOTP window.
 */
export function prebuildPackages(releasePlan, { isDryRun = false, execFn = execSync } = {}) {
	if (isDryRun) {
		console.log(`\n${c.dim}[dry-run] Pre-building ${releasePlan.length} package(s)...${c.reset}`)
		for (const item of releasePlan) {
			console.log(`   ${c.dim}[dry-run] npm run build in ${item.name}${c.reset}`)
		}
		return
	}

	console.log(`\n${c.bold}🔨 Pre-building ${releasePlan.length} selected package(s) before OTP prompt...${c.reset}`)
	for (const item of releasePlan) {
		console.log(`   Building ${c.bold}${item.name}${c.reset}...`)
		try {
			execFn('npm run build', { cwd: item.dir, stdio: 'inherit' })
			console.log(`   ✅ ${c.green}${item.name} built successfully!${c.reset}`)
		} catch (err) {
			console.error(`\n${c.red}❌ Pre-build failed for ${item.name}:${c.reset}`, err.message)
			throw err
		}
	}
	console.log(`\n${c.green}✅ All packages built successfully! Ready for publish.${c.reset}\n`)
}

/**
 * Bump package.json versions/dependencies first, then run pre-builds so generated
 * dist/module.json files contain the target release version. Restores snapshots on build failure.
 */
export function prepareAndPrebuild(releasePlan, packageSnapshots, { isDryRun = false, execFn = execSync } = {}) {
	applyReleasePlanToPackageJsons(releasePlan, { isDryRun })
	if (isDryRun) {
		prebuildPackages(releasePlan, { isDryRun: true, execFn })
		return
	}
	try {
		prebuildPackages(releasePlan, { isDryRun: false, execFn })
	} catch (err) {
		const restored = restoreUnpublishedPackages(releasePlan, new Set(), packageSnapshots)
		if (restored.length > 0) {
			console.log(`   ${c.yellow}Restored ${restored.length} package.json file(s) after pre-build failure: ${restored.join(', ')}${c.reset}`)
		}
		throw err
	}
}

export function runPreflight({ execFn = execSync, skip = skipPreflight } = {}) {
	if (skip) {
		console.log(`${c.yellow}⚠️ Skipping pre-flight checks (--skip-preflight).${c.reset}\n`)
		return
	}
	console.log(`${c.bold}🔍 Running pre-flight checks (typecheck & test suite)...${c.reset}`)
	try {
		console.log(`   Running monorepo typechecks (npm run typecheck:all)...`)
		execFn('npm run typecheck:all', { stdio: 'inherit' })
		console.log(`   Running vitest test suite (npm run test)...`)
		execFn('npm run test', { stdio: 'inherit' })
		console.log(`${c.green}✅ Pre-flight checks passed successfully!${c.reset}\n`)
	} catch (e) {
		console.error(`${c.red}❌ Pre-flight checks failed. Release aborted.${c.reset}`)
		throw e
	}
}

/**
 * Update version strings in skill documentation files (.agents/skills/)
 */
export function syncSkillDocs(releasePlan, dryRun = false, rootDir = __dirname) {
	const skillsDir = path.join(rootDir, '.agents', 'skills')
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
			const relPath = path.relative(rootDir, file)
			if (dryRun) {
				console.log(`   ${c.dim}[dry-run] Sync skill doc versions in ${relPath}${c.reset}`)
			} else {
				fs.writeFileSync(file, content, 'utf-8')
				console.log(`   ${c.green}✅ Synced skill doc versions in ${relPath}${c.reset}`)
			}
		}
	}

	const aiInitFile = path.join(rootDir, 'packages/katlux-toolkit/bin/ai-init.mjs')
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
			const relPath = path.relative(rootDir, aiInitFile)
			if (dryRun) {
				console.log(`   ${c.dim}[dry-run] Sync fallback versions in ${relPath}${c.reset}`)
			} else {
				fs.writeFileSync(aiInitFile, aiInitContent, 'utf-8')
				console.log(`   ${c.green}✅ Synced fallback versions in ${relPath}${c.reset}`)
			}
		}
	}
}

const CONVENTIONAL_SECTION_MAP = {
	feat: 'Added',
	fix: 'Fixed',
	perf: 'Changed',
	refactor: 'Changed',
	docs: 'Changed',
	chore: 'Changed',
	ci: 'Changed',
	build: 'Changed',
	test: 'Changed',
	style: 'Changed',
	revert: 'Fixed'
}

/**
 * Parse a single commit subject/message into Conventional Commits metadata.
 */
export function parseConventionalCommit(message = '') {
	const raw = String(message || '').trim()
	const firstLine = raw.split(/\r?\n/)[0].trim()
	const match = firstLine.match(/^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/)

	if (match) {
		const [, rawType, scope = null, bang, description] = match
		const type = rawType.toLowerCase()
		const isBreaking = Boolean(bang) || /BREAKING CHANGE:/i.test(raw)
		return {
			type,
			scope,
			breaking: isBreaking,
			description: description.trim(),
			section: isBreaking ? 'Breaking Changes' : (CONVENTIONAL_SECTION_MAP[type] || 'Changed'),
			raw: firstLine
		}
	}

	const lower = firstLine.toLowerCase()
	const isBreaking = /breaking change/i.test(raw)
	let inferredSection = 'Changed'
	if (isBreaking) {
		inferredSection = 'Breaking Changes'
	} else if (/^(fix|bug|hotfix|resolve|patch)\b/i.test(lower) || /\bBUG-\d+\b/i.test(firstLine)) {
		inferredSection = 'Fixed'
	} else if (/^(add|feat|feature|implement|introduce|support|create)\b/i.test(lower) || /\bFEAT-\d+\b/i.test(firstLine)) {
		inferredSection = 'Added'
	} else if (/^(remove|drop|deprecate)\b/i.test(lower)) {
		inferredSection = 'Deprecated'
	}

	return {
		type: 'other',
		scope: null,
		breaking: isBreaking,
		description: firstLine,
		section: inferredSection,
		raw: firstLine
	}
}

/**
 * Collect commit subjects since the latest git tag (or recent commits if no tags exist).
 */
export function getCommitsSinceLastTag({ execFn = execSync, cwd = __dirname } = {}) {
	try {
		const latestTag = String(
			execFn('git describe --tags --abbrev=0', { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }) || ''
		).trim()
		const range = latestTag ? `${latestTag}..HEAD` : '-n 30'
		const logCmd = latestTag
			? `git log ${range} --pretty=format:%s`
			: 'git log -n 30 --pretty=format:%s'
		const output = String(execFn(logCmd, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }) || '')
		return output
			.split(/\r?\n/)
			.map(line => line.trim())
			.filter(Boolean)
	} catch {
		try {
			const output = String(
				execFn('git log -n 30 --pretty=format:%s', { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }) || ''
			)
			return output
				.split(/\r?\n/)
				.map(line => line.trim())
				.filter(Boolean)
		} catch {
			return []
		}
	}
}

/**
 * Build a Keep-a-Changelog markdown release section from commits and releasePlan.
 */
export function generateChangelogSection({
	version = 'Unreleased',
	date = new Date().toISOString().slice(0, 10),
	commits = [],
	releasePlan = []
} = {}) {
	const header = version === 'Unreleased' ? '## [Unreleased]' : `## [${version}] - ${date}`
	const grouped = {
		'Breaking Changes': [],
		Added: [],
		Changed: [],
		Deprecated: [],
		Fixed: []
	}

	for (const msg of commits) {
		const parsed = typeof msg === 'string' ? parseConventionalCommit(msg) : msg
		if (!parsed || !parsed.description) continue
		if (/^release:/i.test(parsed.raw || parsed.description)) continue
		const bucket = grouped[parsed.section] ? parsed.section : 'Changed'
		const prefix = parsed.scope ? `**${parsed.scope}:** ` : ''
		grouped[bucket].push(`- ${prefix}${parsed.description}`)
	}

	const lines = [header, '']
	if (Array.isArray(releasePlan) && releasePlan.length > 0) {
		const manifest = releasePlan
			.map(p => `\`${p.name}@${p.targetVersion || p.currentVersion}\``)
			.join(', ')
		lines.push(`**Packages:** ${manifest}`, '')
	}

	let hasEntries = false
	for (const [sectionTitle, items] of Object.entries(grouped)) {
		if (items.length === 0) continue
		hasEntries = true
		lines.push(`### ${sectionTitle}`)
		lines.push(...items, '')
	}

	if (!hasEntries) {
		lines.push('### Changed')
		lines.push('- Maintenance and package release synchronization.', '')
	}

	return lines.join('\n').trimEnd() + '\n'
}

/**
 * Validate root CHANGELOG.md prior to publishing.
 */
export function validateChangelog(changelogPath, releasePlan = [], options = {}) {
	const { willAutoGenerate = false } = options
	if (!fs.existsSync(changelogPath)) {
		throw new Error(`CHANGELOG validation failed: missing file at ${changelogPath}`)
	}

	const content = fs.readFileSync(changelogPath, 'utf-8')
	if (!/^#\s+Changelog/im.test(content)) {
		throw new Error('CHANGELOG validation failed: missing "# Changelog" title heading.')
	}

	const releaseHeadingMatches = [...content.matchAll(/^##\s+\[([^\]]+)\]/gm)]
	if (releaseHeadingMatches.length === 0) {
		throw new Error('CHANGELOG validation failed: no "## [version]" or "## [Unreleased]" release sections found.')
	}

	if (/TODO|TBD|Lorem ipsum/i.test(content)) {
		throw new Error('CHANGELOG validation failed: unresolved placeholder text detected in CHANGELOG.md.')
	}

	const hasVersionedSection = releaseHeadingMatches.some(m => m[1].toLowerCase() !== 'unreleased')
	if (!hasVersionedSection && !willAutoGenerate) {
		throw new Error('CHANGELOG validation failed: no released version entries found in CHANGELOG.md.')
	}

	// Extract [Unreleased] body if present and ensure there is meaningful documented content across the changelog
	const unreleasedMatch = content.match(/^##\s+\[Unreleased\]\s*\n([\s\S]*?)(?=^##\s+\[|\Z)/im)
	const unreleasedBody = unreleasedMatch ? unreleasedMatch[1].trim() : ''
	const hasBulletsAnywhere = /^[-*]\s+\S+/m.test(content)

	if (!hasBulletsAnywhere && !willAutoGenerate) {
		throw new Error('CHANGELOG validation failed: CHANGELOG.md contains no bullet entries describing changes.')
	}

	const plannedVersions = Array.isArray(releasePlan)
		? releasePlan.map(p => p.targetVersion).filter(Boolean)
		: []

	return {
		valid: true,
		hasUnreleasedContent: /^[-*]\s+\S+/m.test(unreleasedBody),
		releaseSectionsCount: releaseHeadingMatches.length,
		plannedVersions
	}
}

/**
 * Insert or update a generated release section directly below "## [Unreleased]" in CHANGELOG.md.
 */
export function syncChangelog(
	changelogPath,
	{
		version,
		date = new Date().toISOString().slice(0, 10),
		commits,
		releasePlan = [],
		isDryRun: dryRun = false,
		execFn = execSync,
		cwd = __dirname
	} = {}
) {
	if (!fs.existsSync(changelogPath)) {
		throw new Error(`Cannot sync changelog: file not found at ${changelogPath}`)
	}

	const resolvedCommits = Array.isArray(commits) ? commits : getCommitsSinceLastTag({ execFn, cwd })
	const resolvedVersion = version || (releasePlan[0]?.targetVersion) || '0.3.0-alpha'
	const section = generateChangelogSection({
		version: resolvedVersion,
		date,
		commits: resolvedCommits,
		releasePlan
	})

	const current = fs.readFileSync(changelogPath, 'utf-8')
	if (current.includes(`## [${resolvedVersion}]`)) {
		return { updated: false, alreadyPresent: true, version: resolvedVersion, section }
	}

	let nextContent
	const unreleasedHeaderRegex = /^##\s+\[Unreleased\][^\n]*\n*/im
	if (unreleasedHeaderRegex.test(current)) {
		nextContent = current.replace(
			unreleasedHeaderRegex,
			`## [Unreleased]\n\n${section}\n`
		)
	} else {
		const h1Regex = /^#\s+[^\n]*\n+/
		if (h1Regex.test(current)) {
			nextContent = current.replace(h1Regex, match => `${match}## [Unreleased]\n\n${section}\n`)
		} else {
			nextContent = `# Changelog\n\n## [Unreleased]\n\n${section}\n${current}`
		}
	}

	if (!dryRun) {
		fs.writeFileSync(changelogPath, nextContent, 'utf-8')
	}

	return {
		updated: true,
		alreadyPresent: false,
		dryRun,
		version: resolvedVersion,
		section
	}
}

/**
 * Sync package versions in root README.md table and package README.md version badges.
 */
export function syncReadmeVersions(releasePlan, dryRun = false, rootDir = __dirname) {
	const updatedFiles = []
	if (!Array.isArray(releasePlan) || releasePlan.length === 0) {
		return updatedFiles
	}

	const versionByName = new Map(releasePlan.map(p => [p.name, p.targetVersion]))

	// 1. Update root README.md package status table: | `@katlux/pkg` | `version` |
	const rootReadmePath = path.join(rootDir, 'README.md')
	if (fs.existsSync(rootReadmePath)) {
		let rootContent = fs.readFileSync(rootReadmePath, 'utf-8')
		let rootChanged = false
		for (const [pkgName, targetVer] of versionByName.entries()) {
			if (!targetVer) continue
			const escapedName = pkgName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
			const rowRegex = new RegExp(`(\\|\\s*\`${escapedName}\`\\s*\\|\\s*\`)([^\`]+)(\`\\s*\\|)`, 'g')
			const nextContent = rootContent.replace(rowRegex, `$1${targetVer}$3`)
			if (nextContent !== rootContent) {
				rootContent = nextContent
				rootChanged = true
			}
		}
		if (rootChanged) {
			if (!dryRun) {
				fs.writeFileSync(rootReadmePath, rootContent, 'utf-8')
			}
			updatedFiles.push(path.relative(rootDir, rootReadmePath))
		}
	}

	// 2. Update each package README.md shields.io version badge (escape '-' as '--')
	for (const plan of releasePlan) {
		if (!plan.dir || !plan.targetVersion) continue
		const pkgReadmePath = path.join(plan.dir, 'README.md')
		if (!fs.existsSync(pkgReadmePath)) continue

		const badgeVersion = String(plan.targetVersion).replace(/-/g, '--')
		const content = fs.readFileSync(pkgReadmePath, 'utf-8')
		const badgeRegex = /(https:\/\/img\.shields\.io\/badge\/version-)([^-\s/]+(?:--[^-\s/]+)*)(-[a-z0-9]+\.svg)/gi
		const nextContent = content.replace(badgeRegex, `$1${badgeVersion}$3`)

		if (nextContent !== content) {
			if (!dryRun) {
				fs.writeFileSync(pkgReadmePath, nextContent, 'utf-8')
			}
			updatedFiles.push(path.relative(rootDir, pkgReadmePath))
		}
	}

	if (updatedFiles.length > 0) {
		const verb = dryRun ? `${c.dim}[dry-run] Sync README versions in` : `${c.green}✅ Synced README versions in`
		console.log(`   ${verb} ${updatedFiles.join(', ')}${c.reset}`)
	}

	return updatedFiles
}

/**
 * Dist-tag management & synchronization mode across workspace packages
 */
export async function runSyncTags(pkgs, options = {}) {
	const dryRun = options.isDryRun !== undefined ? options.isDryRun : isDryRun
	const execFn = options.execFn || execSync
	const prompt = options.prompt || createPrompt()

	console.log(`\n${c.bold}${c.cyan}🏷️  Katlux Dist-Tag Synchronizer${c.reset}${dryRun ? ` ${c.yellow}(DRY-RUN MODE)${c.reset}` : ''}\n`)
	console.log(`Fetching dist-tags from npm registry for ${pkgs.length} packages...\n`)

	const tagSummary = []
	for (const pkg of pkgs) {
		try {
			const raw = execFn(`npm view ${pkg.name} dist-tags --json`, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] })
			const tags = JSON.parse(raw)
			tagSummary.push({ name: pkg.name, localVersion: pkg.version, tags: tags || {} })
		} catch (e) {
			tagSummary.push({ name: pkg.name, localVersion: pkg.version, tags: {} })
		}
	}

	console.log(`─────────────────────────────────────────────────────────────────────────────────────────────`)
	console.log(`${'Package'.padEnd(28)} ${'Local'.padEnd(16)} ${'latest'.padEnd(16)} ${'alpha'.padEnd(16)} ${'beta'}`)
	console.log(`─────────────────────────────────────────────────────────────────────────────────────────────`)
	for (const item of tagSummary) {
		const latestTag = item.tags?.latest || 'none'
		const alphaTag = item.tags?.alpha || 'none'
		const betaTag = item.tags?.beta || 'none'
		console.log(
			`${c.bold}${item.name.padEnd(28)}${c.reset} ${item.localVersion.padEnd(16)} ${c.green}${latestTag.padEnd(16)}${c.reset} ${c.cyan}${alphaTag.padEnd(16)}${c.reset} ${c.magenta}${betaTag}${c.reset}`
		)
	}
	console.log(`─────────────────────────────────────────────────────────────────────────────────────────────\n`)

	let targetTag = options.atomicTagArg || atomicTagArg ? (options.atomicTagArg || atomicTagArg).toLowerCase() : null
	let targetVersion = options.explicitVersionArg || explicitVersionArg || null
	let otpFlag = options.otpFlag || (explicitOtpArg ? ` --otp=${explicitOtpArg}` : '')
	const isYesFlag = Boolean(options.isYes || hasCliFlag('yes', '-y'))
	const isForceLatest = Boolean(options.forceLatest !== undefined ? options.forceLatest : forceLatest)

	if (!targetTag) {
		const action = await prompt.ask(`${c.bold}Sync an npm dist-tag across packages? (Enter tag name, e.g. 'latest', 'alpha', 'beta', or 'q' to quit): ${c.reset}`)
		if (!action || action.toLowerCase() === 'q') {
			if (!options.prompt) prompt.close()
			return []
		}
		targetTag = action.trim().toLowerCase()
	}

	if (!targetVersion && !isYesFlag) {
		const verInput = await prompt.ask(`Target version to tag (press Enter to use each package's local version): `)
		if (verInput.trim()) {
			targetVersion = verInput.trim()
		}
	}

	const packagesToSync = (options.targetPkgArg || targetPkgArg)
		? tagSummary.filter(item => {
			const query = (options.targetPkgArg || targetPkgArg).toLowerCase()
			return item.name.toLowerCase() === query || item.name.toLowerCase().includes(query)
		})
		: tagSummary

	if (packagesToSync.length === 0) {
		console.log(`${c.yellow}No matching packages to sync.${c.reset}`)
		if (!options.prompt) prompt.close()
		return []
	}

	let guardConfirmed = false
	if (targetTag === 'latest') {
		const prereleaseTargets = packagesToSync
			.map(item => ({ name: item.name, version: targetVersion || item.localVersion }))
			.filter(t => isPrereleaseVersion(t.version))

		if (prereleaseTargets.length > 0) {
			console.warn(`\n${c.bold}${c.yellow}⚠️  WARNING: Pre-release Dist-Tag Protection Triggered!${c.reset}`)
			console.warn(`${c.yellow}You are attempting to assign the stable 'latest' dist-tag to pre-release version(s):${c.reset}`)
			for (const t of prereleaseTargets) {
				console.warn(`   - ${c.bold}${t.name}@${t.version}${c.reset}`)
			}

			if (dryRun) {
				console.log(`${c.yellow}   [dry-run] Live execution requires --force-latest or explicit confirmation.${c.reset}\n`)
			} else if (isForceLatest) {
				console.warn(`${c.yellow}   --force-latest enabled. Proceeding with pre-release 'latest' assignment.${c.reset}\n`)
				guardConfirmed = true
			} else if (isYesFlag) {
				console.error(`${c.red}❌ Refusing to assign 'latest' dist-tag to pre-release version(s) without --force-latest.${c.reset}`)
				if (!options.prompt) prompt.close()
				return []
			} else {
				const guardAnswer = await prompt.ask(
					`${c.bold}${c.red}Type 'force' or 'yes' to confirm setting 'latest' to pre-release version(s) (or press Enter to cancel): ${c.reset}`
				)
				const normalized = guardAnswer.trim().toLowerCase()
				if (normalized !== 'force' && normalized !== 'yes') {
					console.log(`${c.yellow}Tag synchronization cancelled by pre-release guard.${c.reset}`)
					if (!options.prompt) prompt.close()
					return []
				}
				guardConfirmed = true
			}
		}
	}

	if (!dryRun && !otpFlag && !options.skipOtpPrompt) {
		const otpAnswer = await prompt.ask(`🔑 Enter npm 2FA OTP code (if required, or press Enter to skip): `)
		otpFlag = otpAnswer ? ` --otp=${otpAnswer}` : ''
	}

	if (!isYesFlag && !guardConfirmed) {
		const confirm = await prompt.ask(`Proceed with syncing dist-tag '${targetTag}' on ${packagesToSync.length} package(s)? (Y/n): `)
		if (confirm.toLowerCase() === 'n' || confirm.toLowerCase() === 'no') {
			console.log(`${c.yellow}Tag synchronization cancelled.${c.reset}`)
			if (!options.prompt) prompt.close()
			return []
		}
	}
	if (!options.prompt) prompt.close()

	const results = []

	for (const item of packagesToSync) {
		const finalVer = targetVersion || item.localVersion
		const resultItem = {
			name: item.name,
			targetVersion: finalVer,
			targetChannel: targetTag,
			status: 'pending',
			details: ''
		}
		results.push(resultItem)

		console.log(`Setting dist-tag '${targetTag}' on ${item.name}@${finalVer}...`)

		if (dryRun) {
			console.log(`   ${c.dim}[dry-run] npm dist-tag add ${item.name}@${finalVer} ${targetTag}${otpFlag}${c.reset}`)
			resultItem.status = 'simulated'
			resultItem.details = `Simulated dist-tag add '${targetTag}' -> ${finalVer}`
			continue
		}

		let updated = false
		let attempt = 0
		const maxAttempts = 3
		while (!updated && attempt < maxAttempts) {
			attempt++
			try {
				execFn(`npm dist-tag add ${item.name}@${finalVer} ${targetTag}${otpFlag}`, { stdio: 'inherit' })
				updated = true
				resultItem.status = 'updated'
				resultItem.details = `Set dist-tag '${targetTag}' -> ${finalVer}`
				console.log(`   ✅ ${c.green}Updated ${item.name} dist-tag '${targetTag}' -> ${finalVer}${c.reset}`)
			} catch (err) {
				console.error(`   ${c.red}❌ Failed to update ${item.name} (attempt ${attempt}/${maxAttempts}):${c.reset}`, err.message)
				if (attempt < maxAttempts) {
					const retryPrompt = createPrompt()
					const retryAnswer = await retryPrompt.ask(`   🔑 Enter new 2FA OTP code to retry ${item.name} (or 's' to skip, 'a' to abort): `)
					retryPrompt.close()
					const ans = retryAnswer.trim()
					if (ans.toLowerCase() === 'a' || ans.toLowerCase() === 'abort') {
						console.error(`\n${c.yellow}⚠️ Tag synchronization aborted by operator.${c.reset}`)
						resultItem.status = 'failed'
						resultItem.details = 'Aborted by operator'
						for (let j = packagesToSync.indexOf(item) + 1; j < packagesToSync.length; j++) {
							const rem = packagesToSync[j]
							results.push({
								name: rem.name,
								targetVersion: targetVersion || rem.localVersion,
								targetChannel: targetTag,
								status: 'skipped',
								details: 'Not attempted (aborted)'
							})
						}
						console.log(formatSummaryTable(results, { title: 'Dist-Tag Synchronization Summary', isDryRun: dryRun }))
						return results
					}
					if (ans.toLowerCase() === 's' || ans.toLowerCase() === 'skip') {
						console.warn(`   ${c.yellow}⚠️ Skipping ${item.name}...${c.reset}`)
						resultItem.status = 'skipped'
						resultItem.details = 'Skipped by operator'
						break
					}
					if (ans) {
						otpFlag = ` --otp=${ans}`
					}
				} else {
					resultItem.status = 'failed'
					resultItem.details = 'Max retries exhausted'
					console.error(`\n${c.red}❌ Max retries reached for ${item.name}.${c.reset}`)
				}
			}
		}
	}

	console.log(formatSummaryTable(results, { title: 'Dist-Tag Synchronization Summary', isDryRun: dryRun }))
	return results
}

/**
 * Execute the publishing loop for a prepared releasePlan with cascade abort protection.
 * If an upstream dependency (such as @katlux/providers or @katlux/toolkit) is skipped or fails,
 * all dependent packages are immediately aborted and restored to their snapshot package.json.
 */
export async function executeReleasePlan(releasePlan, packageSnapshots, options = {}) {
	const dryRun = options.isDryRun !== undefined ? options.isDryRun : isDryRun
	const execFn = options.execFn || execSync
	const askFn = options.askFn || null
	const publishedPackages = options.publishedPackages || new Set()
	const results = options.results || releasePlan.map(item => ({
		name: item.name,
		targetVersion: item.targetVersion,
		targetChannel: item.targetChannel,
		currentVersion: item.currentVersion,
		status: 'pending',
		details: ''
	}))
	let otpFlag = options.otpFlag || ''

	const toolkitItem = releasePlan.find(p => p.name === '@katlux/toolkit')
	const providersItem = releasePlan.find(p => p.name === '@katlux/providers')
	const mcpItem = releasePlan.find(p => p.name === '@katlux/mcp')
	const unavailablePackages = new Set()

	const restorePackage = (item) => {
		if (packageSnapshots?.has(item.jsonPath)) {
			fs.writeFileSync(item.jsonPath, packageSnapshots.get(item.jsonPath), 'utf-8')
		}
	}

	if (!dryRun && !options.alreadyPrepared) {
		applyReleasePlanToPackageJsons(releasePlan, { isDryRun: false })
	}

	for (let i = 0; i < releasePlan.length; i++) {
		const item = releasePlan[i]
		const itemResult = results[i]

		const blockedBy = findBlockedUpstream(item, unavailablePackages)
		if (blockedBy) {
			if (!dryRun) {
				restorePackage(item)
			}
			itemResult.status = 'reverted'
			itemResult.details = `Aborted: upstream dependency ${blockedBy} was not published`
			unavailablePackages.add(item.name)
			console.error(`   ${c.red}🛑 Aborting ${item.name}: upstream dependency ${blockedBy} was not published.${c.reset}`)
			continue
		}

		console.log(`\n🚀 Processing ${c.bold}${item.name}${c.reset} → ${c.green}${item.targetVersion}${c.reset} (${item.targetChannel})...`)

		if (dryRun) {
			console.log(`   ${c.dim}[dry-run] Update ${item.jsonPath} version to ${item.targetVersion}${c.reset}`)
			if (toolkitItem && item.name !== '@katlux/toolkit') {
				console.log(`   ${c.dim}[dry-run] Sync dependency @katlux/toolkit to ^${toolkitItem.targetVersion}${c.reset}`)
			}
			if (providersItem && item.name !== '@katlux/providers') {
				console.log(`   ${c.dim}[dry-run] Sync dependency @katlux/providers to ^${providersItem.targetVersion}${c.reset}`)
			}
			if (mcpItem && item.name === '@katlux/toolkit') {
				console.log(`   ${c.dim}[dry-run] Sync katlux.mcpVersion in @katlux/toolkit to ${mcpItem.targetVersion}${c.reset}`)
			}
			console.log(`   ${c.dim}[dry-run] cd ${item.dir} && npm publish --tag ${item.targetChannel} --access public --ignore-scripts${c.reset}`)
			console.log(`   ✅ ${item.name} simulated successfully`)
			itemResult.status = 'simulated'
			itemResult.details = 'Simulated publish'
			continue
		}

		try {
			// Publish package with retry & OTP handling using --ignore-scripts
			let published = false
			let attempt = 0
			const maxAttempts = 3
			while (!published && attempt < maxAttempts) {
				attempt++
				try {
					console.log(`   Publishing to npm with tag '${item.targetChannel}' (--ignore-scripts)...`)
					execFn(`npm publish --tag ${item.targetChannel} --access public --ignore-scripts${otpFlag}`, {
						cwd: item.dir,
						stdio: 'inherit'
					})
					published = true
					publishedPackages.add(item.name)
					itemResult.status = 'published'
					itemResult.details = `Published to npm (tag: ${item.targetChannel})`
					console.log(`   ✅ ${c.green}${item.name}@${item.targetVersion} published successfully!${c.reset}`)
				} catch (err) {
					console.error(`   ${c.red}❌ Publish failed on ${item.name} (attempt ${attempt}/${maxAttempts}):${c.reset}`, err.message)
					if (attempt < maxAttempts) {
						let retryAnswer = ''
						const retryQuestion = `   🔑 Enter new 2FA OTP code to retry ${item.name} (or 's' to skip, 'a' to abort): `
						if (askFn) {
							retryAnswer = await askFn(retryQuestion)
						} else {
							const retryPrompt = createPrompt()
							retryAnswer = await retryPrompt.ask(retryQuestion)
							retryPrompt.close()
						}
						const ans = (retryAnswer || '').trim()
						if (ans.toLowerCase() === 'a' || ans.toLowerCase() === 'abort') {
							console.error(`\n${c.yellow}⚠️ Release aborted by operator. Rolling back unpublished packages...${c.reset}`)
							restorePackage(item)
							itemResult.status = 'failed'
							itemResult.details = `Aborted during attempt ${attempt}`
							unavailablePackages.add(item.name)

							for (let j = i + 1; j < releasePlan.length; j++) {
								results[j].status = 'reverted'
								results[j].details = 'Not attempted (release aborted)'
							}
							restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
							return { results, publishedPackages, aborted: true, exitCode: 1, failedItem: item }
						}
						if (ans.toLowerCase() === 's' || ans.toLowerCase() === 'skip') {
							console.warn(`   ${c.yellow}⚠️ Skipping ${item.name}. Reverting package.json to original version...${c.reset}`)
							restorePackage(item)
							itemResult.status = 'skipped'
							itemResult.details = 'Skipped by operator'
							unavailablePackages.add(item.name)
							if (CORE_PACKAGES.has(item.name)) {
								console.warn(`   ${c.red}🛑 Core package ${item.name} was skipped. Dependent packages will be aborted.${c.reset}`)
							}
							break
						}
						if (ans) {
							otpFlag = ` --otp=${ans}`
						}
					} else {
						console.error(`\n${c.red}❌ Max publish retries reached for ${item.name}.${c.reset}`)
						restorePackage(item)
						itemResult.status = 'failed'
						itemResult.details = 'Max retries exhausted'
						unavailablePackages.add(item.name)

						for (let j = i + 1; j < releasePlan.length; j++) {
							results[j].status = 'reverted'
							results[j].details = 'Not attempted (prior package failed)'
						}
						restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
						return { results, publishedPackages, aborted: true, exitCode: 1, failedItem: item, maxRetriesExhausted: true }
					}
				}
			}
		} catch (err) {
			console.error(`   ${c.red}❌ Error preparing ${item.name}:${c.reset}`, err.message)
			restorePackage(item)
			itemResult.status = 'failed'
			itemResult.details = `Preparation error: ${err.message}`
			unavailablePackages.add(item.name)
			for (let j = i + 1; j < releasePlan.length; j++) {
				results[j].status = 'reverted'
				results[j].details = 'Not attempted (prior error)'
			}
			restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
			return { results, publishedPackages, aborted: true, exitCode: 1, failedItem: item }
		}
	}

	restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
	const hasFailureOrRevert = results.some(r => r.status === 'failed' || r.status === 'reverted')
	return {
		results,
		publishedPackages,
		aborted: hasFailureOrRevert,
		exitCode: hasFailureOrRevert ? 1 : 0
	}
}

export async function main() {
	console.log(`\n${c.bold}${c.cyan}📦 Katlux Monorepo Release Tool${c.reset}${isDryRun ? ` ${c.yellow}(DRY-RUN MODE)${c.reset}` : ''}\n`)

	const pkgs = getPackages()
	if (pkgs.length === 0) {
		console.error(`${c.red}No publishable packages found in packages/ directory.${c.reset}`)
		process.exit(1)
	}

	// Snapshot all package.json files in memory BEFORE any mutation
	const packageSnapshots = snapshotPackageJsons(pkgs)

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
	} else if (isAll) {
		selectedPkgs = [...pkgs]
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
			console.log(`   Channel / npm dist-tag set via flag: ${c.green}${targetChannel}${c.reset}`)
		} else if (isYes) {
			targetChannel = defaultChannel
			console.log(`   Channel / npm dist-tag defaulted (-y): ${c.green}${targetChannel}${c.reset}`)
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
		let targetVersion = suggestedVersion
		if (explicitVersionArg) {
			targetVersion = explicitVersionArg
			console.log(`   Target version set via flag: ${c.green}${targetVersion}${c.reset}`)
		} else if (isYes) {
			targetVersion = suggestedVersion
			console.log(`   Target version defaulted (-y): ${c.green}${targetVersion}${c.reset}`)
		} else {
			const versionAnswer = await prompt.ask(
				`   New version (default: ${c.green}${suggestedVersion}${c.reset}): `
			)
			targetVersion = versionAnswer || suggestedVersion
		}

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

	if (!isYes) {
		const confirm = await prompt.ask(`${c.bold}Proceed with release? (Y/n): ${c.reset}`)
		if (confirm.toLowerCase() === 'n' || confirm.toLowerCase() === 'no') {
			prompt.close()
			console.log(`${c.yellow}Release cancelled.${c.reset}`)
			return
		}
	}
	prompt.close()

	// Validate CHANGELOG.md prior to pre-flight and release mutations
	const changelogPath = path.join(__dirname, 'CHANGELOG.md')
	if (!skipChangelog) {
		try {
			const validation = validateChangelog(changelogPath, releasePlan, { willAutoGenerate: updateChangelog })
			console.log(`${c.green}✅ CHANGELOG.md validated (${validation.releaseSectionsCount} release section(s)).${c.reset}`)
		} catch (err) {
			console.error(`${c.red}❌ ${err.message}${c.reset}`)
			if (!isDryRun) {
				process.exit(1)
			}
		}
	}

	// Pre-flight validation gate (tests) runs BEFORE mutating package.json, building, and OTP prompt
	if (!isDryRun) {
		runPreflight()
	}

	const publishedPackages = new Set()
	const results = releasePlan.map(item => ({
		name: item.name,
		targetVersion: item.targetVersion,
		targetChannel: item.targetChannel,
		currentVersion: item.currentVersion,
		status: 'pending',
		details: ''
	}))

	// Signal and process exit safety: ensure any un-published package.json is restored
	const handleInterrupt = (signal) => {
		console.warn(`\n\n${c.yellow}⚠️ Received ${signal}. Restoring unpublished package.json files...${c.reset}`)
		const restored = restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
		if (restored.length > 0) {
			console.log(`   ${c.yellow}Restored ${restored.length} package.json file(s): ${restored.join(', ')}${c.reset}`)
		}
		for (const r of results) {
			if (!publishedPackages.has(r.name) && r.status !== 'skipped' && r.status !== 'failed') {
				r.status = 'reverted'
				r.details = `Aborted due to ${signal}`
			}
		}
		console.log(formatSummaryTable(results, { isDryRun }))
		process.exit(130)
	}

	const onSigint = () => handleInterrupt('SIGINT')
	const onSigterm = () => handleInterrupt('SIGTERM')
	process.once('SIGINT', onSigint)
	process.once('SIGTERM', onSigterm)

	try {
		// Bump package.json versions/dependencies BEFORE pre-building so dist/module.json matches targetVersion
		if (!isDryRun) {
			try {
				prepareAndPrebuild(releasePlan, packageSnapshots, { isDryRun })
			} catch (err) {
				console.error(`${c.red}Release aborted due to pre-build failure.${c.reset}`)
				process.exit(1)
			}
		}

		let otpFlag = explicitOtpArg ? ` --otp=${explicitOtpArg}` : ''
		if (!isDryRun && !otpFlag) {
			console.log(`${c.green}✅ All packages pre-built and ready!${c.reset}`)
			const otpPrompt = createPrompt()
			const otp = await otpPrompt.ask(`🔑 Enter your npm 2FA OTP code (or press Enter to skip): `)
			otpPrompt.close()
			otpFlag = otp ? ` --otp=${otp}` : ''
		}

		// Execute release plan with cascade abort protection
		const execResult = await executeReleasePlan(releasePlan, packageSnapshots, {
			isDryRun,
			otpFlag,
			results,
			publishedPackages,
			alreadyPrepared: !isDryRun
		})

		// Sync skill documentation, README versions, and optional CHANGELOG.md updates for published packages
		const publishedPlan = releasePlan.filter(p => publishedPackages.has(p.name))
		if (publishedPlan.length > 0 || isDryRun) {
			const effectivePlan = isDryRun ? releasePlan : publishedPlan
			if (updateChangelog) {
				const primaryTarget = effectivePlan.find(p => p.name === '@katlux/toolkit')?.targetVersion || effectivePlan[0]?.targetVersion
				const changelogResult = syncChangelog(changelogPath, {
					version: primaryTarget,
					releasePlan: effectivePlan,
					isDryRun
				})
				if (changelogResult.updated) {
					const verb = isDryRun ? `${c.dim}[dry-run] Would insert` : `${c.green}✅ Inserted`
					console.log(`${verb} CHANGELOG.md section for [${changelogResult.version}]${c.reset}`)
				}
			}
			syncSkillDocs(effectivePlan, isDryRun)
			syncReadmeVersions(effectivePlan, isDryRun)
		}

		console.log(formatSummaryTable(results, { isDryRun }))

		if (execResult.maxRetriesExhausted && execResult.failedItem) {
			const failedItem = execResult.failedItem
			console.error(`${c.yellow}💡 Recovery guidance:${c.reset}`)
			console.error(`   If publish succeeded on npm but tag assignment failed, run:`)
			console.error(`     npm dist-tag add ${failedItem.name}@${failedItem.targetVersion} ${failedItem.targetChannel}`)
			console.error(`   To resume with remaining packages, re-run: npm run release`)
		}

		const hasFailed = results.some(r => r.status === 'failed')
		const hasReverted = results.some(r => r.status === 'reverted')
		const hasSkipped = results.some(r => r.status === 'skipped')

		if (hasFailed) {
			console.error(`\n${c.red}❌ Release completed with failures. Check summary table above.${c.reset}\n`)
			process.exit(1)
		} else if (hasReverted) {
			console.error(`\n${c.red}❌ Release partially aborted: dependent packages were reverted due to skipped upstream dependencies. Check summary table above.${c.reset}\n`)
			process.exit(1)
		} else if (hasSkipped) {
			console.warn(`\n${c.yellow}⚠️ Release completed with skipped packages. Check summary table above.${c.reset}\n`)
		} else {
			console.log(`\n${c.bold}${c.green}🎉 Release process finished successfully!${c.reset}\n`)
		}
	} finally {
		process.removeListener('SIGINT', onSigint)
		process.removeListener('SIGTERM', onSigterm)
	}
}

const isDirectExecution = () => {
	if (!process.argv[1]) return false
	try {
		return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
	} catch {
		return false
	}
}

if (isDirectExecution()) {
	main().catch(err => {
		console.error(`${c.red}Fatal release error:${c.reset}`, err)
		process.exit(1)
	})
}
