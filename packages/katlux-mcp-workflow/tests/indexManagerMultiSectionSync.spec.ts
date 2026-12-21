import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setTestServerRoot } from '@katlux/mcp-core'
import { parseTodoIndexRows, syncTodoIndex } from '../src/indexManager.js'
import { handleWorkflowInspect } from '../src/tools/workflowInspect.js'

const MULTI_SECTION_INDEX = `# Katlux Task & Engineering Index

---

## 1. Feature Backlog

| ID | Status | Target Milestone | Component / Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| \`[TASK-001]\` | \`PAUSED (Feature Freeze)\` | \`v0.4.0-alpha\` | \`@katlux/toolkit\` | Existing Feature | [TASK-001](tasks/TASK-001-existing-feature.md) |

---

## 2. Active Bugs & Defects

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| *(None)* | — | — | — | — |

---

## 3. Active Technical Debt

| ID | Priority | Package | Title | Spec File |
| :--- | :--- | :--- | :--- | :--- |
| *(None)* | — | — | — | — |
`

function writeTaskSpec(
	tasksDir: string,
	filename: string,
	id: string,
	title: string,
	priority: string,
	status: string,
	component: string,
	milestone = 'v0.6.0-alpha'
) {
	writeFileSync(
		join(tasksDir, filename),
		[
			`# [${id}] ${title}`,
			'',
			`- **Priority**: ${priority}`,
			`- **Status**: \`${status}\``,
			`- **Target Milestone**: \`${milestone}\``,
			`- **Component / Package**: ${component}`,
			''
		].join('\n'),
		'utf-8'
	)
}

