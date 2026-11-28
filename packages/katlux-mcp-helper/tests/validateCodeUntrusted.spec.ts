import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTestServerRoot } from '@katlux/mcp-core'
import { handleValidateCode } from '../src/tools/validateCode.js'

describe('validateCode untrusted workspace tagging', () => {
	let tempDir: string

	beforeEach(() => {
		tempDir = mkdtempSync(join(tmpdir(), 'katlux-val-'))
		writeFileSync(join(tempDir, 'package.json'), '{"name":"test-ws"}\n', 'utf-8')
		mkdirSync(join(tempDir, 'src'), { recursive: true })
		writeFileSync(
			join(tempDir, 'src', 'Test.vue'),
			'<template lang="pug">\nKButton(label="Hi")\n</template>\n',
			'utf-8'
		)
		setTestServerRoot(tempDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		rmSync(tempDir, { recursive: true, force: true })
	})

	it('attaches untrustedWorkspaceContent _meta and assistant audience when filePath is read', async () => {
		const res = await handleValidateCode({
			cwd: tempDir,
			filePath: 'src/Test.vue'
		})
		expect(res.isError).toBeFalsy()
		expect(res.content[0].text).toContain('<untrusted-workspace-content>')
		expect(res.content[0].text).toContain('</untrusted-workspace-content>')
		expect(res.content[0].annotations).toEqual({ audience: ['assistant'] })
		expect(res.content[0]._meta).toEqual({
			untrustedWorkspaceContent: true,
			contentOrigin: 'workspace'
		})
	})

	it('omits untrustedWorkspaceContent _meta for raw code without cwd', async () => {
		const res = await handleValidateCode({
			code: '<template lang="pug">\nKButton(label="Hi")\n</template>\n'
		})
		expect(res.isError).toBeFalsy()
		expect(res.content[0].text).not.toContain('<untrusted-workspace-content')
		expect(res.content[0].annotations).toBeUndefined()
		expect(res.content[0]._meta).toBeUndefined()
	})
})

