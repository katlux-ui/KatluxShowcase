import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTestServerRoot } from '@katlux/mcp-core'
import { handleWorkflowInspect } from '../src/tools/workflowInspect.js'

const BIN_PATH = resolve(__dirname, '../bin/katlux-tasks.mjs')

function execCli(argv: string[], cwd: string) {
	const result = spawnSync(process.execPath, [BIN_PATH, ...argv], {
		cwd,
		encoding: 'utf-8',
		env: { ...process.env, NO_COLOR: '1' }
	})
	return {
		code: result.status ?? 1,
		stdout: result.stdout || '',
		stderr: result.stderr || ''
	}
}

describe('katlux-tasks CLI and workflowInspect milestones', () => {
	let tempDir: string

	beforeEach(() => {
		tempDir = mkdtempSync(join(tmpdir(), 'katlux-tasks-cli-'))
		writeFileSync(join(tempDir, 'package.json'), '{"name":"cli-ws"}\n', 'utf-8')
		mkdirSync(join(tempDir, 'todo', 'tasks'), { recursive: true })
		mkdirSync(join(tempDir, 'todo', 'archive', 'v0.1.0', 'tasks'), { recursive: true })

		writeFileSync(
			join(tempDir, 'todo', 'tasks', 'TASK-001-high-beta.md'),
			[
				'# TASK-001: High beta item',
				'',
				'- **Status**: `[ ] TODO`',
				'- **Priority**: P1 (High)',
				'- **Target Milestone**: `v0.2.0`',
				'- **Component / Package**: `@katlux/toolkit`',
				'',
				'## Problem Statement',
				'Fix beta behavior.',
				'',
				'## Implementation Scope',
				'- Update helper logic',
				'',
				'## Acceptance Criteria',
				'- [x] Reproduced issue',
				'- [ ] Added regression test'
			].join('\n'),
			'utf-8'
		)

		writeFileSync(
			join(tempDir, 'todo', 'tasks', 'TASK-002-critical-alpha.md'),
			[
				'# TASK-002: Critical alpha item',
				'',
				'- **Status**: `[~] IN PROGRESS`',
				'- **Priority**: P0 (Critical)',
				'- **Target Milestone**: `v0.1.0`',
				'',
				'## Problem Statement',
				'Critical blocker.',
				'',
				'## Implementation Scope',
				'- Patch entry point',
				'',
				'## Acceptance Criteria',
				'- [ ] Patch verified'
			].join('\n'),
			'utf-8'
		)

		writeFileSync(
			join(tempDir, 'todo', 'tasks', 'TASK-003-paused-beta.md'),
			[
				'# TASK-003: Paused beta item',
				'',
				'- **Status**: `PAUSED (Feature Freeze)`',
				'- **Priority**: P1 (High)',
				'- **Target Milestone**: `v0.2.0`',
				'',
				'## Problem Statement',
				'Deferred until freeze lifts.',
				'',
				'## Implementation Scope',
				'- Later work',
				'',
				'## Acceptance Criteria',
				'- [ ] Resume after freeze'
			].join('\n'),
			'utf-8'
		)

		writeFileSync(
			join(tempDir, 'todo', 'tasks', 'TASK-004-closed-alpha.md'),
			[
				'# TASK-004: Closed alpha item',
				'',
				'- **Status**: `[x] CLOSED`',
				'- **Priority**: P2 (Medium)',
				'- **Target Milestone**: `v0.1.0`',
				'',
				'## Problem Statement',
				'Already finished.',
				'',
				'## Implementation Scope',
				'- Completed',
				'',
				'## Acceptance Criteria',
				'- [x] Shipped'
			].join('\n'),
			'utf-8'
		)

		writeFileSync(
			join(tempDir, 'todo', 'tasks', 'TASK-005-unscoped-low.md'),
			[
				'# TASK-005: Unscoped low item',
				'',
				'- **Status**: `[ ] TODO`',
				'- **Priority**: P3 (Low)',
				'',
				'## Problem Statement',
				'Minor cleanup.',
				'',
				'## Implementation Scope',
				'- Tidy comments',
				'',
				'## Acceptance Criteria',
				'- [ ] Clean comments'
			].join('\n'),
			'utf-8'
		)

		writeFileSync(
			join(tempDir, 'todo', 'archive', 'v0.1.0', 'tasks', 'TASK-000-archived.md'),
			[
				'# TASK-000: Archived baseline',
				'',
				'- **Status**: `[x] CLOSED`',
				'- **Priority**: P2 (Medium)',
				'- **Target Milestone**: `v0.1.0`',
				'',
				'## Problem Statement',
				'Historical record.',
				'',
				'## Implementation Scope',
				'- Initial setup',
				'',
				'## Acceptance Criteria',
				'- [x] Done'
			].join('\n'),
			'utf-8'
		)

		setTestServerRoot(tempDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		rmSync(tempDir, { recursive: true, force: true })
	})

	it('defaults to TODO and IN PROGRESS ordered by priority then milestone then ID', () => {
		const res = execCli(['--json'], tempDir)
		expect(res.code).toBe(0)
		const parsed = JSON.parse(res.stdout)
		expect(parsed.count).toBe(3)
		expect(parsed.tasks.map((t: { id: string }) => t.id)).toEqual([
			'TASK-002',
			'TASK-001',
			'TASK-005'
		])
	})

	it('supports filtering by status, priority, milestone, component, and sorting by milestone', () => {
		const allRes = execCli(['--status', 'all', '--sort', 'milestone', '--json'], tempDir)
		expect(allRes.code).toBe(0)
		const allParsed = JSON.parse(allRes.stdout)
		expect(allParsed.tasks.map((t: { id: string }) => t.id)).toEqual([
			'TASK-002',
			'TASK-004',
			'TASK-001',
			'TASK-003',
			'TASK-005'
		])

		const pausedRes = execCli(['--status', 'paused', '--json'], tempDir)
		expect(JSON.parse(pausedRes.stdout).tasks.map((t: { id: string }) => t.id)).toEqual(['TASK-003'])

		const filteredRes = execCli(['--priority', 'P1', '--milestone', 'v0.2.0', '--component', 'toolkit', '--json'], tempDir)
		expect(JSON.parse(filteredRes.stdout).tasks.map((t: { id: string }) => t.id)).toEqual(['TASK-001'])

		const unscopedRes = execCli(['--milestone', 'unscoped', '--json'], tempDir)
		expect(JSON.parse(unscopedRes.stdout).tasks.map((t: { id: string }) => t.id)).toEqual(['TASK-005'])
	})

	it('summarizes milestones via both CLI and katlux_workflow_inspect with parity', async () => {
		const cliRes = execCli(['--milestones', '--json'], tempDir)
		expect(cliRes.code).toBe(0)
		const cliMilestones = JSON.parse(cliRes.stdout).milestones
		expect(cliMilestones).toEqual([
			{ milestone: 'v0.1.0', totalActive: 2, todo: 0, inProgress: 1, paused: 0, closed: 1, archived: 1 },
			{ milestone: 'v0.2.0', totalActive: 2, todo: 1, inProgress: 0, paused: 1, closed: 0, archived: 0 },
			{ milestone: 'unscoped', totalActive: 1, todo: 1, inProgress: 0, paused: 0, closed: 0, archived: 0 }
		])

		const mcpRes = await handleWorkflowInspect({ cwd: tempDir, action: 'milestones' })
		expect(mcpRes.isError).toBeFalsy()
		const text = mcpRes.content[0].text
		expect(text).toContain('<untrusted-workspace-content>')
		expect(text).toContain('| `v0.1.0` | 2 | 0 | 1 | 0 | 1 | 1 |')
		expect(text).toContain('| `v0.2.0` | 2 | 1 | 0 | 1 | 0 | 0 |')
		expect(text).toContain('| `unscoped` | 1 | 1 | 0 | 0 | 0 | 0 |')
	})

	it('shows full details for active and archived tasks and errors on missing ID or invalid flags', () => {
		const activeRes = execCli(['--id', 'TASK-001'], tempDir)
		expect(activeRes.code).toBe(0)
		expect(activeRes.stdout).toContain('TASK-001: High beta item')
		expect(activeRes.stdout).toContain('Acceptance Criteria (1/2)')
		expect(activeRes.stdout).toContain('Fix beta behavior.')

		const archivedRes = execCli(['TASK-000'], tempDir)
		expect(archivedRes.code).toBe(0)
		expect(archivedRes.stdout).toContain('Location:   Archived')
		expect(archivedRes.stdout).toContain('Archived baseline')

		const missingRes = execCli(['--id', 'TASK-999'], tempDir)
		expect(missingRes.code).toBe(1)
		expect(missingRes.stderr).toContain('not found')

		const badFlagRes = execCli(['--sort', 'unknown'], tempDir)
		expect(badFlagRes.code).toBe(1)
		expect(badFlagRes.stderr).toContain('Invalid --sort value')
	})

	it('displays parent/subtask hierarchy in list and detail views', () => {
		writeFileSync(
			join(tempDir, 'todo', 'tasks', 'TASK-010-parent.md'),
			[
				'# TASK-010: Parent feature',
				'',
				'- **Status**: `[~] IN PROGRESS`',
				'- **Priority**: P1 (High)',
				'- **Target Milestone**: `v0.2.0`',
				'',
				'## Problem Statement',
				'Parent epic.',
				'',
				'## Implementation Scope',
				'- Split into subtasks',
				'',
				'## Acceptance Criteria',
				'- [ ] Subtasks done',
				'',
				'## Subtasks',
				'- [x] TASK-010-01: First step (`[x] CLOSED`)',
				'- [ ] TASK-010-02: Second step (`[ ] TODO`)'
			].join('\n'),
			'utf-8'
		)

		writeFileSync(
			join(tempDir, 'todo', 'tasks', 'TASK-010-02-child.md'),
			[
				'# TASK-010-02: Second step',
				'',
				'- **Status**: `[ ] TODO`',
				'- **Priority**: P1 (High)',
				'- **Target Milestone**: `v0.2.0`',
				'- **Parent Task**: `TASK-010`',
				'',
				'## Problem Statement',
				'Child work.',
				'',
				'## Implementation Scope',
				'- Implement second step',
				'',
				'## Acceptance Criteria',
				'- [ ] Step done'
			].join('\n'),
			'utf-8'
		)

		const listRes = execCli([], tempDir)
		expect(listRes.code).toBe(0)
		expect(listRes.stdout).toContain('[1/2 subtasks]')
		expect(listRes.stdout).toContain('↳ TASK-010-02')
		expect(listRes.stdout).toContain('(parent: TASK-010)')

		const parentDetail = execCli(['TASK-010'], tempDir)
		expect(parentDetail.code).toBe(0)
		expect(parentDetail.stdout).toContain('Subtasks (1/2)')
		expect(parentDetail.stdout).toContain('TASK-010-01')

		const childDetail = execCli(['TASK-010-02'], tempDir)
		expect(childDetail.code).toBe(0)
		expect(childDetail.stdout).toContain('Parent:     TASK-010')
	})

	it('supports mutation flags via handleWorkflowTask and requires a task ID', () => {
		const noIdRes = execCli(['--archive'], tempDir)
		expect(noIdRes.code).toBe(1)
		expect(noIdRes.stderr).toContain('require a task ID')

		const milestoneRes = execCli(['TASK-001', '--set-milestone', 'v0.3.0', '--set-status', 'in-progress'], tempDir)
		expect(milestoneRes.code).toBe(0)
		const afterMove = execCli(['--id', 'TASK-001', '--json'], tempDir)
		const moved = JSON.parse(afterMove.stdout)
		expect(moved.milestone).toBe('v0.3.0')
		expect(moved.status).toBe('[~] IN PROGRESS')

		const checkRes = execCli(['TASK-001', '--check-criterion', '1'], tempDir)
		expect(checkRes.code).toBe(0)
		const afterCheck = execCli(['--id', 'TASK-001', '--json'], tempDir)
		expect(JSON.parse(afterCheck.stdout).acceptanceCriteria.every((c: { checked: boolean }) => c.checked)).toBe(true)

		const uncheckRes = execCli(['TASK-001', '--uncheck-criterion', '0'], tempDir)
		expect(uncheckRes.code).toBe(0)
		const afterUncheck = execCli(['--id', 'TASK-001', '--json'], tempDir)
		expect(JSON.parse(afterUncheck.stdout).acceptanceCriteria[0].checked).toBe(false)

		const checkAllRes = execCli(['TASK-001', '--check-all', '--set-status', 'closed', '--notes', 'Verified manually', '--archive'], tempDir)
		expect(checkAllRes.code).toBe(0)
		const archivedDetail = execCli(['--id', 'TASK-001', '--json'], tempDir)
		expect(archivedDetail.code).toBe(0)
		expect(JSON.parse(archivedDetail.stdout).location).toBe('archived')
	})
})
