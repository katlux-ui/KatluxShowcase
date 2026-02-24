/**
 * Script to rename UI components to K components and fix references.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NUI_TOOLKIT_COMPONENTS_DIR = path.join(__dirname, 'packages', 'nui-toolkit', 'components');

const targetDirsToSearchAndReplace = [
	path.join(__dirname, 'packages'),
	path.join(__dirname, 'components'), // Root components
	path.join(__dirname, 'pages'),
	path.join(__dirname, 'layouts'),
	path.join(__dirname, 'server'),
	path.join(__dirname, 'app.vue'),
	path.join(__dirname, 'app.config.ts'),
	path.join(__dirname, 'nuxt.config.ts')
];

// Helper to rename files and directories bottom-up
function renameUItoK(dirPath) {
	if (!fs.existsSync(dirPath)) return;
	const items = fs.readdirSync(dirPath);

	for (const item of items) {
		const fullPath = path.join(dirPath, item);
		const stat = fs.statSync(fullPath);

		if (stat.isDirectory()) {
			renameUItoK(fullPath);
		}

		// Rename if it starts with 'UI' and is followed by an uppercase letter
		if (/^UI[A-Z]/.test(item)) {
			const newItemName = 'K' + item.substring(2);
			const newPath = path.join(dirPath, newItemName);
			console.log(`Renaming: ${item} -> ${newItemName}`);
			fs.renameSync(fullPath, newPath);
		}
	}
}

console.log('--- Phase 1: Renaming files and directories ---');
renameUItoK(NUI_TOOLKIT_COMPONENTS_DIR);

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

		// Replace <UI... to <K...
		const tagRegex = /(<\/?)UI([A-Z][a-zA-Z0-9]*)/g;
		if (tagRegex.test(content)) {
			content = content.replace(tagRegex, '$1K$2');
			hasChanges = true;
		}

		// Replace UIComponent to KComponent (word boundary)
		const wordRegex = /\bUI([A-Z][a-zA-Z0-9]*)\b/g;
		if (wordRegex.test(content)) {
			content = content.replace(wordRegex, 'K$1');
			hasChanges = true;
		}

		// Replace CSS class prefix ui- to k-
		const classRegex = /\bui-([a-z0-9\-]+)\b/g;
		if (classRegex.test(content)) {
			content = content.replace(classRegex, 'k-$1');
			hasChanges = true;
		}

		if (hasChanges) {
			console.log(`Updated references in: ${targetPath}`);
			fs.writeFileSync(targetPath, content, 'utf-8');
		}
	}
}

console.log('\n--- Phase 2: Updating references ---');
for (const target of targetDirsToSearchAndReplace) {
	searchAndReplaceInFiles(target);
}

console.log('\nDone.');
