import { describe, it, expect, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { GitIgnoreMatcher, parseGitIgnoreLine } from '../src/introspection/gitignore.js'
import {
	isSafeStepRegex,
	doesStepDefinitionMatchText,
	compileCucumberPattern
} from '../src/introspection/analyzers/testAnalyzer.js'
import { identifiersOnly, redactCommentMessage, redactSourceSecrets } from '../src/introspection/redact.js'
import { analyzeLocaleFile } from '../src/introspection/analyzers/i18nAnalyzer.js'
import { extractBasicFileFacts } from '../src/introspection/scanner/factExtractor.js'
import { getOrSyncWorkspaceIndex, clearWorkspaceIndexCache } from '../src/introspection/cache.js'
import {
	hasInspectableProjectSignals,
	hasKatluxPackages,
	hasProjectSignals
} from '../src/utils/pathConfinement.js'
import { exceedsJsonDepth, safeJsonParse } from '../src/utils/safeJson.js'

const tempDirs: string[] = []

function makeTempWorkspace(): string {
	const dir = mkdtempSync(join(process.cwd(), '.tmp-sec-bounds-'))
	tempDirs.push(dir)
	return dir
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop()!
		clearWorkspaceIndexCache(dir)
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			// ignore cleanup error
		}
	}
})

