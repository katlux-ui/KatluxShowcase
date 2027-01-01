import { existsSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { IKatluxVitePreset } from '@katlux/toolkit/types'

export type { IKatluxVitePreset }

/**
 * Vite descriptor for `@katlux/preset-glassmorphic` in standalone Vue 3 applications.
 */
export function glassmorphic(): IKatluxVitePreset {
	const currentDir = dirname(fileURLToPath(import.meta.url))
	const dirName = basename(currentDir)
	const pkgDir = (dirName === 'src' || dirName === 'dist') ? resolve(currentDir, '..') : currentDir
	const srcRuntime = join(pkgDir, 'src', 'runtime')
	const distRuntime = join(pkgDir, 'dist', 'runtime')
	const runtimeDir = dirName === 'dist'
		? (existsSync(distRuntime) ? distRuntime : srcRuntime)
		: (existsSync(srcRuntime) ? srcRuntime : distRuntime)
	const scssPath = join(runtimeDir, 'assets/scss/index.scss')
	const cssPath = join(runtimeDir, 'assets/scss/index.css')

	return {
		name: 'glassmorphic',
		packageName: '@katlux/preset-glassmorphic',
		runtimeDir,
		cssPath: existsSync(scssPath) ? scssPath : (existsSync(cssPath) ? cssPath : undefined),
		componentsDir: existsSync(join(runtimeDir, 'components')) ? join(runtimeDir, 'components') : undefined,
		componentPrefix: 'PresetGlassmorphic'
	}
}

export default glassmorphic
