#!/usr/bin/env node
/**
 * Moves closed/done tasks from todo/{tasks,bugs,debt} into todo/archive/<Target Milestone>/.
 *
 * Usage:
 *   node scripts/archive-closed-tasks.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TODO_DIR = path.join(ROOT, 'todo');
const ARCHIVE_DIR = path.join(TODO_DIR, 'archive');
const SOURCE_DIRS = ['tasks', 'bugs', 'debt'];
const CLOSED_STATUSES = new Set(['done', 'closed']);

const dryRun = process.argv.includes('--dry-run');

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

function getAcceptanceCriteriaLines(content) {
	const headingMatch = /^##\s+(?:\d+\.\s*)?Acceptance Criteria[^\r\n]*\r?\n/im.exec(content);
	if (!headingMatch) return [];
	const afterHeading = content.slice(headingMatch.index + headingMatch[0].length);
	const nextHeading = /^##\s+/m.exec(afterHeading);
	const section = nextHeading ? afterHeading.slice(0, nextHeading.index) : afterHeading;
	return section
		.split(/\r?\n/)
		.filter(line => /^\s*-\s+\[[ xX]\]\s+/.test(line));
}

function getCloseGateIssue(content) {
	const criteriaLines = getAcceptanceCriteriaLines(content);
	if (criteriaLines.length === 0) return 'No acceptance criteria defined';
	if (criteriaLines.some(line => /^\s*-\s+\[\s\]\s+/.test(line))) {
		return 'Unchecked acceptance criteria';
	}
	return null;
}

function main() {
	const moved = [];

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

			const milestone = extractMilestone(content);
			const destDir = milestone ? path.join(ARCHIVE_DIR, milestone, subDir) : path.join(ARCHIVE_DIR, subDir);
			const destPath = path.join(destDir, entry.name);
			if (fs.existsSync(destPath)) {
				console.warn(`[skip] Already exists in archive: ${path.relative(ROOT, destPath)}`);
				continue;
			}

			if (!dryRun) {
				fs.mkdirSync(destDir, { recursive: true });
				fs.renameSync(srcPath, destPath);
			}
			moved.push({ from: path.relative(ROOT, srcPath), to: path.relative(ROOT, destPath), status });
		}
	}

	if (moved.length === 0) {
		console.log('No closed/done tasks found to archive.');
		return;
	}

	const verb = dryRun ? 'Would archive' : 'Archived';
	console.log(`${verb} ${moved.length} task(s):`);
	for (const item of moved) {
		console.log(`  - ${item.from} -> ${item.to} (${item.status})`);
	}
}

main();