describe('Bounded regex, parsing CPU time, and JSON nesting depth security', () => {
	describe('GitIgnoreMatcher ReDoS resilience', () => {
		it('evaluates hostile repeated globstar and wildcard patterns in linear/polynomial time', () => {
			const matcher = new GitIgnoreMatcher()
			matcher.addGitIgnore([
				'**/**/**/**/**/**/**/**/**/**/**/**/**/**/**/**/**/**/**/**a',
				`${'a*'.repeat(40)}b`,
				`${'**/'.repeat(60)}target.js`
			].join('\n'))

			const longPath = `${'x/'.repeat(60)}b`
			const longName = `${'a'.repeat(120)}c`

			const start = Date.now()
			expect(matcher.isIgnored(longPath, false)).toBe(false)
			expect(matcher.isIgnored(longName, false)).toBe(false)
			expect(matcher.isIgnored('x/y/z/target.js', false)).toBe(true)
			expect(Date.now() - start).toBeLessThan(200)
		})

		it('rejects oversized single-line gitignore rules without hanging', () => {
			const oversized = `${'*/'.repeat(600)}foo`
			expect(parseGitIgnoreLine(oversized)).toBeNull()
		})

		it('preserves globstar, nested baseDir, and directory-prefix matching semantics', () => {
			const matcher = new GitIgnoreMatcher()
			matcher.addGitIgnore('**/dist\n*.tmp\n!keep.tmp\n', 'packages/app')

			expect(matcher.isIgnored('packages/app/dist/bundle.js', false)).toBe(true)
			expect(matcher.isIgnored('packages/app/sub/dist/index.js', false)).toBe(true)
			expect(matcher.isIgnored('packages/other/dist/index.js', false)).toBe(false)
			expect(matcher.isIgnored('packages/app/a.tmp', false)).toBe(true)
			expect(matcher.isIgnored('packages/app/keep.tmp', false)).toBe(false)
		})
	})

	describe('BDD step-definition regex & Cucumber pattern ReDoS resilience', () => {
		it('rejects catastrophic backtracking step regexes via isSafeStepRegex', () => {
			expect(isSafeStepRegex('^(a+)+$')).toBe(false)
			expect(isSafeStepRegex('^([a-zA-Z]+)*$')).toBe(false)
			expect(isSafeStepRegex('^(a|aa)+$')).toBe(false)
			expect(isSafeStepRegex('^(a+)\\1$')).toBe(false)
			expect(isSafeStepRegex('^.*.*foo$')).toBe(false)
			expect(isSafeStepRegex('^a{1,5000}$')).toBe(false)
			expect(isSafeStepRegex('^a+a+a+a+a+a+a+a+a+a+b$')).toBe(false)
			expect(isSafeStepRegex('^\\w+\\w+\\w+\\w+\\w+\\w+\\w+\\w+!$')).toBe(false)
			expect(isSafeStepRegex('^\\w+\\d+!$')).toBe(false)
			expect(isSafeStepRegex('^[a-z]+[a-z]+!$')).toBe(false)
			expect(isSafeStepRegex('^a+b?a+!$')).toBe(false)

			expect(isSafeStepRegex('^I click the "([^"]+)" button$')).toBe(true)
			expect(isSafeStepRegex('^there are (\\d+) items in the cart$')).toBe(true)
			expect(isSafeStepRegex('^value is (\\d+)\\.(\\d+)$')).toBe(true)
		})

		it('blocks hostile regex and excessive Cucumber wildcards without locking up CPU', () => {
			const hostileRegexDef = {
				keyword: 'Given' as const,
				pattern: '^(a+)+$',
				isRegex: true,
				parameters: [],
				lineStart: 1,
				lineEnd: 3
			}
			const hostileCucumberDef = {
				keyword: 'When' as const,
				pattern: '{} {} {} {} {} {} {} {} {} x',
				isRegex: false,
				parameters: [],
				lineStart: 4,
				lineEnd: 6
			}

			const start = Date.now()
			expect(doesStepDefinitionMatchText(hostileRegexDef, `${'a'.repeat(40)}!`)).toBe(false)
			expect(doesStepDefinitionMatchText(hostileCucumberDef, `${'a '.repeat(60)}y`)).toBe(false)
			expect(Date.now() - start).toBeLessThan(100)
		})

		it('still matches valid Cucumber expressions and safe regexes', () => {
			const rx = compileCucumberPattern('I have {int} item(s) in my cart/bag')
			expect(rx.test('I have 3 items in my cart')).toBe(true)
			expect(rx.test('I have 1 item in my bag')).toBe(true)
		})
	})

	describe('Redaction ReDoS and 230 KB single-line resilience', () => {
		it('handles 230 KB single-line strings and unclosed-quote backslash storms quickly', () => {
			const repeatA = 'a'.repeat(230_000)
			const repeatHyphen = 'a-'.repeat(115_000)
			const backslashStorm = `api_key='${'\\'.repeat(40)}x`

			const start = Date.now()
			expect(redactSourceSecrets(repeatA)).toBe(repeatA)
			expect(redactSourceSecrets(repeatHyphen)).toBe(repeatHyphen)
			expect(redactCommentMessage(repeatA)).toBe(repeatA)
			expect(redactCommentMessage(backslashStorm)).toBe('api_key=<redacted>')
			expect(Date.now() - start).toBeLessThan(500)
		})

		it('continues redacting DB URIs, bearer tokens, and secret assignments', () => {
			const src = [
				'const db = "postgres://admin:supersecret@db.internal:5432/app"',
				'const auth = "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456"',
				'const api_key = "my-very-secret-api-key-value"'
			].join('\n')

			const redacted = redactSourceSecrets(src)
			expect(redacted).not.toContain('supersecret')
			expect(redacted).not.toContain('eyJhbGciOiJIUzI1NiJ9')
			expect(redacted).not.toContain('my-very-secret-api-key-value')
		})

		it('handles unclosed distinct SQL dollar-quote tags in linear time without quadratic slowdown', () => {
			const manyUnclosed = Array.from({ length: 2000 }, (_, i) => `$t${i}$`).join(' SELECT ')
			const start = Date.now()
			const cleaned = identifiersOnly(manyUnclosed)
			expect(Date.now() - start).toBeLessThan(200)
			expect(cleaned).toContain('SELECT')

			expect(identifiersOnly('SELECT $body$secret payload$body$, $tag$nested $x$ val$tag$ FROM t')).toBe('SELECT ?, ? FROM t')
		})
	})

	describe('In-file time bounds and 230 KB single-line fact extraction', () => {
		it('skips heavy regex extraction on 230 KB single-line files in milliseconds', () => {
			const hugeSingleLineTs = `const payload = "${'a-'.repeat(115_000)}"; // TODO: ${'x'.repeat(2000)}`
			const start = Date.now()
			const result = extractBasicFileFacts('src/minified.ts', hugeSingleLineTs, 'other')
			expect(Date.now() - start).toBeLessThan(150)
			expect(result.facts.kind).toBe('other')
		})

		it('honors an expired per-file deadlineMs immediately inside extractBasicFileFacts', () => {
			const content = `
				import { foo } from './foo'
				export interface Bar { id: string }
				export function baz() { return foo() }
			`
			const res = extractBasicFileFacts('src/sample.ts', content, 'other', undefined, undefined, [], {
				deadlineMs: Date.now() - 1
			})
			expect(res.imports).toEqual([])
			expect(res.exports).toEqual([])
		})
	})

	describe('Deeply nested JSON depth guard', () => {
		it('detects excessive nesting depth iteratively and rejects deeply nested JSON without stack overflow', () => {
			const deepJson = `${'{"a":'.repeat(15_000)}1${'}'.repeat(15_000)}`

			expect(exceedsJsonDepth(deepJson, 64)).toBe(true)
			expect(() => safeJsonParse(deepJson)).toThrow(/maximum nesting depth/i)

			const validJson = '{"name":"ok","nested":{"a":[1,2,3]}}'
			expect(exceedsJsonDepth(validJson, 64)).toBe(false)
			expect(safeJsonParse<{ name: string }>(validJson).name).toBe('ok')
		})

		it('parses deeply nested locale JSON files without throwing a stack overflow', () => {
			const deepLocale = `${'{"a":'.repeat(10_000)}"hello"${'}'.repeat(10_000)}`
			const start = Date.now()
			const res = analyzeLocaleFile('locales/en.json', deepLocale)
			expect(Date.now() - start).toBeLessThan(300)
			expect(Array.isArray(res.localeKeys)).toBe(true)
		})

		it('indexes a workspace containing hostile .gitignore, 230 KB single-line file, and deeply nested JSON safely', async () => {
			const root = makeTempWorkspace()
			mkdirSync(join(root, 'locales'), { recursive: true })
			mkdirSync(join(root, 'src'), { recursive: true })

			writeFileSync(
				join(root, '.gitignore'),
				`${'**/'.repeat(40)}ignored.txt\n${'a*'.repeat(35)}b\n`,
				'utf-8'
			)
			writeFileSync(join(root, 'tsconfig.json'), '{}', 'utf-8')
			writeFileSync(
				join(root, 'package.json'),
				`${'{"a":'.repeat(10_000)}1${'}'.repeat(10_000)}`,
				'utf-8'
			)
			writeFileSync(
				join(root, 'locales', 'en.json'),
				`${'{"k":'.repeat(10_000)}"val"${'}'.repeat(10_000)}`,
				'utf-8'
			)
			writeFileSync(
				join(root, 'src', 'huge.ts'),
				`export const data = "${'a-'.repeat(115_000)}"`,
				'utf-8'
			)
			writeFileSync(
				join(root, 'src', 'good.ts'),
				`export function hello(): string { return 'world' }\n`,
				'utf-8'
			)

			const start = Date.now()
			const index = await getOrSyncWorkspaceIndex(root, { forceCold: true, timeoutMs: 5_000 })
			expect(Date.now() - start).toBeLessThan(2_000)
			expect(index.files.has('src/good.ts')).toBe(true)
		})

		it('safely rejects deeply nested workspace manifests in pathConfinement helpers without stack overflow', () => {
			const root = makeTempWorkspace()
			const deepJson = `${'{"a":'.repeat(15_000)}1${'}'.repeat(15_000)}`
			writeFileSync(join(root, 'package.json'), deepJson, 'utf-8')

			expect(() => hasKatluxPackages(root)).not.toThrow()
			expect(hasKatluxPackages(root)).toBe(false)
			expect(() => hasProjectSignals(root)).not.toThrow()
			expect(hasProjectSignals(root)).toBe(false)
			expect(() => hasInspectableProjectSignals(root)).not.toThrow()
			expect(hasInspectableProjectSignals(root)).toBe(false)

			const monorepoRoot = makeTempWorkspace()
			mkdirSync(join(monorepoRoot, 'packages', 'aaa-hostile'), { recursive: true })
			mkdirSync(join(monorepoRoot, 'packages', 'zzz-valid'), { recursive: true })
			writeFileSync(
				join(monorepoRoot, 'package.json'),
				JSON.stringify({ name: 'mono', private: true, workspaces: ['packages/*'] }),
				'utf-8'
			)
			writeFileSync(join(monorepoRoot, 'packages', 'aaa-hostile', 'package.json'), deepJson, 'utf-8')
			writeFileSync(
				join(monorepoRoot, 'packages', 'zzz-valid', 'package.json'),
				JSON.stringify({ name: 'valid-app', dependencies: { '@katlux/toolkit': '^0.1.0' } }),
				'utf-8'
			)

			expect(() => hasKatluxPackages(monorepoRoot)).not.toThrow()
			expect(hasKatluxPackages(monorepoRoot)).toBe(true)
			expect(hasProjectSignals(monorepoRoot)).toBe(true)
		})
	})
})
