#!/usr/bin/env node
/**
 * Moves closed/done tasks from todo/{tasks,bugs,debt} into todo/archive/<Target Milestone>/.
 *
 * Usage:
 *   node scripts/archive-closed-tasks.mjs [--dry-run] [--sync-index]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const TODO_DIR = path.join(ROOT, 'todo');
const ARCHIVE_DIR = path.join(TODO_DIR, 'archive');
const SOURCE_DIRS = ['tasks', 'bugs', 'debt'];
const CLOSED_STATUSES = new Set(['done', 'closed']);

const dryRun = process.argv.includes('--dry-run');
const forceSyncIndex = process.argv.includes('--sync-index');

function sanitizeMilestone(milestone) {
	return milestone.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^-+|-+$/g, '') || 'archive';
}

function isDescendantOf(parentDir, candidatePath) {
	const rel = path.relative(path.resolve(parentDir), path.resolve(candidatePath));
	return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

async function loadWorkflowIndexHelpers() {
	const scriptDir = path.dirname(fileURLToPath(import.meta.url));
	const distPath = path.resolve(scriptDir, '../packages/katlux-mcp-workflow/dist/index.mjs');
	if (fs.existsSync(distPath)) {
		const mod = await import(pathToFileURL(distPath).href);
		if (typeof mod.syncTodoIndex === 'function' && typeof mod.syncArchiveMilestoneIndex === 'function') {
			return {
				syncTodoIndex: mod.syncTodoIndex,
				syncArchiveMilestoneIndex: mod.syncArchiveMilestoneIndex
			};
		}
	}
	const srcPath = path.resolve(scriptDir, '../packages/katlux-mcp-workflow/src/index.ts');
	if (fs.existsSync(srcPath)) {
		const { createJiti } = await import('jiti');
		const jiti = createJiti(import.meta.url, { interopDefault: false });
		const srcMod = await jiti.import(srcPath);
		if (typeof srcMod?.syncTodoIndex === 'function' && typeof srcMod?.syncArchiveMilestoneIndex === 'function') {
			return {
				syncTodoIndex: srcMod.syncTodoIndex,
				syncArchiveMilestoneIndex: srcMod.syncArchiveMilestoneIndex
			};
		}
	}
	throw new Error(
		'Could not load syncTodoIndex / syncArchiveMilestoneIndex from @katlux/mcp-workflow. ' +
		'Run `npm run build -w @katlux/mcp-workflow` and retry.'
	);
}

function extractStatus(content) {
	// Match Markdown metadata: - **Status**: `[x] CLOSED` or `[x] DONE`
	const mdMatch = content.match(/^-\s+\*\*Status\*\*:\s*`?\[[^\]]*\]\s*([a-zA-Z0-9_-]+)`?/m);
	if (mdMatch) return mdMatch[1].toLowerCase();

	// Fallback: YAML frontmatter status: done | closed
	const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (!fmMatch) return null;
	const statusMatch = fmMatch[1].match(/^status:\s*['"]?([a-zA-Z0-9_-]+)['"]?\s*$/m);
	return statusMatch ? statusMatch[1].toLowerCase() : null;
}

function extractMilestone(content) {
	const mdMatch = content.match(/^-\s+\*\*Target Milestone\*\*:\s*`?([^`\r\n]+?)`?\s*$/m);
	if (mdMatch) return mdMatch[1].trim();
	return null;
}

function getSectionBody(content, headingRegex) {
	const headingMatch = headingRegex.exec(content);
	if (!headingMatch) return null;
	const afterHeading = content.slice(headingMatch.index + headingMatch[0].length);
	const nextHeading = /^##\s+/m.exec(afterHeading);
	return nextHeading ? afterHeading.slice(0, nextHeading.index) : afterHeading;
}

function getCheckboxLines(section) {
	if (!section) return [];
	return section
		.split(/\r?\n/)
		.filter(line => /^\s*-\s+\[[ xX]\]\s+/.test(line));
}

function getCloseGateIssue(content) {
	const criteriaSection = getSectionBody(content, /^##\s+(?:\d+\.\s*)?Acceptance Criteria[^\r\n]*\r?\n/im);
	const criteriaLines = getCheckboxLines(criteriaSection);
	if (criteriaLines.length === 0) return 'No acceptance criteria defined';
	if (criteriaLines.some(line => /^\s*-\s+\[\s\]\s+/.test(line))) {
		return 'Unchecked acceptance criteria';
	}

	const subtasksSection = getSectionBody(content, /^##\s+(?:\d+\.\s*)?Subtasks[^\r\n]*\r?\n/im);
	const subtaskLines = getCheckboxLines(subtasksSection);
	if (subtaskLines.some(line => /^\s*-\s+\[\s\]\s+/.test(line))) {
		return 'Open subtasks remain';
	}
	if (subtaskLines.some(line => /\(`(?:\[ \] TODO|\[~\] IN PROGRESS|PAUSED \(Feature Freeze\))`\)/i.test(line))) {
		return 'Open subtasks remain';
	}

	const notesSection = getSectionBody(content, /^##\s+(?:\d+\.\s*)?Notes[^\r\n]*\r?\n/im);
	const cleanedNotes = notesSection ? notesSection.replace(/^\s*---\s*$/gm, '').trim() : '';
	if (!cleanedNotes) {
		return 'Missing verification notes';
	}

	return null;
}

async function main() {
	const moved = [];
	const affectedMilestones = new Set();

	for (const subDir of SOURCE_DIRS) {
		const dirPath = path.join(TODO_DIR, subDir);
		if (!fs.existsSync(dirPath)) continue;

		for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
			if (!entry.isFile() || !entry.name.endsWith('.md')) continue;

			const srcPath = path.join(dirPath, entry.name);
			const content = fs.readFileSync(srcPath, 'utf8');
			const status = extractStatus(content);

			if (!status || !CLOSED_STATUSES.has(status)) continue;

			const gateIssue = getCloseGateIssue(content);
			if (gateIssue) {
				console.warn(`[skip] ${gateIssue} in ${path.relative(ROOT, srcPath)}`);
				continue;
			}

			const rawMilestone = extractMilestone(content);
			const safeMilestone = rawMilestone ? sanitizeMilestone(rawMilestone) : null;
			const destDir = safeMilestone ? path.join(ARCHIVE_DIR, safeMilestone, subDir) : path.join(ARCHIVE_DIR, subDir);
			const destPath = path.join(destDir, entry.name);
			if (!isDescendantOf(ARCHIVE_DIR, destPath)) {
				console.warn(`[skip] Invalid archive destination: ${path.relative(ROOT, destPath)}`);
				continue;
			}
			if (fs.existsSync(destPath)) {
				console.warn(`[skip] Already exists in archive: ${path.relative(ROOT, destPath)}`);
				continue;
			}

			if (!dryRun) {
				fs.mkdirSync(destDir, { recursive: true });
				fs.renameSync(srcPath, destPath);
			}
			if (safeMilestone) affectedMilestones.add(safeMilestone);
			moved.push({ from: path.relative(ROOT, srcPath), to: path.relative(ROOT, destPath), status, milestone: safeMilestone });
		}
	}

	if (moved.length === 0 && !forceSyncIndex) {
		console.log('No closed/done tasks found to archive.');
		return;
	}

	if (moved.length > 0) {
		const verb = dryRun ? 'Would archive' : 'Archived';
		console.log(`${verb} ${moved.length} task(s):`);
		for (const item of moved) {
			console.log(`  - ${item.from} -> ${item.to} (${item.status})`);
		}
	}

	if (!dryRun && (moved.length > 0 || forceSyncIndex)) {
		const { syncTodoIndex, syncArchiveMilestoneIndex } = await loadWorkflowIndexHelpers();

		if (forceSyncIndex && fs.existsSync(ARCHIVE_DIR)) {
			for (const entry of fs.readdirSync(ARCHIVE_DIR, { withFileTypes: true })) {
				if (entry.isDirectory() && fs.existsSync(path.join(ARCHIVE_DIR, entry.name, 'INDEX.md'))) {
					affectedMilestones.add(entry.name);
				}
			}
		}

		for (const milestone of Array.from(affectedMilestones).sort()) {
			syncArchiveMilestoneIndex(ROOT, milestone);
			console.log(`Updated todo/archive/${milestone}/INDEX.md`);
		}

		if (fs.existsSync(path.join(TODO_DIR, 'INDEX.md'))) {
			syncTodoIndex(ROOT);
			console.log('Updated todo/INDEX.md');
		}
	}
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : String(err));
	process.exit(1);
});

