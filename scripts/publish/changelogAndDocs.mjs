import fs from 'fs'
import path from 'path'
import { execSync } from 'child_process'
import { c, REPO_ROOT } from './cliAndConfig.mjs'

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

/** Updates package versions inside `.agents/skills/` and fallback CLI version strings. */
export function syncSkillDocs(releasePlan, dryRun = false, rootDir = REPO_ROOT) {
	const skillsDir = path.join(rootDir, '.agents', 'skills')
	if (!fs.existsSync(skillsDir)) return

	for (const file of [path.join(skillsDir, 'katlux-config', 'SKILL.md')]) {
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
			if (dryRun) console.log(`   ${c.dim}[dry-run] Sync skill doc versions in ${relPath}${c.reset}`)
			else {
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
			} else if (item.name === '@katlux/mcp-core' || item.name === '@katlux/mcp') {
				const regex = /(let mcpVersion = ')[^']+(')/
				if (regex.test(aiInitContent)) {
					aiInitContent = aiInitContent.replace(regex, `$1${item.targetVersion}$2`)
					aiInitUpdated = true
				}
			}
		}
		if (aiInitUpdated) {
			const relPath = path.relative(rootDir, aiInitFile)
			if (dryRun) console.log(`   ${c.dim}[dry-run] Sync fallback versions in ${relPath}${c.reset}`)
			else {
				fs.writeFileSync(aiInitFile, aiInitContent, 'utf-8')
				console.log(`   ${c.green}✅ Synced fallback versions in ${relPath}${c.reset}`)
			}
		}
	}
}

/** Parses a commit subject or message into structured Conventional Commits metadata. */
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
	if (isBreaking) inferredSection = 'Breaking Changes'
	else if (/^(fix|bug|hotfix|resolve|patch)\b/i.test(lower) || /\bBUG-\d+\b/i.test(firstLine)) inferredSection = 'Fixed'
	else if (/^(add|feat|feature|implement|introduce|support|create)\b/i.test(lower) || /\bFEAT-\d+\b/i.test(firstLine)) inferredSection = 'Added'
	else if (/^(remove|drop|deprecate)\b/i.test(lower)) inferredSection = 'Deprecated'

	return { type: 'other', scope: null, breaking: isBreaking, description: firstLine, section: inferredSection, raw: firstLine }
}

/** Collects git commit subjects since the latest tag (or last 30 commits if no tags exist). */
export function getCommitsSinceLastTag({ execFn = execSync, cwd = REPO_ROOT } = {}) {
	try {
		const latestTag = String(execFn('git describe --tags --abbrev=0', { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }) || '').trim()
		const logCmd = latestTag ? `git log ${latestTag}..HEAD --pretty=format:%s` : 'git log -n 30 --pretty=format:%s'
		const output = String(execFn(logCmd, { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }) || '')
		return output.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
	} catch {
		try {
			const output = String(execFn('git log -n 30 --pretty=format:%s', { cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }) || '')
			return output.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
		} catch {
			return []
		}
	}
}

/** Generates a Keep-a-Changelog Markdown section from commit messages and release plan items. */
export function generateChangelogSection({
	version = 'Unreleased',
	date = new Date().toISOString().slice(0, 10),
	commits = [],
	releasePlan = []
} = {}) {
	const header = version === 'Unreleased' ? '## [Unreleased]' : `## [${version}] - ${date}`
	const grouped = { 'Breaking Changes': [], Added: [], Changed: [], Deprecated: [], Fixed: [] }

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
		lines.push(`**Packages:** ${releasePlan.map(p => `\`${p.name}@${p.targetVersion || p.currentVersion}\``).join(', ')}`, '')
	}

	let hasEntries = false
	for (const [sectionTitle, items] of Object.entries(grouped)) {
		if (items.length === 0) continue
		hasEntries = true
		lines.push(`### ${sectionTitle}`, ...items, '')
	}
	if (!hasEntries) lines.push('### Changed', '- Maintenance and package release synchronization.', '')
	return lines.join('\n').trimEnd() + '\n'
}