describe('syncTodoIndex multi-section routing', () => {
	let workspaceRoot: string
	let tasksDir: string
	let indexPath: string

	beforeEach(() => {
		workspaceRoot = mkdtempSync(join(tmpdir(), 'katlux-idx-'))
		tasksDir = join(workspaceRoot, 'todo', 'tasks')
		indexPath = join(workspaceRoot, 'todo', 'INDEX.md')
		mkdirSync(tasksDir, { recursive: true })
		writeFileSync(join(workspaceRoot, 'package.json'), JSON.stringify({ name: 'test-ws' }), 'utf-8')
		setTestServerRoot(workspaceRoot)
	})

	afterEach(() => {
		rmSync(workspaceRoot, { recursive: true, force: true })
	})

	it('routes TASK and RFC to Feature Backlog, BUG to Active Bugs, and DEBT to Active Technical Debt', async () => {
		writeFileSync(indexPath, MULTI_SECTION_INDEX, 'utf-8')
		writeTaskSpec(tasksDir, 'TASK-001-existing-feature.md', 'TASK-001', 'Existing Feature', 'P2', '[ ] TODO', '`@katlux/toolkit`')
		writeTaskSpec(tasksDir, 'RFC-002-new-architecture.md', 'RFC-002', 'New Architecture', 'P1', '[ ] TODO', '`@katlux/providers`')
		writeTaskSpec(
			tasksDir,
			'BUG-003-fix-crash.md',
			'BUG-003',
			'Fix crash | edge case',
			'P1',
			'[ ] TODO',
			'`@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/src/indexManager.ts`)'
		)
		writeTaskSpec(tasksDir, 'DEBT-004-cleanup-legacy.md', 'DEBT-004', 'Cleanup legacy helper', 'P3', '[ ] TODO', '`@katlux/mcp-core`')

		syncTodoIndex(workspaceRoot)

		const updated = readFileSync(indexPath, 'utf-8')
		const section1 = updated.split('## 2. Active Bugs & Defects')[0]
		const section2 = updated.split('## 2. Active Bugs & Defects')[1].split('## 3. Active Technical Debt')[0]
		const section3 = updated.split('## 3. Active Technical Debt')[1]

		expect(section1).toContain('`[TASK-001]`')
		expect(section1).toContain('`PAUSED (Feature Freeze)`')
		expect(section1).toContain('`[RFC-002]`')
		expect(section1).not.toContain('BUG-003')
		expect(section1).not.toContain('DEBT-004')
		expect(section1).not.toContain('*(None)*')

		expect(section2).toContain('| `[BUG-003]` | P1 (High) | `@katlux/mcp-workflow` | Fix crash \\| edge case | [BUG-003](tasks/BUG-003-fix-crash.md) |')
		expect(section2).not.toContain('*(None)*')
		expect(section2).not.toContain('TASK-001')

		expect(section3).toContain('| `[DEBT-004]` | P3 (Low) | `@katlux/mcp-core` | Cleanup legacy helper | [DEBT-004](tasks/DEBT-004-cleanup-legacy.md) |')
		expect(section3).not.toContain('*(None)*')

		const parsedRows = parseTodoIndexRows(updated)
		expect(parsedRows.map(r => r.id)).toEqual(['TASK-001', 'RFC-002', 'BUG-003', 'DEBT-004'])

		const doctorResult = await handleWorkflowInspect({ action: 'doctor', cwd: workspaceRoot })
		expect(doctorResult.content[0].text).not.toMatch(/INDEX_METADATA_MISMATCH.*(?:BUG-003|DEBT-004|RFC-002)/)
		expect(doctorResult.content[0].text).not.toContain('INDEX_MISSING_TASK')
	})

	it('renders *(None)* placeholders for empty sections', () => {
		writeFileSync(indexPath, MULTI_SECTION_INDEX, 'utf-8')
		writeTaskSpec(tasksDir, 'BUG-010-only-bug.md', 'BUG-010', 'Only active bug', 'P2', '[ ] TODO', '`@katlux/toolkit`')

		syncTodoIndex(workspaceRoot)

		const updated = readFileSync(indexPath, 'utf-8')
		const section1 = updated.split('## 2. Active Bugs & Defects')[0]
		const section2 = updated.split('## 2. Active Bugs & Defects')[1].split('## 3. Active Technical Debt')[0]
		const section3 = updated.split('## 3. Active Technical Debt')[1]

		expect(section1).toContain('| *(None)* | — | — | — | — | — |')
		expect(section2).toContain('`[BUG-010]`')
		expect(section2).not.toContain('*(None)*')
		expect(section3).toContain('| *(None)* | — | — | — | — |')

		rmSync(join(tasksDir, 'BUG-010-only-bug.md'))
		syncTodoIndex(workspaceRoot)

		const allEmpty = readFileSync(indexPath, 'utf-8')
		expect(allEmpty.split('## 2. Active Bugs & Defects')[0]).toContain('| *(None)* | — | — | — | — | — |')
		expect(allEmpty.split('## 2. Active Bugs & Defects')[1].split('## 3. Active Technical Debt')[0]).toContain('| *(None)* | — | — | — | — |')
		expect(allEmpty.split('## 3. Active Technical Debt')[1]).toContain('| *(None)* | — | — | — | — |')
	})

	it('falls back to Section 1 when Section 2 and Section 3 headings are absent', () => {
		const singleSectionIndex = [
			'# Index',
			'',
			'## 1. Feature Backlog',
			'',
			'| ID | Status | Target Milestone | Component / Package | Title | Spec File |',
			'| :--- | :--- | :--- | :--- | :--- | :--- |',
			'| *(None)* | — | — | — | — | — |',
			''
		].join('\n')
		writeFileSync(indexPath, singleSectionIndex, 'utf-8')
		writeTaskSpec(tasksDir, 'BUG-020-fallback.md', 'BUG-020', 'Fallback bug', 'P2', '[ ] TODO', '`@katlux/toolkit`')

		syncTodoIndex(workspaceRoot)

		const updated = readFileSync(indexPath, 'utf-8')
		expect(updated).toContain('`[BUG-020]`')
		expect(updated).not.toContain('*(None)*')
	})
})
