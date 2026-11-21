import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	extractBasicFileFacts,
	buildProjectGraph,
	handleInspectProject,
	clearWorkspaceIndexCache,
	setTestServerRoot
} from '../src/index.js'

describe('scanner re-export graph tracking (DEBT-045 Phase 0)', () => {
	let fixtureDir: string

	beforeEach(() => {
		fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-reexport-graph-'))
		setTestServerRoot(fixtureDir)
	})

	afterEach(() => {
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		rmSync(fixtureDir, { recursive: true, force: true })
	})

	it('extracts barrel re-export edges and exported symbol names', () => {
		const content = [
			"export { alpha, beta as renamedBeta } from './sub/alpha.js'",
			"export type { IGamma } from './sub/types.js'",
			"export * from './sub/wildcard.js'",
			"export * as nsMod from './sub/namespace.js'"
		].join('\n')

		const res = extractBasicFileFacts('src/facade.ts', content, 'other')

		expect(res.exports).toContain('alpha')
		expect(res.exports).toContain('renamedBeta')
		expect(res.exports).toContain('IGamma')
		expect(res.exports).toContain('nsMod')

		expect(res.imports).toHaveLength(4)
		expect(res.imports[0]).toMatchObject({
			source: './sub/alpha.js',
			resolvedPath: 'src/sub/alpha.js',
			isTypeOnly: false,
			specifiers: [
				{ imported: 'alpha', local: 'alpha' },
				{ imported: 'beta', local: 'renamedBeta' }
			]
		})
		expect(res.imports[1]).toMatchObject({
			source: './sub/types.js',
			resolvedPath: 'src/sub/types.js',
			isTypeOnly: true,
			specifiers: [{ imported: 'IGamma', local: 'IGamma' }]
		})
		expect(res.imports[2]).toMatchObject({
			source: './sub/wildcard.js',
			resolvedPath: 'src/sub/wildcard.js',
			specifiers: [{ imported: '*', local: '*' }]
		})
		expect(res.imports[3]).toMatchObject({
			source: './sub/namespace.js',
			resolvedPath: 'src/sub/namespace.js',
			specifiers: [{ imported: '*', local: 'nsMod' }]
		})
	})

	it('preserves ProjectGraph and scope="slice" connectivity across facade barrels and .js -> .ts imports', async () => {
		writeFileSync(
			join(fixtureDir, 'package.json'),
			JSON.stringify({ name: 'reexport-fixture', dependencies: { vue: '^3.5.0' } })
		)
		mkdirSync(join(fixtureDir, 'src/sub'), { recursive: true })

		writeFileSync(
			join(fixtureDir, 'src/sub/helper.ts'),
			'export function computeMagicValue(): number { return 42 }'
		)
		writeFileSync(
			join(fixtureDir, 'src/facade.ts'),
			"export { computeMagicValue } from './sub/helper.js'"
		)
		writeFileSync(
			join(fixtureDir, 'src/consumer.ts'),
			"import { computeMagicValue } from './facade.js'\nexport const answer = computeMagicValue()"
		)

		// Verify Layer 2 graph edges directly
		const files = new Map<string, any>()
		for (const rel of ['src/sub/helper.ts', 'src/facade.ts', 'src/consumer.ts']) {
			const text =
				rel === 'src/sub/helper.ts'
					? 'export function computeMagicValue(): number { return 42 }'
					: rel === 'src/facade.ts'
						? "export { computeMagicValue } from './sub/helper.js'"
						: "import { computeMagicValue } from './facade.js'\nexport const answer = computeMagicValue()"
			const facts = extractBasicFileFacts(rel, text, 'other')
			files.set(rel, {
				filePath: rel,
				mtimeMs: 1,
				size: text.length,
				imports: facts.imports,
				exports: facts.exports,
				facts: facts.facts
			})
		}

		const graph = buildProjectGraph(files)
		expect(graph.getNode('src/facade.ts')?.uses.has('src/sub/helper.ts')).toBe(true)
		expect(graph.getNode('src/sub/helper.ts')?.usedBy.has('src/facade.ts')).toBe(true)
		expect(graph.getNode('src/facade.ts')?.usedBy.has('src/consumer.ts')).toBe(true)

		// Verify slice traversal discovers consumer.ts when targeting computeMagicValue
		const sliceRes = await handleInspectProject({
			cwd: fixtureDir,
			scope: 'slice',
			target: 'computeMagicValue',
			format: 'json'
		})
		const parsed = JSON.parse(sliceRes.content[0].text)
		expect(parsed.files).toContain('src/sub/helper.ts')
		expect(parsed.files).toContain('src/facade.ts')
		expect(parsed.files).toContain('src/consumer.ts')
	})
})

