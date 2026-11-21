import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import {
	handleInspectProject as handleCoreInspectProject,
	truncateAtLineBoundary,
	MAX_TEXT_CHARS,
	setTestServerRoot,
	type IInspectProjectArgs
} from '@katlux/mcp-core'
import { katluxEnricher } from '../src/index.js'

const handleInspectProject = (args: IInspectProjectArgs) =>
	handleCoreInspectProject(args, { enrichers: [katluxEnricher] })
import {
	createInspectOrdersFixture,
	cleanupInspectFixture
} from './inspectProject.fixtures.js'

describe('TASK-059: Smart Section-Balanced Truncation, Line-Safety & Pagination (offset)', () => {
	let fixtureDir: string

	beforeEach(() => {
		fixtureDir = createInspectOrdersFixture()
	})

	afterEach(() => {
		cleanupInspectFixture(fixtureDir)
	})

	describe('truncateAtLineBoundary helper', () => {
		it('returns original string if length is within maxChars', () => {
			const input = 'line 1\nline 2\nline 3'
			expect(truncateAtLineBoundary(input, 100)).toBe(input)
		})

		it('truncates at previous newline without splitting words or lines in half', () => {
			const input = 'First line of text\nSecond line of text\nThird line of text'
			const truncated = truncateAtLineBoundary(input, 30, 'narrow with target')
			expect(truncated).toContain('First line of text')
			expect(truncated).not.toContain('Second line of text')
			expect(truncated).not.toContain('Third line of text')
			expect(truncated).toContain('… (truncated at ~800 tokens cap) — narrow with target')
		})

		it('safely closes unclosed markdown code blocks (```)', () => {
			const input = 'Title\n```ts\nconst a = 1\nconst b = 2\nconst c = 3\n```\nEnd'
			const truncated = truncateAtLineBoundary(input, 28, 'narrow target')
			const codeFences = truncated.match(/```/g)
			expect(codeFences).toBeDefined()
			expect(codeFences!.length % 2).toBe(0)
			expect(truncated).toContain('```ts\nconst a = 1\n```')
			expect(truncated).toContain('… (truncated at ~800 tokens cap) — narrow target')
			expect(MAX_TEXT_CHARS).toBeGreaterThan(0)
		})
	})

	describe('offset pagination across scopes', () => {
		it('paginates components scope with offset and limit and reports range', async () => {
			const page1 = await handleInspectProject({
				scope: 'components',
				cwd: fixtureDir,
				limit: 1,
				offset: 0
			})
			expect(page1.isError).toBeFalsy()
			expect(page1.content[0].text).toContain('(showing 1–1 of 2)')
			expect(page1.content[0].text).toContain('pages/htmlView.vue')
			expect(page1.content[0].text).toContain('pass offset=1')

			const page2 = await handleInspectProject({
				scope: 'components',
				cwd: fixtureDir,
				limit: 1,
				offset: 1
			})
			expect(page2.isError).toBeFalsy()
			expect(page2.content[0].text).toContain('(showing 2–2 of 2)')
			expect(page2.content[0].text).toContain('pages/orders.vue')
			expect(page2.content[0].text).not.toContain('pages/htmlView.vue')

			const jsonRes = await handleInspectProject({
				scope: 'components',
				cwd: fixtureDir,
				limit: 1,
				offset: 1,
				format: 'json'
			})
			const parsed = JSON.parse(jsonRes.content[0].text)
			expect(parsed.total).toBe(2)
			expect(parsed.offset).toBe(1)
			expect(parsed.limit).toBe(1)
			expect(parsed.components.length).toBe(1)
			expect(parsed.components[0].filePath).toBe('pages/orders.vue')
		})

		it('paginates providers scope with offset and limit', async () => {
			const page2 = await handleInspectProject({
				scope: 'providers',
				cwd: fixtureDir,
				limit: 1,
				offset: 1
			})
			expect(page2.isError).toBeFalsy()
			expect(page2.content[0].text).toContain('(showing 2–2 of 3)')

			const jsonRes = await handleInspectProject({
				scope: 'providers',
				cwd: fixtureDir,
				limit: 1,
				offset: 1,
				format: 'json'
			})
			const parsed = JSON.parse(jsonRes.content[0].text)
			expect(parsed.total).toBe(3)
			expect(parsed.offset).toBe(1)
			expect(parsed.providers.length).toBe(1)
		})
	})

	describe('section-balanced slice truncation (all architectural layers preserved)', () => {
		beforeEach(() => {
			setTestServerRoot(process.cwd())
		})

		it('preserves all matched architectural layer headers in cross-stack slice', async () => {
			const consumerAppDir = join(__dirname, '../../katlux-mcp-core/tests/fixtures/consumer-nuxt-app')
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'orders',
				cwd: consumerAppDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('Components & UI Tree:')
			expect(text).toContain('Data Providers:')
			expect(text).toContain('Server API Routes:')
			expect(text).toContain('Types, Classes & Functions:')
			expect(text).toContain('Database Schemas & Models:')
			expect(text).toContain('orders.vue')
			expect(text).toContain('ordersProvider')
			expect(text).toContain('/api/orders/list')
			expect(text).toContain('tax_id')

			expect(text.length).toBeLessThanOrEqual(4000)
		})

		it('retains layer visibility and closes code blocks cleanly when includeCode: true', async () => {
			const consumerAppDir = join(__dirname, '../../katlux-mcp-core/tests/fixtures/consumer-nuxt-app')
			const res = await handleInspectProject({
				scope: 'slice',
				target: 'orders',
				includeCode: true,
				cwd: consumerAppDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('Components & UI Tree:')
			expect(text).toContain('Data Providers:')
			expect(text).toContain('Server API Routes:')
			expect(text).toContain('Database Schemas & Models:')
			expect(text).toContain('```vue')

			const fences = text.match(/```/g)
			if (fences) {
				expect(fences.length % 2).toBe(0)
			}
		})
	})
})

