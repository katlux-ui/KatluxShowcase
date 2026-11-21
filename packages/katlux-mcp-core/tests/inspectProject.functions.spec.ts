import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { handleInspectProject, setTestServerRoot } from '../src/index.js'
import { analyzeTypesAndClasses } from '../src/introspection/analyzers/typeAnalyzer.js'

describe('Function Line-Range Indexing ([Lstart-Lend]) & Surfacing (TASK-061)', () => {
	it('extracts top-level function declarations with exact [Lstart-Lend] and parameter/return signature', () => {
		const code = [
			'// Line 1',
			'export function handleOverview(index: any, format: "text" | "json"): string {',
			'  function nestedHelper() {',
			'    return 42',
			'  }',
			'  return "ok"',
			'}',
			'',
			'export async function fetchData<T>(url: string): Promise<T> {',
			'  return fetch(url).then(r => r.json())',
			'}',
			'',
			'function internalCalc(a: number, b: number) {',
			'  return a + b',
			'}'
		].join('\n')

		const res = analyzeTypesAndClasses('utils/helpers.ts', code)
		expect(res.types).toHaveLength(3)

		const [fn1, fn2, fn3] = res.types

		expect(fn1.name).toBe('handleOverview')
		expect(fn1.kind).toBe('function')
		expect(fn1.lineStart).toBe(2)
		expect(fn1.lineEnd).toBe(7)
		expect(fn1.signature).toBe('(index: any, format: "text" | "json"): string')
		expect(res.types.some(t => t.name === 'nestedHelper')).toBe(false)

		expect(fn2.name).toBe('fetchData')
		expect(fn2.kind).toBe('function')
		expect(fn2.lineStart).toBe(9)
		expect(fn2.lineEnd).toBe(11)
		expect(fn2.signature).toBe('(url: string): Promise<T>')

		expect(fn3.name).toBe('internalCalc')
		expect(fn3.kind).toBe('function')
		expect(fn3.lineStart).toBe(13)
		expect(fn3.lineEnd).toBe(15)
		expect(fn3.signature).toBe('(a: number, b: number)')
	})

	it('extracts top-level arrow functions and const function expressions', () => {
		const code = [
			'export const calculateTax = (amount: number, rate: number = 0.2): number => {',
			'  const innerVal = amount * rate;',
			'  return innerVal;',
			'};',
			'',
			'export const legacyHandler = function(req: any): void {',
			'  console.log(req);',
			'};'
		].join('\n')

		const res = analyzeTypesAndClasses('utils/math.ts', code)
		expect(res.types).toHaveLength(2)

		expect(res.types[0].name).toBe('calculateTax')
		expect(res.types[0].kind).toBe('function')
		expect(res.types[0].lineStart).toBe(1)
		expect(res.types[0].lineEnd).toBe(4)
		expect(res.types[0].signature).toBe('(amount: number, rate: number = 0.2): number')

		expect(res.types[1].name).toBe('legacyHandler')
		expect(res.types[1].kind).toBe('function')
		expect(res.types[1].lineStart).toBe(6)
		expect(res.types[1].lineEnd).toBe(8)
		expect(res.types[1].signature).toBe('(req: any): void')
	})

	it('extracts @deprecated annotations on functions', () => {
		const code = [
			'/**',
			' * @deprecated Use calculateTaxV2 instead for multi-currency support.',
			' */',
			'export function calculateTaxV1(amount: number): number {',
			'  return amount * 0.2',
			'}'
		].join('\n')

		const res = analyzeTypesAndClasses('utils/tax.ts', code)
		expect(res.types).toHaveLength(1)
		expect(res.types[0].name).toBe('calculateTaxV1')
		expect(res.types[0].lineStart).toBe(1)
		expect(res.types[0].lineEnd).toBe(6)
		expect(res.types[0].deprecated).toBe('Use calculateTaxV2 instead for multi-currency support.')
	})

	it('extracts functions in .vue SFC files and blanks out template code', () => {
		const vueCode = [
			'<template>',
			'  <div>',
			'    <!-- Example code in template must be skipped -->',
			'    <code>function ignoredInTemplate() {}</code>',
			'  </div>',
			'</template>',
			'',
			'<script setup lang="ts">',
			'function toggleSidebar() {',
			'  isOpen.value = !isOpen.value',
			'}',
			'',
			'const handleFilter = (query: string): void => {',
			'  search.value = query',
			'}',
			'</script>'
		].join('\n')

		const res = analyzeTypesAndClasses('components/MyComponent.vue', vueCode)
		expect(res.types.some(t => t.name === 'ignoredInTemplate')).toBe(false)

		expect(res.types).toHaveLength(2)
		expect(res.types[0].name).toBe('toggleSidebar')
		expect(res.types[0].lineStart).toBe(9)
		expect(res.types[0].lineEnd).toBe(11)

		expect(res.types[1].name).toBe('handleFilter')
		expect(res.types[1].lineStart).toBe(13)
		expect(res.types[1].lineEnd).toBe(15)
		expect(res.types[1].signature).toBe('(query: string): void')
	})

	it('populates lineStart and lineEnd on class methods', () => {
		const code = [
			'export class OrderService {',
			'  async getOrder(id: string): Promise<Order> {',
			'    return this.repo.findById(id)',
			'  }',
			'',
			'  cancelOrder(id: string): boolean {',
			'    return true',
			'  }',
			'}'
		].join('\n')

		const res = analyzeTypesAndClasses('services/OrderService.ts', code)
		expect(res.types).toHaveLength(1)
		const cls = res.types[0]
		expect(cls.kind).toBe('class')
		expect(cls.members).toBeDefined()
		expect(cls.members).toHaveLength(2)

		const m1 = cls.members![0]
		expect(m1.name).toBe('getOrder')
		expect(m1.lineStart).toBe(2)
		expect(m1.lineEnd).toBe(4)

		const m2 = cls.members![1]
		expect(m2.name).toBe('cancelOrder')
		expect(m2.lineStart).toBe(6)
		expect(m2.lineEnd).toBe(8)
	})

	it('surfaces function [Lstart-Lend] ranges and signatures in scope: "types"', async () => {
		const customFixtureDir = mkdtempSync(join(tmpdir(), 'katlux-fn-test-'))
		setTestServerRoot(customFixtureDir)
		try {
			writeFileSync(
				join(customFixtureDir, 'package.json'),
				JSON.stringify({ name: 'fn-test-app', dependencies: { '@katlux/toolkit': '^0.3.0' } })
			)
			mkdirSync(join(customFixtureDir, 'composables'), { recursive: true })
			writeFileSync(
				join(customFixtureDir, 'composables/useTax.ts'),
				[
					'/**',
					' * @deprecated Use useGlobalTax instead',
					' */',
					'export function calculateTax(amount: number, rate: number = 0.2): number {',
					'  return amount * rate',
					'}'
				].join('\n')
			)

			const res = await handleInspectProject({
				scope: 'types',
				target: 'calculateTax',
				cwd: customFixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('fn calculateTax(amount: number, rate: number = 0.2): number')
			expect(text).toContain('[L1-L6]')
			expect(text).toContain('[deprecated: Use useGlobalTax instead]')
		} finally {
			setTestServerRoot(process.cwd())
			rmSync(customFixtureDir, { recursive: true, force: true })
		}
	})

	it('surfaces functions under "Types, Classes & Functions:" with [Lstart-Lend] in scope: "slice"', async () => {
		const customFixtureDir = mkdtempSync(join(tmpdir(), 'katlux-fn-slice-'))
		setTestServerRoot(customFixtureDir)
		try {
			writeFileSync(
				join(customFixtureDir, 'package.json'),
				JSON.stringify({ name: 'fn-slice-app', dependencies: { '@katlux/toolkit': '^0.3.0' } })
			)
			mkdirSync(join(customFixtureDir, 'composables'), { recursive: true })
			writeFileSync(
				join(customFixtureDir, 'composables/useCheckout.ts'),
				[
					'export function executeCheckout(cartId: string): Promise<boolean> {',
					'  return Promise.resolve(true)',
					'}'
				].join('\n')
			)

			const res = await handleInspectProject({
				scope: 'slice',
				target: 'executeCheckout',
				cwd: customFixtureDir
			})

			expect(res.isError).toBeFalsy()
			const text = res.content[0].text
			expect(text).toContain('Types, Classes & Functions:')
			expect(text).toContain('composables/useCheckout.ts -> fn executeCheckout(cartId: string): Promise<boolean> [L1-L3]')
		} finally {
			setTestServerRoot(process.cwd())
			rmSync(customFixtureDir, { recursive: true, force: true })
		}
	})

	it('handles RegExp literals with backticks, inline object return types, file-header JSDocs, and commented code without false positives', () => {
		const code = [
			'/**',
			' * File header JSDoc with @deprecated mention that should NOT attach to functions below',
			' */',
			"import type { ITypeFact } from './types'",
			'',
			'// 4. Enums: (JSDoc?) enum FakeCommentEnum { A, B }',
			'// const fakeCommentArrow = (x: number): number => x * 2',
			'',
			'export function parseMarkdownFence(text: string): { count: number; closed: boolean } {',
			'  const matches = text.match(/```/g)',
			'  const count = matches ? matches.length : 0',
			'  return { count, closed: count % 2 === 0 }',
			'}',
			'',
			'export function handleOverview(scope: string): string {',
			'  return scope',
			'}'
		].join('\n')

		const res = analyzeTypesAndClasses('tools/inspectProject.ts', code)
		expect(res.types).toHaveLength(2)

		expect(res.types[0]).toEqual({
			name: 'parseMarkdownFence',
			kind: 'function',
			signature: '(text: string): { count: number; closed: boolean }',
			lineStart: 9,
			lineEnd: 13,
			deprecated: undefined
		})

		expect(res.types[1]).toEqual({
			name: 'handleOverview',
			kind: 'function',
			signature: '(scope: string): string',
			lineStart: 15,
			lineEnd: 17,
			deprecated: undefined
		})
	})
})

