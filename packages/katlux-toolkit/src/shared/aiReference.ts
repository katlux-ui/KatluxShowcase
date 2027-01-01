import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

export function hashContent(content: string): string {
	return createHash('sha256').update(content, 'utf-8').digest('hex')
}

export function syncAiReference(rootDir: string, resolve: (...paths: string[]) => string): void {
	const possibleSkillsDirs = [
		resolve('./skills'),
		resolve('../dist/skills'),
		resolve('../../.agents/skills')
	]

	let packagedSkillsDir: string | null = null
	for (const dir of possibleSkillsDirs) {
		if (existsSync(join(dir, 'KATLUX_INDEX.md'))) {
			packagedSkillsDir = dir
			break
		}
	}

	if (!packagedSkillsDir) return

	let packageVersion = '0.0.0'
	try {
		const pkgPath = resolve('../package.json')
		if (existsSync(pkgPath)) {
			packageVersion = JSON.parse(readFileSync(pkgPath, 'utf-8')).version || '0.0.0'
		}
	} catch { /* fall back to default 0.0.0 version */ }

	const agentsDir = resolve(rootDir, '.agents')
	const skillsDir = resolve(agentsDir, 'skills')
	const manifestFile = resolve(skillsDir, '.katlux-manifest.json')
	const versionFile = resolve(skillsDir, '.katlux-version')

	let manifest: { version?: string; hashes?: Record<string, string> } = {}
	if (existsSync(manifestFile)) {
		try {
			manifest = JSON.parse(readFileSync(manifestFile, 'utf-8'))
		} catch { /* ignore corrupt manifest and rebuild */ }
	}
	if (!manifest.hashes) manifest.hashes = {}

	if (existsSync(versionFile) && existsSync(resolve(skillsDir, 'KATLUX_INDEX.md'))) {
		try {
			const recordedVersion = readFileSync(versionFile, 'utf-8').trim()
			if (recordedVersion === packageVersion) {
				return
			}
		} catch { /* ignore unreadable version file and resync */ }
	}

	if (!existsSync(skillsDir)) mkdirSync(skillsDir, { recursive: true })

	let copied = 0
	let skippedUserModified = 0

	function syncDirRecursive(src: string, dest: string, relBase = '') {
		if (!existsSync(dest)) mkdirSync(dest, { recursive: true })
		const entries = readdirSync(src, { withFileTypes: true })
		for (const entry of entries) {
			const relPath = relBase ? `${relBase}/${entry.name}` : entry.name
			if (!relBase && entry.name !== 'KATLUX_INDEX.md' && !entry.name.startsWith('katlux-')) {
				continue
			}

			const srcPath = join(src, entry.name)
			const destPath = join(dest, entry.name)

			if (entry.isDirectory()) {
				syncDirRecursive(srcPath, destPath, relPath)
			} else if (entry.name.endsWith('.md')) {
				const srcContent = readFileSync(srcPath, 'utf-8')
				const newHash = hashContent(srcContent)

				if (existsSync(destPath)) {
					const diskContent = readFileSync(destPath, 'utf-8')
					const diskHash = hashContent(diskContent)
					const prevHash = manifest.hashes?.[relPath]

					if (prevHash && diskHash !== prevHash && diskHash !== newHash) {
						skippedUserModified++
						continue
					}
				}

				writeFileSync(destPath, srcContent, 'utf-8')
				if (!manifest.hashes) manifest.hashes = {}
				manifest.hashes[relPath] = newHash
				copied++
			}
		}
	}

	syncDirRecursive(packagedSkillsDir, skillsDir)

	manifest.version = packageVersion
	writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), 'utf-8')
	writeFileSync(versionFile, packageVersion, 'utf-8')

	if (copied > 0) {
		console.log(`[Katlux] Synced ${copied} AI skill files to .agents/skills/ (enabled via katluxToolkit: { autoAiReference: true })`)
		if (skippedUserModified > 0) {
			console.log(`[Katlux] Preserved ${skippedUserModified} locally modified skill files.`)
		}
	}
}
