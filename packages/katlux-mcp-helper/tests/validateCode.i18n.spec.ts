import { describe, it, expect, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import {
	clearWorkspaceIndexCache,
	getOrSyncWorkspaceIndex,
	handleInspectProject as handleCoreInspectProject,
	setTestServerRoot
} from '@katlux/mcp-core'
import { handleValidateCode } from '../src/tools/validateCode.js'
import { katluxEnricher } from '../src/index.js'

const createdDirs: string[] = []

function makeFixture(): string {
	const dir = mkdtempSync(join(tmpdir(), 'katlux-task074-helper-'))
	setTestServerRoot(dir)
	createdDirs.push(dir)
	writeFileSync(
		join(dir, 'package.json'),
		JSON.stringify({
			name: 'task074-helper-app',
			dependencies: { vue: '^3.5.0', nuxt: '^3.15.0', '@katlux/toolkit': '^0.1.0-alpha.24' }
		})
	)
	return dir
}

afterEach(() => {
	setTestServerRoot(process.cwd())
	clearWorkspaceIndexCache()
	while (createdDirs.length > 0) {
		rmSync(createdDirs.pop()!, { recursive: true, force: true })
	}
})

describe('TASK-074 (Helper): i18n Validation & Known Katlux Auto-Import Graph', () => {
	it('warns on missing translation keys and missing secondary locales while ignoring dynamic template keys', () => {
		const dir = makeFixture()
		mkdirSync(join(dir, 'locales'), { recursive: true })
		mkdirSync(join(dir, 'pages'), { recursive: true })

		writeFileSync(
			join(dir, 'locales/en.json'),
			JSON.stringify(
				{
					orders: {
						title: 'Orders',
						onlyEn: 'Only English'
					}
				},
				null,
				2
			)
		)
		writeFileSync(
			join(dir, 'locales/tr.json'),
			JSON.stringify(
				{
					orders: {
						title: 'Siparişler'
					}
				},
				null,
				2
			)
		)
		writeFileSync(
			join(dir, 'pages/orders.vue'),
			[
				'<template>',
				'  <div>',
				`    <h1>{{ t('orders.title') }}</h1>`,
				`    <p>{{ $t('orders.onlyEn') }}</p>`,
				`    <p>{{ t('orders.doesNotExist') }}</p>`,
				`    <span>{{ t(\`status.\${statusCode}\`) }}</span>`,
				'  </div>',
				'</template>',
				'<script setup lang="ts">',
				"const statusCode = 'ok'",
				'</script>'
			].join('\n')
		)

		const res = handleValidateCode({
			filePath: 'pages/orders.vue',
			cwd: dir,
			format: 'json'
		})

		expect(res.isError).toBeFalsy()
		const parsed = JSON.parse(res.content[0].text)
		expect(parsed.valid).toBe(true) // warnings do not fail valid unless error

		const messages: string[] = parsed.issues.map((i: any) => i.message)
		expect(messages.some(m => m.includes('orders.onlyEn') && m.includes('tr'))).toBe(true)
		expect(messages.some(m => m.includes('orders.doesNotExist') && m.includes('Missing translation key'))).toBe(true)
		expect(messages.some(m => m.includes('orders.title'))).toBe(false)
		expect(messages.some(m => m.includes('statusCode') || m.includes('status.'))).toBe(false)
	})

	it('links known auto-imported @katlux/* composables via katluxEnricher without false positives', async () => {
		const dir = makeFixture()
		mkdirSync(join(dir, 'components'), { recursive: true })

		writeFileSync(
			join(dir, 'components/FilterBar.vue'),
			[
				'<template><div>{{ t("Save") }}</div></template>',
				'<script setup lang="ts">',
				'const { t } = useKatluxI18n()',
				'const { rows } = useVirtualDataset({ items: [] })',
				'const local = useCustomUnknown()',
				'</script>'
			].join('\n')
		)

		const index = await getOrSyncWorkspaceIndex(dir, { enrichers: [katluxEnricher] })
		const compNode = index.graph.getNode('components/FilterBar.vue')!

		expect(compNode.uses.has('katlux#useKatluxI18n')).toBe(true)
		expect(compNode.uses.has('katlux#useVirtualDataset')).toBe(true)
		expect(compNode.uses.has('katlux#useCustomUnknown')).toBe(false)

		const sliceRes = await handleCoreInspectProject(
			{ scope: 'slice', target: 'FilterBar.vue', cwd: dir },
			{ enrichers: [katluxEnricher] }
		)
		const text = sliceRes.content[0].text
		expect(text).toContain('auto-imported: useKatluxI18n, useVirtualDataset')
		expect(text).not.toContain('useCustomUnknown')
	})
})

