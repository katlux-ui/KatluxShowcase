import fs from 'fs'
import path from 'path'

const packages = [
	'katlux-providers',
	'katlux-toolkit',
	'katlux-preset-modern',
	'katlux-block-ecommerce',
	'katlux-block-charts'
]

const basePath = '/home/cagatay/Desktop/projects/KatluxShowcase/packages'

packages.forEach(pkg => {
	const pkgJsonPath = path.join(basePath, pkg, 'package.json')
	if (fs.existsSync(pkgJsonPath)) {
		const data = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'))

		// Set the files array so NPM only packages the correct directories
		data.files = ['dist']

		fs.writeFileSync(pkgJsonPath, JSON.stringify(data, null, '\t') + '\n')
		console.log(`Added files array to ${pkg}/package.json`)
	} else {
		console.error(`Could not find ${pkgJsonPath}`)
	}
})

console.log('Update complete!')
