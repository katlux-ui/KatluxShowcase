import fs from 'fs';
import path from 'path';

function walkDir(dir, callback) {
	try {
		const files = fs.readdirSync(dir);
		for (const f of files) {
			const dirPath = path.join(dir, f);
			const isDirectory = fs.statSync(dirPath).isDirectory();
			if (isDirectory) {
				if (!['node_modules', '.nuxt', '.git', '.output', 'dist'].includes(f)) {
					walkDir(dirPath, callback);
				}
			} else {
				if (dirPath.endsWith('.ts') || dirPath.endsWith('.vue')) {
					callback(dirPath);
				}
			}
		}
	} catch (err) {
		if (err.code !== 'ENOENT') {
			console.error(`Error reading ${dir}:`, err);
		}
	}
}

const regex = /from\s+['"]@katlux\/providers\/services\/[^'"]+['"]/g;
const regexImport = /import\s*\(\s*['"]@katlux\/providers\/services\/[^'"]+['"]\s*\)/g;

function fixFile(filePath) {
	let content = fs.readFileSync(filePath, 'utf-8');
	let changed = false;
	if (regex.test(content)) {
		content = content.replace(regex, "from '@katlux/providers'");
		changed = true;
	}
	if (regexImport.test(content)) {
		content = content.replace(regexImport, "import('@katlux/providers')");
		changed = true;
	}
	if (changed) {
		fs.writeFileSync(filePath, content);
		console.log(`Updated ${filePath}`);
	}
}

walkDir(path.resolve('./apps'), fixFile);
walkDir(path.resolve('./packages'), fixFile);
