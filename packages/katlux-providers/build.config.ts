import { defineBuildConfig } from 'unbuild'
import fs from 'node:fs'
import path from 'node:path'

export default defineBuildConfig({
	entries: [
		'src/index',
		{ input: 'services/nuxtAppCompat', name: 'nuxtAppCompat' },
		{ input: 'services/nuxtAppCompat.server', name: 'nuxtAppCompat.server' }
	],
	failOnWarn: false,
	declaration: true,
	rollup: {
		emitCJS: true
	},
	externals: [
		'vue',
		'@vue/reactivity',
		'@vue/runtime-core',
		'@vue/shared',
		'#app',
		'h3',
		'ofetch',
		'@katlux/providers/nuxtAppCompat'
	],
	hooks: {
		'build:done'(ctx) {
			const files = ['index.mjs', 'index.cjs']
			for (const file of files) {
				const filePath = path.join(ctx.options.outDir, file)
				if (fs.existsSync(filePath)) {
					let content = fs.readFileSync(filePath, 'utf8')
					content = content.replace(/import\s+['"]#app['"];?/g, '')
					content = content.replace(/require\(['"]#app['"]\);?/g, '')
					fs.writeFileSync(filePath, content, 'utf8')
					console.log(`[build:done hook] Stripped #app import from ${file}`)
				}
			}
		}
	}
})
