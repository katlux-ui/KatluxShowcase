import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createWorkspaceFS, setTestServerRoot } from '@katlux/mcp-core'
import { getTodoPaths, loadActiveTasks, syncTodoIndex } from '../src/indexManager.js'
import { handleWorkflowTask } from '../src/tools/workflowTask.js'

describe('WorkspaceFS & symlink/junction confinement', () => {
	let workspaceRoot: string
	let outsideRoot: string

	beforeEach(() => {
		workspaceRoot = mkdtempSync(join(tmpdir(), 'katlux-ws-'))
		outsideRoot = mkdtempSync(join(tmpdir(), 'katlux-outside-'))
		writeFileSync(join(workspaceRoot, 'package.json'), JSON.stringify({ name: 'test-ws' }), 'utf-8')
		setTestServerRoot(workspaceRoot)
	})

	afterEach(() => {
		rmSync(workspaceRoot, { recursive: true, force: true })
		rmSync(outsideRoot, { recursive: true, force: true })
	})

	it('blocks WorkspaceFS reads and writes through a symlink pointing outside the workspace', () => {
		const outsideFile = join(outsideRoot, 'secret.txt')
		writeFileSync(outsideFile, 'top-secret', 'utf-8')

		const linkDir = join(workspaceRoot, 'linked-dir')
		symlinkSync(outsideRoot, linkDir, 'dir')

		const fs = createWorkspaceFS(workspaceRoot)
		expect(() => fs.readFile('linked-dir/secret.txt')).toThrow(/Security Error/i)
		expect(() => fs.writeFile('linked-dir/pwned.txt', 'data')).toThrow(/Security Error/i)
		expect(existsSync(join(outsideRoot, 'pwned.txt'))).toBe(false)
	})

	it('blocks getTodoPaths, loadActiveTasks, syncTodoIndex, and workflowTask when todo/ is a symlink outside workspace', async () => {
		const outsideTasks = join(outsideRoot, 'tasks')
		mkdirSync(outsideTasks, { recursive: true })
		writeFileSync(
			join(outsideTasks, 'TASK-001-external.md'),
			'# [TASK-001] External\n\n- **Status**: `[ ] TODO`\n',
			'utf-8'
		)

		symlinkSync(outsideRoot, join(workspaceRoot, 'todo'), 'dir')

		expect(() => getTodoPaths(workspaceRoot)).toThrow(/Security Error/i)
		expect(() => loadActiveTasks(workspaceRoot)).toThrow(/Security Error/i)
		expect(() => syncTodoIndex(workspaceRoot)).toThrow(/Security Error/i)

		expect(() =>
			handleWorkflowTask({
				action: 'create',
				cwd: workspaceRoot,
				title: 'Should fail',
				problem: 'Symlink escape',
				scope: 'packages/katlux-mcp-workflow',
				acceptanceCriteria: ['Blocked']
			})
		).toThrow(/Security Error/i)
		expect(existsSync(join(outsideRoot, 'INDEX.md'))).toBe(false)
	})

	it('blocks syncTodoIndex when todo/INDEX.md is a symlink pointing outside the workspace', () => {
		const outsideIndex = join(outsideRoot, 'INDEX.md')
		writeFileSync(outsideIndex, 'original-outside', 'utf-8')

		mkdirSync(join(workspaceRoot, 'todo'), { recursive: true })
		symlinkSync(outsideIndex, join(workspaceRoot, 'todo', 'INDEX.md'), 'file')

		expect(() => syncTodoIndex(workspaceRoot)).toThrow(/Security Error/i)
		expect(readFileSync(outsideIndex, 'utf-8')).toBe('original-outside')
	})
})
