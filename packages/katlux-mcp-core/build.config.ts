import { defineBuildConfig } from 'unbuild'

export default defineBuildConfig({
	entries: [
		'src/index'
	],
	failOnWarn: false,
	declaration: true,
	rollup: {
		emitCJS: true,
		json: {
			compact: true
		}
	},
	externals: [
		'@modelcontextprotocol/sdk',
		'zod'
	]
})

