import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { inferParentTaskId, migrateActiveTasks, parseTaskMarkdown } from '@katlux/mcp-workflow'

const tempDirs: string[] = []

function makeWorkspace(): string {
	const dir = mkdtempSync(join(process.cwd(), '.tmp-migrate-test-'))
	mkdirSync(join(dir, 'todo', 'tasks'), { recursive: true })
	mkdirSync(join(dir, 'todo', 'archive'), { recursive: true })
	tempDirs.push(dir)
	return dir
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop()!
		rmSync(dir, { recursive: true, force: true })
	}
})

describe('inferParentTaskId', () => {
	it('extracts parent ID from subtask IDs', () => {
		expect(inferParentTaskId('TASK-277-01')).toBe('TASK-277')
		expect(inferParentTaskId('DEBT-042-03')).toBe('DEBT-042')
		expect(inferParentTaskId('TASK-277')).toBeNull()
	})
})

describe('migrateActiveTasks', () => {
	it('backfills parentId on subtasks and ## Subtasks on parents idempotently', () => {
		const cwd = makeWorkspace()
		const tasksDir = join(cwd, 'todo', 'tasks')

		const parentPath = join(tasksDir, 'TASK-277-umbrella.md')
		writeFileSync(
			parentPath,
			[
				'# [TASK-277] Umbrella feature',
				'',
				'- **Status**: `[~] IN PROGRESS`',
				'- **Priority**: `P1 (High)`',
				'- **Assignee**: Unassigned',
				'',
				'---',
				'',
				'## 1. Objective',
				'',
				'Deliver the umbrella feature.',
				'',
				'---',
				'',
				'## 2. Scope & Requirements',
				'',
				'- Coordinate subtasks.',
				'',
				'---',
				'',
				'## 3. Acceptance Criteria',
				'',
				'- [ ] All subtasks complete'
			].join('\n'),
			'utf-8'
		)

		const sub1Path = join(tasksDir, 'TASK-277-01-first.md')
		writeFileSync(
			sub1Path,
			[
				'# [TASK-277-01] First part',
				'',
				'- **Status**: `[x] CLOSED`',
				'- **Priority**: `P1 (High)`',
				'- **Assignee**: Unassigned',
				'',
				'---',
				'',
				'## 1. Objective',
				'',
				'First part objective.',
				'',
				'---',
				'',
				'## 2. Scope & Requirements',
				'',
				'- Build first part.',
				'',
				'---',
				'',
				'## 3. Acceptance Criteria',
				'',
				'- [x] Done'
			].join('\n'),
			'utf-8'
		)

		const sub2Path = join(tasksDir, 'TASK-277-02-second.md')
		writeFileSync(
			sub2Path,
			[
				'# [TASK-277-02] Second part',
				'',
				'- **Status**: `[ ] TODO`',
				'- **Priority**: `P2 (Medium)`',
				'- **Assignee**: Unassigned',
				'',
				'---',
				'',
				'## 1. Objective',
				'',
				'Second part objective.',
				'',
				'---',
				'',
				'## 2. Scope & Requirements',
				'',
				'- Build second part.',
				'',
				'---',
				'',
				'## 3. Acceptance Criteria',
				'',
				'- [ ] Implement second part'
			].join('\n'),
			'utf-8'
		)

		// Dry run does not mutate files
		const dryRun = migrateActiveTasks(cwd, { dryRun: true })
		expect(dryRun.dryRun).toBe(true)
		expect(dryRun.scanned).toBe(3)
		expect(dryRun.updated).toBe(3)
		expect(readFileSync(sub1Path, 'utf-8')).not.toContain('**Parent Task**')

		// Real migration writes parentId and ## Subtasks
		const first = migrateActiveTasks(cwd)
		expect(first.updated).toBe(3)

		const parsedSub1 = parseTaskMarkdown(readFileSync(sub1Path, 'utf-8'), sub1Path, cwd)
		expect(parsedSub1.parentId).toBe('TASK-277')

		const parsedSub2 = parseTaskMarkdown(readFileSync(sub2Path, 'utf-8'), sub2Path, cwd)
		expect(parsedSub2.parentId).toBe('TASK-277')

		const parsedParent = parseTaskMarkdown(readFileSync(parentPath, 'utf-8'), parentPath, cwd)
		expect(parsedParent.subtasks).toEqual([
			{ id: 'TASK-277-01', title: 'First part', status: '[x] CLOSED' },
			{ id: 'TASK-277-02', title: 'Second part', status: '[ ] TODO' }
		])
		expect(parsedParent.problem).toBe('Deliver the umbrella feature.')

		// Second run is a no-op (idempotent)
		const second = migrateActiveTasks(cwd)
		expect(second.updated).toBe(0)
		expect(second.changes).toEqual([])
	})
})
