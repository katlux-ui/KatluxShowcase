import { describe, it, expect, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, unlinkSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	handleInspectProject,
	clearWorkspaceIndexCache,
	getOrSyncWorkspaceIndex,
	analyzeStyleContent,
	extractDynamicClassNames,
	analyzeVueComponent,
	extractBasicFileFacts,
	setTestServerRoot
} from '../src/index.js'

const createdDirs: string[] = []

function makeFixture(): string {
	const dir = mkdtempSync(join(tmpdir(), 'katlux-styles-tokens-'))
	setTestServerRoot(dir)
	createdDirs.push(dir)
	writeFileSync(
		join(dir, 'package.json'),
		JSON.stringify({ name: 'styles-fixture', dependencies: { vue: '^3.5.0', nuxt: '^3.15.0' } })
	)
	writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')
	return dir
}

afterEach(() => {
	setTestServerRoot(process.cwd())
	clearWorkspaceIndexCache()
	while (createdDirs.length > 0) {
		const dir = createdDirs.pop()!
		rmSync(dir, { recursive: true, force: true })
	}
})

describe('CSS/SCSS Class Selectors, Token Consumption & Style Usage Graph', () => {
	describe('1. Standalone CSS and SCSS extraction', () => {
		it('extracts class selectors, --token definitions, var(--token) consumptions, and SCSS $variables/@mixins with line numbers', () => {
			const scss = [
				"@use './tokens';",
				"// .commented-out-class { color: var(--commented-token); }",
				'/* --commented-def: #000; */',
				'$brand-primary: #3b82f6;',
				'$spacing-md: 16px;',
				'',
				'@mixin flex-center($gap: 8px) {',
				'  display: flex;',
				'  gap: $gap;',
				'  padding: math.div($spacing-md, 2);',
				'}',
				'',
				':root {',
				'  --surface-bg: #ffffff;',
				'  --surface-fg: var(--text-primary, var(--text-fallback));',
				'}',
				'',
				'.action-card, .action-card--elevated {',
				'  @include flex-center;',
				'  color: $brand-primary;',
				'  background: var(--surface-bg);',
				'  background-image: url(./assets/pattern.png);',
				'  opacity: 0.95;',
				'  &__header {',
				'    margin-bottom: var(--missing-spacing);',
				'  }',
				'}',
				'',
				'.primary-cta {',
				'  @extend .action-card;',
				'}'
			].join('\n')

			const facts = analyzeStyleContent(scss, { lang: 'scss', isScss: true })

			expect(facts.importedFiles).toEqual(['./tokens'])
			expect(facts.definedTokens).toEqual([
				{ name: '--surface-bg', line: 14 },
				{ name: '--surface-fg', line: 15 }
			])
			expect(facts.usedTokens).toEqual([
				{ name: '--text-primary', line: 15 },
				{ name: '--text-fallback', line: 15 },
				{ name: '--surface-bg', line: 21 },
				{ name: '--missing-spacing', line: 25 }
			])
			expect(facts.definedScssVars).toEqual([
				{ name: '$brand-primary', line: 4 },
				{ name: '$spacing-md', line: 5 }
			])
			// $gap is a local @mixin parameter so it must NOT leak as an external usage
			expect(facts.usedScssVars).toEqual([
				{ name: '$spacing-md', line: 10 },
				{ name: '$brand-primary', line: 20 }
			])
			expect(facts.definedMixins).toEqual([{ name: 'flex-center', line: 7 }])
			expect(facts.usedMixins).toEqual([{ name: 'flex-center', line: 19 }])

			const defClassNames = (facts.definedClasses || []).map(c => c.name)
			expect(defClassNames).toContain('action-card')
			expect(defClassNames).toContain('action-card--elevated')
			expect(defClassNames).toContain('action-card__header')
			expect(defClassNames).toContain('primary-cta')
			// Must NOT misparse decimals, url() paths, SCSS math.div(), or commented classes
			expect(defClassNames).not.toContain('95')
			expect(defClassNames).not.toContain('png')
			expect(defClassNames).not.toContain('div')
			expect(defClassNames).not.toContain('commented-out-class')

			expect(facts.usedClasses).toEqual([{ name: 'action-card', line: 30 }])
		})

		it('wires standalone .css and .scss facts via extractBasicFileFacts', () => {
			const css = [
				':root {',
				'  --accent-color: #10b981;',
				'}',
				'.badge {',
				'  color: var(--accent-color);',
				'  border-color: var(--undefined-border);',
				'}'
			].join('\n')

			const res = extractBasicFileFacts('styles/badges.css', css, 'other')
			expect(res.facts.styles?.definedTokens).toEqual([{ name: '--accent-color', line: 2 }])
			expect(res.facts.styles?.usedTokens).toEqual([
				{ name: '--accent-color', line: 5 },
				{ name: '--undefined-border', line: 6 }
			])
			expect(res.facts.styles?.definedClasses).toEqual([{ name: 'badge', line: 4 }])
		})
	})

	describe('2. Dynamic :class bindings & Vue SFC scoped styles', () => {
		it('extracts static and dynamic :class bindings while ignoring comparison string literals', () => {
			expect(
				extractDynamicClassNames("{ 'is-active': status === 'ready', disabled: isDisabled }")
			).toEqual(['is-active', 'disabled'])

			expect(
				extractDynamicClassNames("['card-shell', isOpen ? 'is-open' : 'is-closed', { highlighted: isHi }]")
			).toEqual(['card-shell', 'is-open', 'is-closed', 'highlighted'])
		})

		it('distinguishes Vue SFC scoped class definitions, dynamic :class usages, and token definitions vs consumptions', () => {
			const sfc = [
				'<template>',
				'  <div class="panel-root" :class="{ \'is-expanded\': expanded, \'is-loading\': state === \'pending\' }">',
				'    <span :class="[variantClass, isErr ? \'has-error\' : \'\']">Text</span>',
				'  </div>',
				'</template>',
				'',
				'<script setup lang="ts">',
				'const expanded = true',
				'</script>',
				'',
				'<style lang="scss" scoped>',
				'.panel-root {',
				'  --panel-padding: 12px;',
				'  padding: var(--panel-padding);',
				'  color: var(--theme-text);',
				'}',
				'.is-expanded { max-height: 500px; }',
				'.has-error { border-color: red; }',
				'.unused-scoped-box { opacity: 0.5; }',
				':deep(.child-inner) { margin: 0; }',
				'</style>'
			].join('\n')

			const vueFacts = analyzeVueComponent('components/PanelBox.vue', sfc)
			const usedNames = new Set((vueFacts.styles.usedClasses || []).map(c => c.name))
			expect(usedNames.has('panel-root')).toBe(true)
			expect(usedNames.has('is-expanded')).toBe(true)
			expect(usedNames.has('is-loading')).toBe(true)
			expect(usedNames.has('has-error')).toBe(true)
			expect(usedNames.has('pending')).toBe(false)
			expect(usedNames.has('unused-scoped-box')).toBe(false)

			expect(vueFacts.styles.definedTokens).toEqual([{ name: '--panel-padding', line: 13 }])
			expect(vueFacts.styles.usedTokens).toEqual([
				{ name: '--panel-padding', line: 14 },
				{ name: '--theme-text', line: 15 }
			])

			const deepCls = vueFacts.styles.definedClasses?.find(c => c.name === 'child-inner')
			expect(deepCls).toMatchObject({ name: 'child-inner', line: 20, scoped: true, isDeepOrGlobal: true })
		})
	})

	describe('3. ProjectGraph edges, diagnostics, and katlux_inspect_project slice', () => {
		it('links token/class/SCSS definitions to consumers and flags undefined tokens and unused scoped classes', async () => {
			const dir = makeFixture()
			mkdirSync(join(dir, 'styles'), { recursive: true })
			mkdirSync(join(dir, 'components'), { recursive: true })
			mkdirSync(join(dir, 'pages'), { recursive: true })

			writeFileSync(
				join(dir, 'styles/_tokens.scss'),
				[
					'$radius-lg: 12px;',
					'@mixin card-shadow {',
					'  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);',
					'}',
					':root {',
					'  --brand-accent: #6366f1;',
					'}'
				].join('\n')
			)

			writeFileSync(
				join(dir, 'styles/theme.scss'),
				[
					"@use './tokens';",
					'.global-badge {',
					'  border-radius: $radius-lg;',
					'  background: var(--brand-accent);',
					'}'
				].join('\n')
			)

			writeFileSync(
				join(dir, 'components/StatusPill.vue'),
				[
					'<template>',
					'  <span class="pill-base" :class="{ \'pill-active\': active }">OK</span>',
					'</template>',
					'<script setup lang="ts">',
					'const active = true',
					'</script>',
					'<style lang="scss" scoped>',
					"@import '../styles/tokens';",
					'.pill-base {',
					'  @include card-shadow;',
					'  color: var(--brand-accent);',
					'  border-color: var(--missing-pill-border);',
					'}',
					'.pill-active {',
					'  font-weight: 700;',
					'}',
					'.orphan-scoped-cls {',
					'  display: none;',
					'}',
					':deep(.nested-slot-item) {',
					'  color: inherit;',
					'}',
					'</style>'
				].join('\n')
			)

			const index = await getOrSyncWorkspaceIndex(dir)

			// Verify ProjectGraph edges distinguish definition vs consumption with line numbers
			const brandTokenHub = index.graph.getNode('token#--brand-accent')!
			expect(brandTokenHub).toBeDefined()
			expect(brandTokenHub.uses.has('styles/_tokens.scss')).toBe(true)
			expect(brandTokenHub.usedBy.has('styles/theme.scss')).toBe(true)
			expect(brandTokenHub.usedBy.has('components/StatusPill.vue')).toBe(true)
			expect(brandTokenHub.metadata?.styleDefinedIn).toEqual([
				{ filePath: 'styles/_tokens.scss', line: 6 }
			])
			expect(brandTokenHub.metadata?.styleUsedIn).toEqual([
				{ filePath: 'components/StatusPill.vue', line: 11 },
				{ filePath: 'styles/theme.scss', line: 4 }
			])
			expect(brandTokenHub.metadata?.styleDiagnostics).toBeUndefined()

			// Stylesheet @use/@import file edges
			expect(index.graph.getNode('styles/theme.scss')?.uses.has('styles/_tokens.scss')).toBe(true)
			expect(index.graph.getNode('components/StatusPill.vue')?.uses.has('styles/_tokens.scss')).toBe(true)

			// Undefined token diagnostic
			const missingTokenHub = index.graph.getNode('token#--missing-pill-border')!
			expect(missingTokenHub).toBeDefined()
			expect(missingTokenHub.metadata?.styleDefinedIn).toEqual([])
			expect(missingTokenHub.metadata?.styleUsedIn).toEqual([
				{ filePath: 'components/StatusPill.vue', line: 12 }
			])
			expect(missingTokenHub.metadata?.styleDiagnostics).toEqual([
				expect.objectContaining({
					kind: 'undefined-token',
					name: '--missing-pill-border',
					filePath: 'components/StatusPill.vue',
					line: 12
				})
			])

			// Dynamic :class usage prevents false unused warning on .pill-active
			const activeClassHub = index.graph.getNode('class#pill-active')!
			expect(activeClassHub.metadata?.styleDiagnostics).toBeUndefined()

			// Scoped class with no template/@extend usage is flagged
			const orphanClassHub = index.graph.getNode('class#orphan-scoped-cls')!
			expect(orphanClassHub.metadata?.styleDiagnostics).toEqual([
				expect.objectContaining({
					kind: 'unused-scoped-class',
					name: 'orphan-scoped-cls',
					filePath: 'components/StatusPill.vue',
					line: 17
				})
			])

			// :deep() scoped class is NOT flagged as unused
			const deepClassHub = index.graph.getNode('class#nested-slot-item')!
			expect(deepClassHub.metadata?.styleDiagnostics).toBeUndefined()

			// Slice on --brand-accent reports definer + all consumers
			const tokenSlice = await handleInspectProject({
				scope: 'slice',
				target: '--brand-accent',
				cwd: dir
			})
			const tokenText = tokenSlice.content[0].text
			expect(tokenText).toContain('Stylings & Design Tokens:')
			expect(tokenText).toContain('token: --brand-accent')
			expect(tokenText).toContain('definedIn: styles/_tokens.scss:L6')
			expect(tokenText).toContain('components/StatusPill.vue:L11')
			expect(tokenText).toContain('styles/theme.scss:L4')

			// Slice on undefined token flags warning
			const missingSlice = await handleInspectProject({
				scope: 'slice',
				target: '--missing-pill-border',
				cwd: dir
			})
			const missingText = missingSlice.content[0].text
			expect(missingText).toContain('warning: undefined token')
			expect(missingText).toContain('definedIn: none')
			expect(missingText).toContain('components/StatusPill.vue:L12')

			// Slice on .pill-active (with leading dot) shows definition and dynamic :class consumer
			const classSlice = await handleInspectProject({
				scope: 'slice',
				target: '.pill-active',
				cwd: dir
			})
			const classText = classSlice.content[0].text
			expect(classText).toContain('class: .pill-active')
			expect(classText).toContain('definedIn: components/StatusPill.vue:L14 [scoped]')
			expect(classText).toContain('usedIn: components/StatusPill.vue:L2')

			// Slice on unused scoped class flags warning
			const orphanSlice = await handleInspectProject({
				scope: 'slice',
				target: 'orphan-scoped-cls',
				cwd: dir
			})
			expect(orphanSlice.content[0].text).toContain('warning: unused scoped class at components/StatusPill.vue:L17')

			// Slice on SCSS mixin reports definer and consumer
			const mixinSlice = await handleInspectProject({
				scope: 'slice',
				target: '@mixin card-shadow',
				cwd: dir
			})
			const mixinText = mixinSlice.content[0].text
			expect(mixinText).toContain('scss-mixin: @mixin card-shadow')
			expect(mixinText).toContain('definedIn: styles/_tokens.scss:L2')
			expect(mixinText).toContain('usedIn: components/StatusPill.vue:L10')
		})

		it('updates style diagnostics on warm incremental sync when token definition is removed or added', async () => {
			const dir = makeFixture()
			mkdirSync(join(dir, 'styles'), { recursive: true })
			mkdirSync(join(dir, 'components'), { recursive: true })

			const tokensPath = join(dir, 'styles/tokens.css')
			writeFileSync(tokensPath, ':root {\n  --ephemeral-color: #ef4444;\n}\n')
			writeFileSync(
				join(dir, 'components/Box.vue'),
				'<template><div class="box">Box</div></template>\n<style scoped>\n.box { color: var(--ephemeral-color); }\n</style>\n'
			)

			const idx1 = await getOrSyncWorkspaceIndex(dir)
			expect(idx1.graph.getNode('token#--ephemeral-color')?.metadata?.styleDiagnostics).toBeUndefined()

			// Remove --ephemeral-color definition and bump timestamp
			const future = new Date(Date.now() + 2000)
			writeFileSync(tokensPath, ':root {\n  --other-color: #111111;\n}\n')
			utimesSync(tokensPath, future, future)

			const idx2 = await getOrSyncWorkspaceIndex(dir)
			expect(idx2.graph.getNode('token#--ephemeral-color')?.metadata?.styleDefinedIn).toEqual([])
			expect(idx2.graph.getNode('token#--ephemeral-color')?.metadata?.styleDiagnostics).toEqual([
				expect.objectContaining({
					kind: 'undefined-token',
					name: '--ephemeral-color',
					filePath: 'components/Box.vue',
					line: 3
				})
			])

			// Delete tokens.css completely and confirm clean pruning
			unlinkSync(tokensPath)
			const idx3 = await getOrSyncWorkspaceIndex(dir)
			expect(idx3.graph.getNode('token#--other-color')).toBeUndefined()
			expect(idx3.graph.getNode('token#--ephemeral-color')?.metadata?.styleDiagnostics).toHaveLength(1)
		})
	})
})
