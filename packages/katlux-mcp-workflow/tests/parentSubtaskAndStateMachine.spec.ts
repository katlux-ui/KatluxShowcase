import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTestServerRoot } from '@katlux/mcp-core'
import { parseTaskMarkdown, serializeCanonicalTask } from '../src/parser.js'
import { handleWorkflowTask } from '../src/tools/workflowTask.js'
import { handleWorkflowInit } from '../src/tools/workflowInit.js'
import type { IParsedTask } from '@katlux/mcp-workflow/types'

describe('parentSubtaskAndStateMachine', () => {
	let workspaceDir: string

	beforeEach(() => {
		workspaceDir = mkdtempSync(join(tmpdir(), 'katlux-wf-state-'))
		setTestServerRoot(workspaceDir)
		handleWorkflowInit({ cwd: workspaceDir, projectName: 'Test Project' })
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		rmSync(workspaceDir, { recursive: true, force: true })
	})

	it('round-trips parentId and ## Subtasks section in parser and serializer', () => {
		const parent: IParsedTask = {
			id: 'TASK-001',
			prefix: 'TASK',
			numericId: 1,
			title: 'Parent Epic',
			filePath: join(workspaceDir, 'todo/tasks/TASK-001-parent-epic.md'),
			relPath: 'todo/tasks/TASK-001-parent-epic.md',
			priority: 'P1 (High)',
			created: '2026-01-01',
			status: '[~] IN PROGRESS',
			statusIsCanonical: true,
			problem: 'Coordinate child work.',
			scope: '- Track subtasks.',
			subtasks: [
				{ id: 'TASK-001-01', title: 'First child', status: '[x] CLOSED' },
				{ id: 'TASK-001-02', title: 'Second child', status: '[~] IN PROGRESS' },
				{ id: 'TASK-001-03', title: 'Third child', status: '[ ] TODO' }
			],
			acceptanceCriteria: [
				{ index: 0, checked: true, text: 'First done' },
				{ index: 1, checked: false, text: 'Second done' }
			],
			extraSections: [],
			legacyFormat: false,
			formatIssues: [],
			backtickPaths: []
		}

		const serializedParent = serializeCanonicalTask(parent)
		expect(serializedParent).toContain('## 3. Subtasks')
		expect(serializedParent).toContain('- [x] **TASK-001-01**: First child (`[x] CLOSED`)')
		expect(serializedParent).toContain('- [~] **TASK-001-02**: Second child (`[~] IN PROGRESS`)')
		expect(serializedParent).toContain('- [ ] **TASK-001-03**: Third child (`[ ] TODO`)')

		const reparsedParent = parseTaskMarkdown(serializedParent, parent.filePath, parent.relPath)
		expect(reparsedParent.subtasks).toEqual(parent.subtasks)
		expect(reparsedParent.acceptanceCriteria).toHaveLength(2)

		const child: IParsedTask = {
			...parent,
			id: 'TASK-001-01',
			title: 'First child',
			parentId: 'TASK-001',
			subtasks: undefined
		}
		const serializedChild = serializeCanonicalTask(child)
		expect(serializedChild).toContain('- **Parent Task**: `TASK-001`')

		const reparsedChild = parseTaskMarkdown(serializedChild, child.filePath, child.relPath)
		expect(reparsedChild.parentId).toBe('TASK-001')
	})

	it('syncs subtask creation and status updates into parent ## Subtasks section', () => {
		const createParent = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'create',
				prefix: 'TASK',
				title: 'Parent Feature',
				problem: 'Parent objective.',
				scope: '- Child tasks.',
				acceptanceCriteria: ['All child tasks finished']
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(createParent.isError).toBeFalsy()

		const createSub = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'create',
				prefix: 'TASK',
				parentId: 'TASK-001',
				title: 'Child Step',
				problem: 'Child objective.',
				scope: '- Implement step.',
				acceptanceCriteria: ['Step implemented', 'Step tested']
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(createSub.isError).toBeFalsy()

		const parentPath = join(workspaceDir, 'todo/tasks/TASK-001-parent-feature.md')
		let parentRaw = readFileSync(parentPath, 'utf-8')
		expect(parentRaw).toContain('**TASK-001-01**: Child Step (`[ ] TODO`)')

		// Checking 1 of 2 criteria auto-moves subtask to IN PROGRESS and syncs parent
		const partialUpdate = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'update',
				id: 'TASK-001-01',
				criteriaUpdates: [{ index: 0, checked: true }]
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(partialUpdate.isError).toBeFalsy()
		parentRaw = readFileSync(parentPath, 'utf-8')
		expect(parentRaw).toContain('**TASK-001-01**: Child Step (`[~] IN PROGRESS`)')

		// Checking final criterion auto-closes subtask and syncs parent (requires verification notes when allowExec is false)
		const completeUpdate = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'update',
				id: 'TASK-001-01',
				criteriaUpdates: [{ index: 1, checked: true }],
				notes: 'Verified subtask step and tests.'
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(completeUpdate.isError).toBeFalsy()
		parentRaw = readFileSync(parentPath, 'utf-8')
		expect(parentRaw).toContain('**TASK-001-01**: Child Step (`[x] CLOSED`)')
	})

	it('enforces criteria-to-status invariants, auto-close, open-subtask block, and reopen on uncheck', () => {
		handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'create',
				prefix: 'TASK',
				title: 'Stateful Item',
				problem: 'Test transitions.',
				scope: '- Check invariants.',
				acceptanceCriteria: ['Criterion A', 'Criterion B']
			},
			workspaceDir,
			{ allowExec: false }
		)

		// Check 1 of 2 criteria -> auto-transitions to IN PROGRESS
		const checkFirst = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'update',
				id: 'TASK-001',
				criteriaUpdates: [{ index: 0, checked: true }]
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(checkFirst.isError).toBeFalsy()
		expect(checkFirst.content[0].text).toContain('`[~] IN PROGRESS`')

		// With 1/2 checked, setting status to TODO is rejected
		const badTodo = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'transition',
				id: 'TASK-001',
				status: '[ ] TODO'
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(badTodo.isError).toBe(true)

		// With 1/2 checked, PAUSED is allowed
		const paused = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'transition',
				id: 'TASK-001',
				status: 'PAUSED (Feature Freeze)'
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(paused.isError).toBeFalsy()

		// Check 2nd criterion without notes -> auto-close deferred, stays IN PROGRESS when allowExec is false
		const deferredAutoCloseNoNotes = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'update',
				id: 'TASK-001',
				criteriaUpdates: [{ index: 1, checked: true }]
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(deferredAutoCloseNoNotes.isError).toBeFalsy()
		expect(deferredAutoCloseNoNotes.content[0].text).toContain('`[~] IN PROGRESS`')
		expect(deferredAutoCloseNoNotes.content[0].text).toContain('Auto-close deferred')

		// Check 2nd criterion with verification notes -> all checked auto-closes
		const autoClosed = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'update',
				id: 'TASK-001',
				criteriaUpdates: [{ index: 1, checked: true }],
				notes: 'Verified both criteria.'
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(autoClosed.isError).toBeFalsy()
		expect(autoClosed.content[0].text).toContain('`[x] CLOSED`')

		// Unchecking a criterion on a CLOSED task reopens it to IN PROGRESS
		const reopened = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'update',
				id: 'TASK-001',
				criteriaUpdates: [{ index: 1, checked: false }]
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(reopened.isError).toBeFalsy()
		expect(reopened.content[0].text).toContain('`[~] IN PROGRESS`')

		// Add an open subtask; checking all parent criteria must NOT auto-close while subtask is open
		handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'create',
				prefix: 'TASK',
				parentId: 'TASK-001',
				title: 'Blocking Subtask',
				problem: 'Blocks close.',
				scope: '- Stay open.',
				acceptanceCriteria: ['Subtask criterion']
			},
			workspaceDir,
			{ allowExec: false }
		)

		const blockedAutoClose = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'update',
				id: 'TASK-001',
				criteriaUpdates: [{ index: 1, checked: true }]
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(blockedAutoClose.isError).toBeFalsy()
		expect(blockedAutoClose.content[0].text).not.toContain('`[x] CLOSED`')

		const blockedExplicitClose = handleWorkflowTask(
			{
				cwd: workspaceDir,
				action: 'transition',
				id: 'TASK-001',
				status: '[x] CLOSED',
				notes: 'Attempt close with open subtask'
			},
			workspaceDir,
			{ allowExec: false }
		)
		expect(blockedExplicitClose.isError).toBe(true)
	})
})
