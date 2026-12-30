import { defineBuildConfig } from 'unbuild'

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
		}
	],
	externals: [
		'#app',
		'@katlux/toolkit',
		'@katlux/toolkit/types',
		'@katlux/providers',
		'vue',
		'vite',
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
