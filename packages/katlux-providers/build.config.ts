import { defineBuildConfig } from 'unbuild'

export default defineBuildConfig({
	failOnWarn: false,
	externals: [
		'vue',
		'@vue/reactivity',
		'@vue/runtime-core',
		'@vue/shared',
		'#app'
	]
})
