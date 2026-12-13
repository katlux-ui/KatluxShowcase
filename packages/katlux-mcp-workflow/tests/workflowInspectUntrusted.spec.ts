import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTestServerRoot } from '@katlux/mcp-core'
import { handleWorkflowInspect } from '../src/tools/workflowInspect.js'

describe('workflowInspect untrusted workspace tagging', () => {
	let tempDir: string

	beforeEach(() => {
		tempDir = mkdtempSync(join(tmpdir(), 'katlux-wf-'))
		writeFileSync(join(tempDir, 'package.json'), '{"name":"test-ws"}\n', 'utf-8')
		mkdirSync(join(tempDir, 'todo', 'tasks'), { recursive: true })
		writeFileSync(
			join(tempDir, 'todo', 'tasks', 'TASK-001-sample.md'),
			'# TASK-001: Sample\n\n**Status:** `[ ] TODO`\n**Priority:** P1 (High)\n\n## Problem\nTest\n\n## Acceptance Criteria\n- [ ] [0] Done\n',
			'utf-8'
		)
		setTestServerRoot(tempDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		rmSync(tempDir, { recursive: true, force: true })
	})

	it('attaches untrustedWorkspaceContent _meta and assistant audience on list and get', async () => {
		const listRes = await handleWorkflowInspect({ cwd: tempDir, action: 'list' })
		expect(listRes.isError).toBeFalsy()
		expect(listRes.content[0].text).toContain('<untrusted-workspace-content>')
		expect(listRes.content[0].text).toContain('</untrusted-workspace-content>')
		expect(listRes.content[0].annotations).toEqual({ audience: ['assistant'] })
		expect(listRes.content[0]._meta).toEqual({
			untrustedWorkspaceContent: true,
			contentOrigin: 'workspace'
		})

		const getRes = await handleWorkflowInspect({ cwd: tempDir, action: 'get', id: 'TASK-001' })
		expect(getRes.isError).toBeFalsy()
		expect(getRes.content[0].text).toContain('<untrusted-workspace-content>')
		expect(getRes.content[0].text).toContain('</untrusted-workspace-content>')
		expect(getRes.content[0].annotations).toEqual({ audience: ['assistant'] })
		expect(getRes.content[0]._meta).toEqual({
			untrustedWorkspaceContent: true,
			contentOrigin: 'workspace'
		})
	})
})