/** Validates root `CHANGELOG.md` structure and completeness before publishing. */
export function validateChangelog(changelogPath, releasePlan = [], options = {}) {
	const { willAutoGenerate = false } = options
	if (!fs.existsSync(changelogPath)) throw new Error(`CHANGELOG validation failed: missing file at ${changelogPath}`)

	const content = fs.readFileSync(changelogPath, 'utf-8')
	if (!/^#\s+Changelog/im.test(content)) throw new Error('CHANGELOG validation failed: missing "# Changelog" title heading.')

	const releaseHeadingMatches = [...content.matchAll(/^##\s+\[([^\]]+)\]/gm)]
	if (releaseHeadingMatches.length === 0) throw new Error('CHANGELOG validation failed: no "## [version]" or "## [Unreleased]" release sections found.')
	if (/TODO|TBD|Lorem ipsum/i.test(content)) throw new Error('CHANGELOG validation failed: unresolved placeholder text detected in CHANGELOG.md.')

	const hasVersionedSection = releaseHeadingMatches.some(m => m[1].toLowerCase() !== 'unreleased')
	if (!hasVersionedSection && !willAutoGenerate) throw new Error('CHANGELOG validation failed: no released version entries found in CHANGELOG.md.')

	const unreleasedMatch = content.match(/^##\s+\[Unreleased\]\s*\n([\s\S]*?)(?=^##\s+\[|(?![\s\S]))/im)
	const unreleasedBody = unreleasedMatch ? unreleasedMatch[1].trim() : ''
	if (!/^[-*]\s+\S+/m.test(content) && !willAutoGenerate) {
		throw new Error('CHANGELOG validation failed: CHANGELOG.md contains no bullet entries describing changes.')
	}

	return {
		valid: true,
		hasUnreleasedContent: /^[-*]\s+\S+/m.test(unreleasedBody),
		releaseSectionsCount: releaseHeadingMatches.length,
		plannedVersions: Array.isArray(releasePlan) ? releasePlan.map(p => p.targetVersion).filter(Boolean) : []
	}
}

/** Inserts or updates a generated release section directly below `## [Unreleased]` in `CHANGELOG.md`. */
export function syncChangelog(
	changelogPath,
	{
		version,
		date = new Date().toISOString().slice(0, 10),
		commits,
		releasePlan = [],
		isDryRun: dryRun = false,
		execFn = execSync,
		cwd = REPO_ROOT
	} = {}
) {
	if (!fs.existsSync(changelogPath)) throw new Error(`Cannot sync changelog: file not found at ${changelogPath}`)

	const resolvedCommits = Array.isArray(commits) ? commits : getCommitsSinceLastTag({ execFn, cwd })
	const resolvedVersion = version || (releasePlan[0]?.targetVersion) || '0.3.0-alpha'
	const section = generateChangelogSection({ version: resolvedVersion, date, commits: resolvedCommits, releasePlan })
	const current = fs.readFileSync(changelogPath, 'utf-8')
	if (current.includes(`## [${resolvedVersion}]`)) return { updated: false, alreadyPresent: true, version: resolvedVersion, section }

	let nextContent
	const unreleasedHeaderRegex = /^##\s+\[Unreleased\][^\n]*\n*/im
	if (unreleasedHeaderRegex.test(current)) {
		nextContent = current.replace(unreleasedHeaderRegex, `## [Unreleased]\n\n${section}\n`)
	} else if (/^#\s+[^\n]*\n+/.test(current)) {
		nextContent = current.replace(/^#\s+[^\n]*\n+/, match => `${match}## [Unreleased]\n\n${section}\n`)
	} else {
		nextContent = `# Changelog\n\n## [Unreleased]\n\n${section}\n${current}`
	}

	if (!dryRun) fs.writeFileSync(changelogPath, nextContent, 'utf-8')
	return { updated: true, alreadyPresent: false, dryRun, version: resolvedVersion, section }
}

/** Synchronizes package versions in root `README.md` and per-package shields.io badges. */
export function syncReadmeVersions(releasePlan, dryRun = false, rootDir = REPO_ROOT) {
	const updatedFiles = []
	if (!Array.isArray(releasePlan) || releasePlan.length === 0) return updatedFiles

	const versionByName = new Map(releasePlan.map(p => [p.name, p.targetVersion]))
	const rootReadmePath = path.join(rootDir, 'README.md')
	if (fs.existsSync(rootReadmePath)) {
		let rootContent = fs.readFileSync(rootReadmePath, 'utf-8')
		let rootChanged = false
		for (const [pkgName, targetVer] of versionByName.entries()) {
			if (!targetVer) continue
			const escapedName = pkgName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
			const nextContent = rootContent.replace(
				new RegExp(`(\\|\\s*\`${escapedName}\`\\s*\\|\\s*\`)([^\`]+)(\`\\s*\\|)`, 'g'),
				`$1${targetVer}$3`
			)
			if (nextContent !== rootContent) {
				rootContent = nextContent
				rootChanged = true
			}
		}
		if (rootChanged) {
			if (!dryRun) fs.writeFileSync(rootReadmePath, rootContent, 'utf-8')
			updatedFiles.push(path.relative(rootDir, rootReadmePath))
		}
	}

	for (const plan of releasePlan) {
		if (!plan.dir || !plan.targetVersion) continue
		const pkgReadmePath = path.join(plan.dir, 'README.md')
		if (!fs.existsSync(pkgReadmePath)) continue
		const badgeVersion = String(plan.targetVersion).replace(/-/g, '--')
		const content = fs.readFileSync(pkgReadmePath, 'utf-8')
		const nextContent = content.replace(
			/(https:\/\/img\.shields\.io\/badge\/version-)([^-\s/]+(?:--[^-\s/]+)*)(-[a-z0-9]+\.svg)/gi,
			`$1${badgeVersion}$3`
		)
		if (nextContent !== content) {
			if (!dryRun) fs.writeFileSync(pkgReadmePath, nextContent, 'utf-8')
			updatedFiles.push(path.relative(rootDir, pkgReadmePath))
		}
	}

	if (updatedFiles.length > 0) {
		const verb = dryRun ? `${c.dim}[dry-run] Sync README versions in` : `${c.green}✅ Synced README versions in`
		console.log(`   ${verb} ${updatedFiles.join(', ')}${c.reset}`)
	}
	return updatedFiles
}

