import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { setTestServerRoot } from '@katlux/mcp-core'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handleValidateCode } from '../src/tools/validateCode.js'

describe('Katlux MCP Code Validator', () => {
	// ── 1. Backward-compatible code string mode tests ───────────────────────────
	describe('raw code string mode (backward compatibility)', () => {
		it('passes clean, idiomatic Katlux code', () => {
			const snippet = `
<template lang="pug">
KPanel(title="Dashboard")
  KDatatable(:dataProvider="provider" :visibleFields="['id', 'name']")
</template>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
}
</style>
`
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.valid).toBe(true)
			expect(result.issueCount).toBe(0)
		})

		it('flags inline styles with error severity', () => {
			const snippet = `KButton(style="margin-top: 10px") Click`
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.valid).toBe(false)
			expect(result.issues.some((i: { message: string }) => i.message.includes('Inline style'))).toBe(true)
		})

		it('flags hardcoded hex colors with token recommendations', () => {
			const snippet = `
.card {
  background-color: #3b82f6;
}
`
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.issues.some((i: { message: string }) => i.message.includes('Hardcoded hex color'))).toBe(true)
			expect(result.issues[0].suggestion).toContain('var(--')
		})

		it('flags deep relative imports', () => {
			const snippet = `import { useKatluxForm } from '../../../../composables/useKatluxForm'`
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.valid).toBe(false)
			expect(result.issues.some((i: { message: string }) => i.message.includes('Deep relative import'))).toBe(true)
		})

		it('flags :busy prop on KButton and suggests :loading', () => {
			const snippet = `KButton(:busy="isSaving") Save`
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.valid).toBe(false)
			expect(result.issues.some((i: { message: string }) => i.message.includes('":loading"'))).toBe(true)
		})

		it('accepts :loading prop on KButton as valid', () => {
			const snippet = `KButton(:loading="isSaving") Save`
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.valid).toBe(true)
			expect(result.issueCount).toBe(0)
		})

		it('validates multi-line Pug component prop blocks with exact line numbers', () => {
			const snippet = [
				'<template lang="pug">',
				'KModal(',
				'  v-model="isOpen"',
				'  :unknownProp="123"',
				')',
				'</template>'
			].join('\n')
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.issues.length).toBe(1)
			expect(result.issues[0].line).toBe(4)
			expect(result.issues[0].message).toContain('unknownProp')
		})

		it('flags KDatatable without :dataProvider', () => {
			const snippet = `KDatatable(:columns="columns")`
			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.valid).toBe(false)
			expect(result.issues.some((i: { message: string }) => i.message.includes(':dataProvider'))).toBe(true)
		})
	})

	// ── 2. Parameter constraint & mutual exclusion tests ─────────────────────────
	describe('input validation constraints', () => {
		it('returns a validation error when neither code nor filePath is provided', () => {
			const res = handleValidateCode({})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Validation Error: Exactly one of "code" or "filePath" must be provided.')
		})

		it('returns a validation error when both code and filePath are provided', () => {
			const res = handleValidateCode({ code: '<template></template>', filePath: 'pages/index.vue' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Validation Error: Exactly one of "code" or "filePath" must be provided.')
		})
	})

	// ── 3. Workspace fixture tests (filePath mode) ──────────────────────────────
	describe('filePath mode & project validation', () => {
		let testWs: string

		beforeAll(() => {
			testWs = mkdtempSync(join(tmpdir(), 'katlux-validator-test-'))
			setTestServerRoot(testWs)
			// Create project manifest so assertInspectableRoot succeeds
			writeFileSync(
				join(testWs, 'package.json'),
				JSON.stringify({
					name: 'test-app',
					dependencies: { vue: '^3.5.0', '@katlux/toolkit': '^0.1.0' }
				})
			)

			// Create directory structures
			mkdirSync(join(testWs, 'pages', 'orders'), { recursive: true })
			mkdirSync(join(testWs, 'presets', 'modern', 'components', 'KAlert'), { recursive: true })
			mkdirSync(join(testWs, 'presets', 'modern', 'assets', 'scss'), { recursive: true })
			mkdirSync(join(testWs, 'services'), { recursive: true })
		})

		afterAll(() => {
			setTestServerRoot(process.cwd())
			rmSync(testWs, { recursive: true, force: true })
		})

		it('rejects secret denylisted files (.env, credentials, keys)', () => {
			writeFileSync(join(testWs, '.env'), 'SECRET_KEY=123456')
			writeFileSync(join(testWs, '.env.local'), 'API_TOKEN=xyz')
			writeFileSync(join(testWs, 'id_rsa'), 'PRIVATE_KEY')

			const resEnv = handleValidateCode({ cwd: testWs, filePath: '.env' })
			expect(resEnv.isError).toBe(true)
			expect(resEnv.content[0].text).toContain('secret denylist')

			const resLocal = handleValidateCode({ cwd: testWs, filePath: '.env.local' })
			expect(resLocal.isError).toBe(true)
			expect(resLocal.content[0].text).toContain('secret denylist')

			const resKey = handleValidateCode({ cwd: testWs, filePath: 'id_rsa' })
			expect(resKey.isError).toBe(true)
			expect(resKey.content[0].text).toContain('secret denylist')
		})

		it('rejects path traversal attempts escaping workspace root', () => {
			const res = handleValidateCode({ cwd: testWs, filePath: '../../etc/passwd' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Security Error')
		})

		it('returns single-line OK output for clean files', () => {
			const cleanFilePath = 'pages/orders/clean.vue'
			writeFileSync(
				join(testWs, cleanFilePath),
				`<template lang="pug">
KPanel(title="Orders")
  KDatatable(:dataProvider="ordersProvider" :visibleFields="['id', 'total']")
</template>

<style lang="scss" scoped>
.title {
  color: var(--primary-500);
}
</style>
`
			)

			const res = handleValidateCode({ cwd: testWs, filePath: cleanFilePath })
			expect(res.isError).toBeFalsy()
			expect(res.content[0].text).toContain('pages/orders/clean.vue: OK')
			expect(res.content[0].text).toContain('<untrusted-workspace-content>')
			expect(res.content[0].text).toContain('</untrusted-workspace-content>')
		})

		it('validates fixture .vue file (Pug) with correct line numbers and compact format', () => {
			const pugFilePath = 'pages/orders/index.vue'
			// L1: <template lang="pug">
			// L2: KDatatable(:dataProvider="provider" pagesize="25")
			// L3: KDatePicker(:calendarDefinedDays="[]")
			// L4: </template>
			// L5: 
			// L6: <style lang="scss" scoped>
			// L7: .header {
			// L8:   color: #ff0000;
			// L9: }
			// L10: </style>
			writeFileSync(
				join(testWs, pugFilePath),
				`<template lang="pug">
KDatatable(:dataProvider="provider" pagesize="25")
KDatePicker(:calendarDefinedDays="[]")
</template>

<style lang="scss" scoped>
.header {
  color: #ff0000;
}
</style>
`
			)

			const res = handleValidateCode({ cwd: testWs, filePath: pugFilePath })
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('pages/orders/index.vue')
			expect(text).toContain('L2 error   KDatatable unknown prop "pagesize" (did you mean "pageSize"?)')
			expect(text).toContain('L3 error   [deprecated] prop "calendarDefinedDays" is deprecated — use "definedDays" instead')
			expect(text).toContain('L8 warning hardcoded color "#ff0000" — use a --k-* token')
			expect(text).toContain('3 issues (2 errors, 1 warning)')
		})

		it('validates fixture .vue file (HTML template) with multiline attributes and line mapping', () => {
			const htmlFilePath = 'pages/orders/html-test.vue'
			writeFileSync(
				join(testWs, htmlFilePath),
				`<template>
  <div class="orders">
    <KDatatable
      :dataProvider="provider"
      pagesize="25"
      @page-change="onPage"
    />
    <KButton :loading="isSaving">Save</KButton>
  </div>
</template>
`
			)

			const res = handleValidateCode({ cwd: testWs, filePath: htmlFilePath })
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('pages/orders/html-test.vue')
			// Line 5 has pagesize="25"
			expect(text).toContain('L5 error   KDatatable unknown prop "pagesize" (did you mean "pageSize"?)')
			// Line 6 has @page-change="onPage"
			expect(text).toContain('L6 error   [deprecated] event "@page-change" on <KDatatable> is deprecated — use "@update:currentPage"')
			// Line 8 has :loading="isSaving" which is valid on KButton
			expect(text).not.toContain('KButton does not have a ":loading" prop')
		})

		it('validates preset component override against preset-contracts.manifest.json', () => {
			const presetCompPath = 'presets/modern/components/KAlert/KAlert.vue'
			// Contract for KAlert:
			// props: modelValue, type, title, dismissible, icon, hideIcon
			// emits: update:modelValue, dismiss
			// slots: default
			writeFileSync(
				join(testWs, presetCompPath),
				`<template>
  <div class="k-alert">
    <slot name="unknownSlot" />
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  modelValue?: boolean
  unknownCustomProp?: string
}>()

const emit = defineEmits<{
  (e: 'someOtherEmit'): void
}>()
</script>
`
			)

			const res = handleValidateCode({ cwd: testWs, filePath: presetCompPath })
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			// Unknown slot used in template
			expect(text).toContain('Unknown slot "unknownSlot" used in preset <KAlert>')
			// Unrecognized prop in defineProps
			expect(text).toContain('Preset component <KAlert> defines unrecognized prop "unknownCustomProp" not in contract.')
			// Missing contract emits
			expect(text).toContain('Preset component <KAlert> is missing contract emit "update:modelValue"')
			expect(text).toContain('Preset component <KAlert> is missing contract emit "dismiss"')
		})

		it('validates preset stylesheet --k-* variables against tokens.manifest.json', () => {
			const scssPath = 'presets/modern/assets/scss/css-variables.scss'
			writeFileSync(
				join(testWs, scssPath),
				`[data-preset~="modern"] {
  // Valid token
  --primary-500: #8b5cf6;
  --k-datatable-row-height: 48px;

  // Typo in token
  --k-datatable-row-heigt: 50px;

  // Deprecated token
  --k-color-primary: #8b5cf6;

  // Unknown token with no close match
  --k-totally-random-unknown-token: 10px;
}
`
			)

			const res = handleValidateCode({ cwd: testWs, filePath: scssPath })
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			// Typo suggestion
			expect(text).toContain('Unknown design token "--k-datatable-row-heigt" (did you mean "--k-datatable-row-height"?)')
			// Deprecated token
			expect(text).toContain('[deprecated] token "--k-color-primary" is deprecated — use "--primary-500" instead')
			// Unknown token
			expect(text).toContain('Unknown design token "--k-totally-random-unknown-token". Not found in Katlux design tokens manifest.')
			// Ensure valid hex colors in css-variables.scss are NOT flagged as warnings
			expect(text).not.toContain('Hardcoded hex color')
			expect(text).not.toContain('hardcoded color')
		})

		it('flags @deprecated imported symbols from local source files', () => {
			// Create a local service with a deprecated exported function
			writeFileSync(
				join(testWs, 'services', 'legacyAuth.ts'),
				`/**
 * @deprecated Use useModernAuth instead
 */
export const useLegacyAuth = () => {
  return { user: null }
}
`
			)

			const consumerPage = 'pages/orders/auth-test.vue'
			writeFileSync(
				join(testWs, consumerPage),
				`<template lang="pug">
div
</template>

<script setup lang="ts">
import { useLegacyAuth } from '../../services/legacyAuth'
const auth = useLegacyAuth()
</script>
`
			)

			const res = handleValidateCode({ cwd: testWs, filePath: consumerPage })
			expect(res.isError).toBeFalsy()
			const text = res.content[0].text

			expect(text).toContain('[deprecated] symbol "useLegacyAuth" is deprecated — Use useModernAuth instead')
		})

		it('safely escapes regex metacharacters in imported symbol names to prevent ReDoS/SyntaxError (BUG-077)', () => {
			writeFileSync(
				join(testWs, 'services', 'normalExports.ts'),
				`/**
 * @deprecated Use modernHelper instead
 */
export const $specialLegacyHelper = () => true
export const ${'a'.repeat(500)} = 1
`
			)

			const malPage = 'pages/orders/redos-test.vue'
			writeFileSync(
				join(testWs, malPage),
				`<template lang="pug">
div
</template>

<script setup lang="ts">
import { ([a-zA-Z]+)*$, $specialLegacyHelper } from '../../services/normalExports'
</script>
`
			)

			const start = performance.now()
			const res = handleValidateCode({ cwd: testWs, filePath: malPage })
			const elapsed = performance.now() - start

			expect(res.isError).toBeFalsy()
			expect(elapsed).toBeLessThan(200)
			// Adjacent positive: $specialLegacyHelper still detected as deprecated
			expect(res.content[0].text).toContain('[deprecated] symbol "$specialLegacyHelper" is deprecated — Use modernHelper instead')
		})

		it('rejects filePath targets inside node_modules', () => {
			mkdirSync(join(testWs, 'node_modules/some-pkg'), { recursive: true })
			writeFileSync(join(testWs, 'node_modules/some-pkg/index.vue'), '<template><div /></template>\n')

			const res = handleValidateCode({ cwd: testWs, filePath: 'node_modules/some-pkg/index.vue' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toMatch(/Security Error/)
		})

		it('allows standalone Vue 3 + Vite plugin imports without false-positive Zero-Import warnings', () => {
			const snippet = [
				"import katlux from '@katlux/toolkit/vite'",
				"import { createKatlux } from '@katlux/toolkit/vue'",
				"import modern from '@katlux/preset-modern/vite'",
				"import modernVue from '@katlux/preset-modern/vue'",
				'export const plugins = [katlux({ presets: [modern()] })]',
				'export const setup = () => createKatlux({ presets: [modernVue()] })'
			].join('\n')

			const res = handleValidateCode({ code: snippet })
			const result = JSON.parse(res.content[0].text)
			expect(result.valid).toBe(true)
			expect(result.issueCount).toBe(0)
		})
	})
})
