import fs from 'fs'
import path from 'path'

const packages = [
	{
		dir: 'katlux-providers',
		desc: 'Core data calculation and caching providers for the Katlux ecosystem'
	},
	{
		dir: 'katlux-toolkit',
		desc: 'Core UI toolkit and utilities for the Katlux ecosystem'
	},
	{
		dir: 'katlux-preset-modern',
		desc: 'Modern default design preset and styling variables for Katlux components'
	},
	{
		dir: 'katlux-block-ecommerce',
		desc: 'Pre-built eCommerce block components for Katlux toolkit'
	},
	{
		dir: 'katlux-block-charts',
		desc: 'Pre-built charting block components for Katlux toolkit'
	}
]

const basePath = '/home/cagatay/Desktop/projects/KatluxShowcase/packages'

packages.forEach(pkg => {
	const pkgJsonPath = path.join(basePath, pkg.dir, 'package.json')
	if (fs.existsSync(pkgJsonPath)) {
		const data = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'))

		data.version = '0.1.0-alpha.0'
		data.description = pkg.desc
		data.author = 'Katlux'
		data.publishConfig = { access: 'public' }

		// Optional: order properties nicely
		const orderedData = {
			name: data.name,
			version: data.version,
			description: data.description,
			author: data.author,
			license: data.license,
			publishConfig: data.publishConfig,
			...data
		}

		fs.writeFileSync(pkgJsonPath, JSON.stringify(orderedData, null, '\t') + '\n')
		console.log(`Updated ${pkg.dir}/package.json`)
	} else {
		console.error(`Could not find ${pkgJsonPath}`)
	}
})

console.log('Update complete!')
