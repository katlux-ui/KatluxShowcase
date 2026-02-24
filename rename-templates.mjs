/**
 * Script to rename UI template components to K components.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEMPLATE_COMPONENTS_DIR = path.join(__dirname, 'packages', 'nui-toolkit', 'templates', 'default', 'components');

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

console.log('--- Phase 1: Renaming template files and directories ---');
renameUItoK(TEMPLATE_COMPONENTS_DIR);
console.log('Done.');
