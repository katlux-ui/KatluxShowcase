import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, clearWorkspaceIndexCache } from '@katlux/mcp-core'
import {
	createKatluxWorkflowPlugin,
	handleWorkflowInit,
	handleWorkflowInspect,
	handleWorkflowTask
} from '../src/index.js'

describe('@katlux/mcp-workflow — Schema-Enforced Task & Index Management', () => {
	let root: string

	beforeEach(() => {
		clearWorkspaceIndexCache()
		root = mkdtempSync(join(tmpdir(), 'katlux-workflow-test-'))
		writeFileSync(
			join(root, 'package.json'),
			JSON.stringify({ name: 'non-katlux-backend', dependencies: { hono: '^4.0.0' } })
		)
	})

	afterEach(() => {
		clearWorkspaceIndexCache()
		if (existsSync(root)) rmSync(root, { recursive: true, force: true })
	})

	it('initializes todo/ idempotently without Katlux dependencies and without clobbering existing tasks', () => {
		const res1 = handleWorkflowInit({ cwd: root })
		expect(res1.isError).toBeFalsy()
		expect(existsSync(join(root, 'todo/INDEX.md'))).toBe(true)
		expect(existsSync(join(root, 'todo/tasks'))).toBe(true)
		expect(existsSync(join(root, 'todo/archive'))).toBe(true)

		writeFileSync(join(root, 'todo/INDEX.md'), '# Custom Existing Header\n\n| ID | Task | Priority | Status |\n| :--- | :--- | :--- | :--- |\n')
		const res2 = handleWorkflowInit({ cwd: root })
		expect(res2.isError).toBeFalsy()
		expect(res2.content[0].text).toContain('Already Initialized')
		expect(readFileSync(join(root, 'todo/INDEX.md'), 'utf-8')).toContain('Custom Existing Header')
	})

	it('allocates sequential IDs across both todo/tasks/ and todo/archive/** and syncs INDEX.md atomically', () => {
		handleWorkflowInit({ cwd: root })
		mkdirSync(join(root, 'todo/archive/sprint-01'), { recursive: true })
		writeFileSync(
			join(root, 'todo/archive/sprint-01/TASK-041-legacy-auth.md'),
			'# Legacy Auth Task\nSome historical summary.'
		)

		const created = handleWorkflowTask({
			cwd: root,
			action: 'create',
			title: 'Add health check endpoint',
			priority: 'High',
			type: 'Feature',
			problem: 'Service lacks a readiness probe.',
			scope: ['Add GET /healthz route', 'Return uptime metadata'],
			acceptanceCriteria: ['GET /healthz returns 200 OK', 'Unit tests cover response payload']
		})

		expect(created.isError).toBeFalsy()
		expect(created.content[0].text).toContain('TASK-042')
		expect(existsSync(join(root, 'todo/tasks/TASK-042-add-health-check-endpoint.md'))).toBe(true)

		const indexText = readFileSync(join(root, 'todo/INDEX.md'), 'utf-8')
		expect(indexText).toContain('[TASK-042](tasks/TASK-042-add-health-check-endpoint.md)')
		expect(indexText).toContain('[ ] TODO')
	})

	it('rejects duplicate IDs, invalid statuses, and closing tasks with unchecked acceptance criteria', () => {
		handleWorkflowInit({ cwd: root })

		const created = handleWorkflowTask({
			cwd: root,
			action: 'create',
			id: 'TASK-010',
			title: 'Enforce strict lifecycle',
			priority: 'Critical',
			problem: 'Tasks were closed prematurely.',
			scope: 'Validate criteria state',
			acceptanceCriteria: ['First check passes', 'Second check passes']
		})
		expect(created.isError).toBeFalsy()

		const dup = handleWorkflowTask({
			cwd: root,
			action: 'create',
			id: 'TASK-010',
			title: 'Duplicate ID attempt',
			problem: 'Should fail',
			scope: 'Fail',
			acceptanceCriteria: ['Check']
		})
		expect(dup.isError).toBe(true)
		expect(dup.content[0].text).toContain('Duplicate ID')

		const badStatus = handleWorkflowTask({
			cwd: root,
			action: 'transition',
			id: 'TASK-010',
			status: 'DONE'
		})
		expect(badStatus.isError).toBe(true)
		expect(badStatus.content[0].text).toContain('Invalid status')

		// Transition to IN PROGRESS succeeds
		const inProgress = handleWorkflowTask({
			cwd: root,
			action: 'transition',
			id: 'TASK-010',
			status: '[~] IN PROGRESS'
		})
		expect(inProgress.isError).toBeFalsy()

		// Attempting to close while criteria are unchecked MUST be rejected
		const blockedClose = handleWorkflowTask({
			cwd: root,
			action: 'transition',
			id: 'TASK-010',
			status: '[x] CLOSED'
		})
		expect(blockedClose.isError).toBe(true)
		expect(blockedClose.content[0].text).toContain('Close gate blocked TASK-010')
		expect(blockedClose.content[0].text).toContain('2 acceptance criterion(s) remain unchecked')

		// Update criteria cleanly then close
		const checkedUpdate = handleWorkflowTask({
			cwd: root,
			action: 'update',
			id: 'TASK-010',
			criteriaUpdates: [
				{ index: 0, checked: true },
				{ match: 'Second check', checked: true }
			]
		})
		expect(checkedUpdate.isError).toBeFalsy()

		const closed = handleWorkflowTask({
			cwd: root,
			action: 'transition',
			id: 'TASK-010',
			status: '[x] CLOSED'
		})
		expect(closed.isError).toBeFalsy()
		expect(readFileSync(join(root, 'todo/INDEX.md'), 'utf-8')).toContain('**[x] CLOSED**')
	})

	it('archives closed tasks, indexes legacy archive files with [legacy format], and detects/repairs anomalies in doctor', async () => {
		handleWorkflowInit({ cwd: root })

		// 1. Create and close a clean task, then archive it
		handleWorkflowTask({
			cwd: root,
			action: 'create',
			id: 'TASK-020',
			title: 'Ship telemetry',
			problem: 'Missing request timing logs',
			scope: 'Add middleware timer',
			acceptanceCriteria: [{ text: 'Middleware emits latency', checked: true }]
		})
		// Archiving while still TODO should fail
		const earlyArchive = handleWorkflowTask({
			cwd: root,
			action: 'archive',
			id: 'TASK-020',
			milestone: 'sprint-02'
		})
		expect(earlyArchive.isError).toBe(true)

		handleWorkflowTask({
			cwd: root,
			action: 'transition',
			id: 'TASK-020',
			status: '[x] CLOSED'
		})
		const archived = handleWorkflowTask({
			cwd: root,
			action: 'archive',
			id: 'TASK-020',
			milestone: 'sprint-02'
		})
		expect(archived.isError).toBeFalsy()
		expect(existsSync(join(root, 'todo/archive/sprint-02/TASK-020-ship-telemetry.md'))).toBe(true)
		expect(existsSync(join(root, 'todo/archive/sprint-02/INDEX.md'))).toBe(true)
		expect(readFileSync(join(root, 'todo/INDEX.md'), 'utf-8')).not.toContain('TASK-020')

		// 2. Add a malformed historical archive file (never modified by repair)
		const legacyArchivePath = join(root, 'todo/archive/sprint-01/OLD-NOTE-001.md')
		mkdirSync(join(root, 'todo/archive/sprint-01'), { recursive: true })
		const rawLegacyContent = 'Old unformatted sprint notes without metadata header.'
		writeFileSync(legacyArchivePath, rawLegacyContent)

		const archiveInspect = await handleWorkflowInspect({ cwd: root, action: 'archive' })
		expect(archiveInspect.content[0].text).toContain('2 indexed, 1 legacy format')
		expect(archiveInspect.content[0].text).toContain('`[legacy format]`')

		// 3. Create malformed active task (DEBT-038 style table header + non-canonical status + stale file ref) & corrupt INDEX.md
		writeFileSync(
			join(root, 'todo/tasks/DEBT-038-legacy-format.md'),
			`# Security Hardening\n\n| **ID** | DEBT-038 |\n| **Priority** | High |\n| **Status** | IN_PROGRESS |\n\nTouches \`src/deleted-file.ts\`.\n\n- [ ] Fix issue\n`
		)
		writeFileSync(
			join(root, 'todo/INDEX.md'),
			`# Master Index\n\n| ID | Task | Priority | Status |\n| :--- | :--- | :--- | :--- |\n| [TASK-999](tasks/missing.md) | Ghost | Low | TODO |\n`
		)

		const doctorCheck = await handleWorkflowInspect({ cwd: root, action: 'doctor' })
		const checkText = doctorCheck.content[0].text
		expect(checkText).toContain('INVALID_STATUS')
		expect(checkText).toContain('LEGACY_HEADER')
		expect(checkText).toContain('MISSING_SECTION')
		expect(checkText).toContain('STALE_FILE_REF')
		expect(checkText).toContain('INDEX_STALE_PATH')
		expect(checkText).toContain('INDEX_MISSING_TASK')

		// 4. Repair active task & INDEX.md while leaving archive intact
		const doctorRepair = await handleWorkflowInspect({ cwd: root, action: 'doctor', repair: true })
		expect(doctorRepair.content[0].text).toContain('Issues Repaired')

		const repairedTask = readFileSync(join(root, 'todo/tasks/DEBT-038-legacy-format.md'), 'utf-8')
		expect(repairedTask).toContain('# DEBT-038: Security Hardening')
		expect(repairedTask).toContain('**Status:** [~] IN PROGRESS')
		expect(repairedTask).toContain('## Problem Statement')
		expect(repairedTask).toContain('## Implementation Scope')
		expect(repairedTask).toContain('## Acceptance Criteria')

		const repairedIndex = readFileSync(join(root, 'todo/INDEX.md'), 'utf-8')
		expect(repairedIndex).not.toContain('TASK-999')
		expect(repairedIndex).toContain('[DEBT-038](tasks/DEBT-038-legacy-format.md)')

		// Historical archive MUST remain completely untouched
		expect(readFileSync(legacyArchivePath, 'utf-8')).toBe(rawLegacyContent)
	})

	it('wires cleanly into @katlux/mcp-core with strict tool list and non-Katlux isolation', async () => {
		const server = createServer({ cwd: root, plugins: [createKatluxWorkflowPlugin()] })
		const listed = await (server as any)._requestHandlers.get('tools/list')({ method: 'tools/list' })
		const names = listed.tools.map((t: any) => t.name)

		expect(names).toContain('katlux_workflow_init')
		expect(names).toContain('katlux_workflow_task')
		expect(names).toContain('katlux_workflow_inspect')
		expect(names).not.toContain('katlux_query')
	})
})

