import { existsSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { IKatluxViteBlock } from '@katlux/toolkit/types'

/**
 * Vite block descriptor for `@katlux/block-ecommerce`.
 * Pass to `katlux({ blocks: [ecommerce()] })` in `vite.config.ts`.
 */
export function ecommerce(): IKatluxViteBlock {
	const currentDir = dirname(fileURLToPath(import.meta.url))
	const dirName = basename(currentDir)
	const pkgDir = (dirName === 'src' || dirName === 'dist') ? resolve(currentDir, '..') : currentDir
	const srcRuntime = join(pkgDir, 'src', 'runtime')
	const distRuntime = join(pkgDir, 'dist', 'runtime')
	const runtimeDir = dirName === 'dist'
		? (existsSync(distRuntime) ? distRuntime : srcRuntime)
		: (existsSync(srcRuntime) ? srcRuntime : distRuntime)

	return {
		name: 'block-ecommerce',
		packageName: '@katlux/block-ecommerce',
		runtimeDir,
		componentsDir: join(runtimeDir, 'components'),
		ignore: ['**/*.spec.*', '**/*.test.*'],
		aliases: {
			'#block-ecommerce': runtimeDir,
			'@katlux/block-ecommerce/types': join(pkgDir, 'types.ts')
		}
	}
}

export default ecommerce
