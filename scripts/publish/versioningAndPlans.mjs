import fs from 'fs'
import { execSync } from 'child_process'
import { c, skipPreflight } from './cliAndConfig.mjs'

export const ALLOWED_CHANNELS = ['alpha', 'beta', 'rc', 'latest']
export const CORE_PACKAGES = new Set(['@katlux/providers', '@katlux/toolkit', '@katlux/mcp-core'])

/** Parses semver string into base version, release channel, and numeric pre-release counter. */
export function parseVersion(version) {
	const prereleaseMatch = version.match(/^(\d+\.\d+\.\d+)-([a-zA-Z]+)(?:\.(\d+))?$/)
	if (prereleaseMatch) {
		return {
			base: prereleaseMatch[1],
			channel: prereleaseMatch[2],
			num: prereleaseMatch[3] !== undefined ? parseInt(prereleaseMatch[3], 10) : 0
		}
	}
	return { base: version, channel: 'latest', num: null }
}

/** Checks whether a semver string carries a pre-release identifier. */
export function isPrereleaseVersion(version) {
	if (!version || typeof version !== 'string') return false
	return /^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/.test(version.trim())
}

/** Suggests the next version string given a current version and target npm channel. */
export function suggestNextVersion(currentVersion, targetChannel) {
	const parsed = parseVersion(currentVersion)
	if (parsed.channel === targetChannel) {
		if (targetChannel === 'latest') {
			const parts = parsed.base.split('.').map(Number)
			parts[2] += 1
			return parts.join('.')
		}
		const nextNum = (parsed.num !== null ? parsed.num : 0) + 1
		return `${parsed.base}-${targetChannel}.${nextNum}`
	}
	if (targetChannel !== 'latest') return `${parsed.base}-${targetChannel}.0`
	return parsed.base
}

/** Sorts packages topologically so core upstream dependencies publish before consumers. */
export function sortPackagesTopologically(plan) {
	const priority = {
		'@katlux/providers': 1,
		'@katlux/mcp-core': 2,
		'@katlux/mcp': 2,
		'@katlux/mcp-helper': 3,
		'@katlux/mcp-workflow': 4,
		'@katlux/toolkit': 10,
		'@katlux/preset-modern': 20,
		'@katlux/preset-dark': 21,
		'@katlux/block-ecommerce': 30,
		'@katlux/block-charts': 31
	}

	const byName = new Map(plan.map(item => [item.name, item]))
	const inDegree = new Map(plan.map(item => [item.name, 0]))
	const dependents = new Map(plan.map(item => [item.name, new Set()]))

	for (const item of plan) {
		let pkgJson = item.pkgJson || null
		if (!pkgJson && item.jsonPath && fs.existsSync(item.jsonPath)) {
			try {
				pkgJson = JSON.parse(fs.readFileSync(item.jsonPath, 'utf-8'))
			} catch {
				pkgJson = null
			}
		}
		for (const upstream of plan) {
			if (upstream.name !== item.name && isDependentOnPackage(item, upstream.name, pkgJson)) {
				if (!dependents.get(upstream.name).has(item.name)) {
					dependents.get(upstream.name).add(item.name)
					inDegree.set(item.name, inDegree.get(item.name) + 1)
				}
			}
		}
	}

	const ready = plan
		.filter(item => inDegree.get(item.name) === 0)
		.sort((a, b) => (priority[a.name] || 99) - (priority[b.name] || 99))
	const sorted = []

	while (ready.length > 0) {
		const current = ready.shift()
		sorted.push(current)
		for (const depName of dependents.get(current.name)) {
			const nextDegree = inDegree.get(depName) - 1
			inDegree.set(depName, nextDegree)
			if (nextDegree === 0) {
				ready.push(byName.get(depName))
				ready.sort((a, b) => (priority[a.name] || 99) - (priority[b.name] || 99))
			}
		}
	}

	if (sorted.length < plan.length) {
		const seen = new Set(sorted.map(i => i.name))
		const remaining = plan
			.filter(i => !seen.has(i.name))
			.sort((a, b) => (priority[a.name] || 99) - (priority[b.name] || 99))
		sorted.push(...remaining)
	}

	return sorted
}

/** Takes an in-memory snapshot of each package's `package.json` content prior to mutation. */
export function snapshotPackageJsons(pkgs) {
	const snapshots = new Map()
	for (const pkg of pkgs) {
		if (fs.existsSync(pkg.jsonPath)) {
			snapshots.set(pkg.jsonPath, fs.readFileSync(pkg.jsonPath, 'utf-8'))
		}
	}
	return snapshots
}

/** Restores original `package.json` contents for any package not yet published. */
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

