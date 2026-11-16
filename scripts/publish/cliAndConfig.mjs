import fs from 'fs'
import path from 'path'
import readline from 'readline'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(__dirname, '../..')
export const DEFAULT_PACKAGES_DIR = path.join(REPO_ROOT, 'packages')

/** Reads a named `--key val` or `--key=val` CLI argument. */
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

/** Checks whether any of the specified CLI flags are present on `process.argv`. */
export function hasCliFlag(...names) {
	return names.some(name => {
		if (name.startsWith('-')) return process.argv.includes(name)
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

/** Scans all subdirectories in `packages/` that contain a public `package.json`. */
export function getPackages(customDir = DEFAULT_PACKAGES_DIR) {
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
			} catch {
				console.warn(`${c.yellow}⚠️ Warning: Failed to parse ${pkgJsonPath}${c.reset}`)
			}
		}
	}
	return pkgs.filter(p => !p.private)
}

/** Creates an async readline prompt wrapper for interactive CLI steps. */
export function createPrompt() {
	if (process.stdin.isPaused()) process.stdin.resume()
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

