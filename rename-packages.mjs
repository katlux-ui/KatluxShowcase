/**
 * Script to rename packages from nui- to katlux- and update references.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PACKAGES_DIR = path.join(__dirname, 'packages');

const targetDirsToSearchAndReplace = [
	path.join(__dirname, 'packages'),
	path.join(__dirname, 'components'),
	path.join(__dirname, 'pages'),
	path.join(__dirname, 'layouts'),
	path.join(__dirname, 'server'),
	path.join(__dirname, 'app.vue'),
	path.join(__dirname, 'app.config.ts'),
	path.join(__dirname, 'nuxt.config.ts'),
	path.join(__dirname, 'package.json')
];

console.log('--- Phase 1: Renaming directories ---');
if (fs.existsSync(PACKAGES_DIR)) {
	const items = fs.readdirSync(PACKAGES_DIR);
	for (const item of items) {
		if (item.startsWith('nui-')) {
			const newItemName = item.replace(/^nui-/, 'katlux-');
			const oldPath = path.join(PACKAGES_DIR, item);
			const newPath = path.join(PACKAGES_DIR, newItemName);
			console.log(`Renaming directory: ${item} -> ${newItemName}`);
			fs.renameSync(oldPath, newPath);
		}
	}
}

// Helper for Search and Replace
function searchAndReplaceInFiles(targetPath) {
	if (!fs.existsSync(targetPath)) return;
	const stat = fs.statSync(targetPath);

	if (stat.isDirectory()) {
		const items = fs.readdirSync(targetPath);
		for (const item of items) {
			if (item === 'node_modules' || item === '.git' || item === '.nuxt' || item === '.output') continue;
			searchAndReplaceInFiles(path.join(targetPath, item));
		}
	} else {
		// Only process text files
		if (!/\.(vue|ts|js|mjs|md|json)$/.test(targetPath)) return;

		let content = fs.readFileSync(targetPath, 'utf-8');
		let hasChanges = false;

		// Replace @nui/ with @katlux/
		const nsRegex = /@nui\//g;
		if (nsRegex.test(content)) {
			content = content.replace(nsRegex, '@katlux/');
			hasChanges = true;
		}

		// Replace nui- with katlux- (for imports paths mainly)
		const prefixRegex = /nui-/g;
		if (prefixRegex.test(content)) {
			content = content.replace(prefixRegex, 'katlux-');
			hasChanges = true;
		}

		if (hasChanges) {
			console.log(`Updated references in: ${targetPath}`);
			fs.writeFileSync(targetPath, content, 'utf-8');
		}
	}
}

console.log('\n--- Phase 2: Updating package and module references ---');
for (const target of targetDirsToSearchAndReplace) {
	// we update the target array just in case we renamed it in Phase 1 and we're scanning packages
	if (target === path.join(__dirname, 'packages')) {
		const pkgs = fs.readdirSync(PACKAGES_DIR);
		for (const pkg of pkgs) {
			searchAndReplaceInFiles(path.join(PACKAGES_DIR, pkg));
		}
	} else {
		searchAndReplaceInFiles(target);
	}
}

console.log('\nDone.');
