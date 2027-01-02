import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineBuildConfig } from 'unbuild'

const pkgRoot = fileURLToPath(new URL('.', import.meta.url))

export default defineBuildConfig({
	entries: [
		'src/index'
	],
	alias: {
		'@katlux/mcp-workflow/types': resolve(pkgRoot, 'types.ts')
	},
	failOnWarn: false,
	declaration: true,
	rollup: {
		emitCJS: true,
		output: {
			exports: 'named'
		},
		json: {
			compact: true
		}
	},
	externals: [
		'@katlux/mcp-core',
		'@modelcontextprotocol/sdk',
		'zod'
	]
})