/** Formats an ASCII summary table showing release or dist-tag operation results. */
export function formatSummaryTable(results, { title = 'Release Execution Summary', isDryRun = false } = {}) {
	const lines = []
	const prefix = isDryRun ? '[DRY-RUN] ' : ''
	lines.push(`\n${c.bold}📋 ${prefix}${title}:${c.reset}`)
	lines.push(`─────────────────────────────────────────────────────────────────────────────────────────────`)
	lines.push(`${'Package'.padEnd(28)} ${'Version'.padEnd(18)} ${'Dist-Tag'.padEnd(12)} ${'Status'.padEnd(14)} ${'Details'}`)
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
		lines.push(
			`${c.bold}${item.name.padEnd(28)}${c.reset} ${verStr.padEnd(18)} ${tagStr.padEnd(12)} ${statusStr.padEnd(14 + (statusStr.length - item.status.length))} ${item.details || ''}`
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

/** Checks whether a package depends on a given upstream package name. */
export function isDependentOnPackage(pkg, upstreamName, pkgJson = null) {
	if (pkg.name === upstreamName) return false
	if (
		pkgJson &&
		(pkgJson.dependencies?.[upstreamName] ||
			pkgJson.peerDependencies?.[upstreamName] ||
			pkgJson.optionalDependencies?.[upstreamName])
	) {
		return true
	}
	if (upstreamName === '@katlux/providers') {
		return pkg.name === '@katlux/toolkit' || pkg.name.startsWith('@katlux/preset-') || pkg.name.startsWith('@katlux/block-')
	}
	if (upstreamName === '@katlux/toolkit') {
		return pkg.name.startsWith('@katlux/preset-') || pkg.name.startsWith('@katlux/block-')
	}
	if (upstreamName === '@katlux/mcp-core' || upstreamName === '@katlux/mcp') {
		return pkg.name === '@katlux/toolkit' || pkg.name === '@katlux/mcp-helper' || pkg.name === '@katlux/mcp-workflow'
	}
	return false
}

/** Returns the name of the first unavailable upstream package blocking `pkg`, or null. */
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
		if (isDependentOnPackage(pkg, upstream, pkgJson)) return upstream
	}
	return null
}

/** Applies planned versions and synced internal workspace dependency ranges to `package.json` files. */
export function applyReleasePlanToPackageJsons(releasePlan, { isDryRun = false } = {}) {
	const planByName = new Map(releasePlan.map(p => [p.name, p]))
	const mcpCoreItem = planByName.get('@katlux/mcp-core') || planByName.get('@katlux/mcp')

	for (const item of releasePlan) {
		if (isDryRun) {
			console.log(`   ${c.dim}[dry-run] Pre-bump ${item.jsonPath} version to ${item.targetVersion}${c.reset}`)
			continue
		}
		const pkgJson = JSON.parse(fs.readFileSync(item.jsonPath, 'utf-8'))
		pkgJson.version = item.targetVersion
		for (const depField of ['dependencies', 'peerDependencies']) {
			const deps = pkgJson[depField]
			if (!deps || typeof deps !== 'object') continue
			for (const [depName, range] of Object.entries(deps)) {
				const upstreamItem = planByName.get(depName)
				if (upstreamItem && depName !== item.name && typeof range === 'string' && (range === '*' || range.startsWith('^'))) {
					deps[depName] = `^${upstreamItem.targetVersion}`
				}
			}
		}
		if (mcpCoreItem && item.name === '@katlux/toolkit') {
			pkgJson.katlux = pkgJson.katlux || {}
			pkgJson.katlux.mcpVersion = mcpCoreItem.targetVersion
		}
		fs.writeFileSync(item.jsonPath, JSON.stringify(pkgJson, null, '\t') + '\n')
	}
}

/** Runs `npm run build` for each package in topological order before OTP entry. */
export function prebuildPackages(releasePlan, { isDryRun = false, execFn = execSync } = {}) {
	if (isDryRun) {
		console.log(`\n${c.dim}[dry-run] Pre-building ${releasePlan.length} package(s)...${c.reset}`)
		for (const item of releasePlan) console.log(`   ${c.dim}[dry-run] npm run build in ${item.name}${c.reset}`)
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

/** Applies release plan mutations and runs pre-builds with automatic snapshot rollback on failure. */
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

/** Executes pre-flight package builds, monorepo typechecks, lint, and test coverage suites prior to release mutations. */
export function runPreflight({ execFn = execSync, skip = skipPreflight } = {}) {
	if (skip) {
		console.log(`${c.yellow}⚠️ Skipping pre-flight checks (--skip-preflight).${c.reset}\n`)
		return
	}
	console.log(`${c.bold}🔍 Running pre-flight checks (build, typecheck, lint & test coverage)...${c.reset}`)
	try {
		console.log(`   Building workspace packages (npm run build:packages)...`)
		execFn('npm run build:packages', { stdio: 'inherit' })
		console.log(`   Running monorepo typechecks (npm run typecheck:all)...`)
		execFn('npm run typecheck:all', { stdio: 'inherit' })
		console.log(`   Running monorepo lint (npm run lint)...`)
		execFn('npm run lint', { stdio: 'inherit' })
		console.log(`   Running vitest test suite with coverage (npm run test:coverage)...`)
		execFn('npm run test:coverage', { stdio: 'inherit' })
		console.log(`${c.green}✅ Pre-flight checks passed successfully!${c.reset}\n`)
	} catch (e) {
		console.error(`${c.red}❌ Pre-flight checks failed. Release aborted.${c.reset}`)
		throw e
	}
}

