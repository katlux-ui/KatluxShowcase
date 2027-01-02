import { defineBuildConfig } from 'unbuild'

/**
 * This build config compiles the shared composables and utils to proper .mjs/.cjs files
 * so they can be consumed by plain Node packages (like @katlux/providers) via unbuild,
 * alongside the Nuxt runtime .ts files that nuxt-module-build generates.
 */
export default defineBuildConfig({
	failOnWarn: false,
	declaration: true,
	entries: [
		{
			input: './src/vite',
			name: 'vite',
			outDir: './dist',
			declaration: true
		},
		{
			input: './src/vue',
			name: 'vue',
			outDir: './dist',
			declaration: true
		},
		{
			input: './src/runtime/composables/',
			outDir: './dist/compiled/composables'
		},
		{
			input: './src/runtime/utils/',
			outDir: './dist/compiled/utils'
		}
	],
	externals: [
		'@katlux/providers',
		'vue',
		'vite',
		'#app',
		/^\.\/runtime\//,
		/\.vue$/
	],
	rollup: {
		emitCJS: true,
		output: {
			exports: 'named'
		}
	}
})
