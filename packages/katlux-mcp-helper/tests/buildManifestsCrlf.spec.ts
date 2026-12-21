import { describe, it, expect, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const manifestModuleUrl = pathToFileURL(
	resolve(__dirname, '../scripts/manifests/componentsManifest.mjs')
).href
const { buildComponentsManifest } = await import(/* @vite-ignore */ manifestModuleUrl)
const composablesManifestModuleUrl = pathToFileURL(
	resolve(__dirname, '../scripts/manifests/composablesManifest.mjs')
).href
const { buildComposablesManifest } = await import(/* @vite-ignore */ composablesManifestModuleUrl)

describe('Component manifest builder CRLF handling', () => {
	const tempDirs: string[] = []

	const createTempDirs = () => {
		const rootDir = mkdtempSync(join(tmpdir(), 'katlux-manifest-crlf-'))
		const dataDir = join(rootDir, 'data')
		mkdirSync(dataDir, { recursive: true })
		tempDirs.push(rootDir)
		return { rootDir, dataDir }
	}

	afterEach(() => {
		while (tempDirs.length > 0) {
			const dir = tempDirs.pop()!
			if (existsSync(dir)) {
				rmSync(dir, { recursive: true, force: true })
			}
		}
	})

	it('parses component props, slots, events, and pug examples from CRLF markdown files', () => {
		const { rootDir, dataDir } = createTempDirs()
		const compDir = join(rootDir, '.agents/skills/katlux-components/components')
		mkdirSync(compDir, { recursive: true })

		const crlfDoc = [
			'### `KDatatable`',
			'**Purpose**: Reactive data table with sorting and pagination.',
			'- **Props**:',
			'| Prop | Type | Default | Description |',
			'| --- | --- | --- | --- |',
			'| `dataProvider` | `ADataProvider` | **Required** | Reactive data engine |',
			'| `virtualScroll` | `boolean` | `false` | Enables virtual DOM windowing |',
			'',
			'- **Slots**:',
			'| Slot | Scope | Description |',
			'| --- | --- | --- |',
			'| `#cell-[field]` | `{ row, value }` | Custom cell renderer |',
			'',
			'- **Events / Emits**:',
			'| Event | Payload | Description |',
			'| --- | --- | --- |',
			'| `@update:currentPage` | `(page: number)` | Emitted when page changes |',
			'',
			'```pug',
			'KDatatable(:dataProvider="provider")',
			'```',
			''
		].join('\r\n')

		writeFileSync(join(compDir, 'KDatatable.md'), crlfDoc, 'utf-8')
		buildComponentsManifest(rootDir, dataDir)

		const rawJson = readFileSync(join(dataDir, 'components.manifest.json'), 'utf-8')
		expect(rawJson).not.toContain('\r')

		const manifest = JSON.parse(rawJson)
		expect(manifest.KDatatable).toBeDefined()
		expect(manifest.KDatatable.description).toBe('Reactive data table with sorting and pagination.')
		expect(manifest.KDatatable.category).toBe('data')
		expect(manifest.KDatatable.props).toEqual([
			{
				name: 'dataProvider',
				type: 'ADataProvider',
				default: 'Required',
				description: 'Reactive data engine'
			},
			{
				name: 'virtualScroll',
				type: 'boolean',
				default: 'false',
				description: 'Enables virtual DOM windowing'
			}
		])
		expect(manifest.KDatatable.slots).toEqual([
			{
				name: '#cell-[field]',
				description: 'Custom cell renderer'
			}
		])
		expect(manifest.KDatatable.events).toEqual([
			{
				name: 'update:currentPage',
				description: 'Emitted when page changes'
			}
		])
		expect(manifest.KDatatable.example).toBe('KDatatable(:dataProvider="provider")')
	})

	it('splits multiple component sections cleanly in CRLF SKILL.md fallback', () => {
		const { rootDir, dataDir } = createTempDirs()
		const skillDir = join(rootDir, '.agents/skills/katlux-components')
		mkdirSync(skillDir, { recursive: true })

		const crlfSkill = [
			'# Katlux Components',
			'',
			'### `KButton`',
			'**Purpose**: Action trigger button.',
			'- **Props**:',
			'| Prop | Type | Default | Description |',
			'| --- | --- | --- | --- |',
			'| `label` | `string` | `""` | Button text |',
			'',
			'### `KAlert`',
			'**Purpose**: Inline feedback alert.',
			'- **Props**:',
			'| Prop | Type | Default | Description |',
			'| --- | --- | --- | --- |',
			'| `variant` | `string` | `"info"` | Visual tone |',
			''
		].join('\r\n')

		writeFileSync(join(skillDir, 'SKILL.md'), crlfSkill, 'utf-8')
		buildComponentsManifest(rootDir, dataDir)

		const manifest = JSON.parse(readFileSync(join(dataDir, 'components.manifest.json'), 'utf-8'))
		expect(Object.keys(manifest)).toEqual(['KButton', 'KAlert'])
		expect(manifest.KButton.props).toHaveLength(1)
		expect(manifest.KAlert.props).toHaveLength(1)
		expect(manifest.KButton.description).toBe('Action trigger button.')
		expect(manifest.KAlert.description).toBe('Inline feedback alert.')
	})

	it('populates Pug + DataProvider examples for block components even when markdown has no fenced code', () => {
		const { rootDir, dataDir } = createTempDirs()
		const compDir = join(rootDir, '.agents/skills/katlux-components/components')
		mkdirSync(compDir, { recursive: true })

		writeFileSync(
			join(compDir, 'KLineChart.md'),
			['### `KLineChart`', '**Purpose**: Multi-series line chart.', '- **Props**:', '| Prop | Type | Default | Description |', '| --- | --- | --- | --- |', '| `dataProvider` | `ADataProvider` | `undefined` | Data source |', ''].join('\r\n'),
			'utf-8'
		)
		writeFileSync(
			join(compDir, 'KProductList.md'),
			['### `KProductList`', '**Purpose**: Product catalog grid.', '- **Props**:', '| Prop | Type | Default | Description |', '| --- | --- | --- | --- |', '| `dataProvider` | `ADataProvider` | **Required** | Product provider |', ''].join('\r\n'),
			'utf-8'
		)

		buildComponentsManifest(rootDir, dataDir)
		const manifest = JSON.parse(readFileSync(join(dataDir, 'components.manifest.json'), 'utf-8'))
		expect(manifest.KLineChart.example).toContain('KLineChart(')
		expect(manifest.KLineChart.example).toContain('CFlatClientDataProvider')
		expect(manifest.KProductList.example).toContain('KProductList(')
		expect(manifest.KProductList.example).toContain('CAPIFlatServerDataProvider')
	})

	it('builds composables.manifest.json from CRLF TypeScript composable and helper files', () => {
		const { rootDir, dataDir } = createTempDirs()
		const composablesDir = join(rootDir, 'packages/katlux-toolkit/src/runtime/composables')
		const utilsDir = join(rootDir, 'packages/katlux-toolkit/src/runtime/utils')
		mkdirSync(composablesDir, { recursive: true })
		mkdirSync(utilsDir, { recursive: true })

		writeFileSync(
			join(composablesDir, 'useDataProvider.ts'),
			['/**', ' * Reactive provider bridge.', ' */', 'export function useDataProvider(provider: unknown): { loading: boolean } {', '  return { loading: false }', '}', ''].join('\r\n'),
			'utf-8'
		)
		writeFileSync(
			join(utilsDir, 'sanitize.ts'),
			['/**', ' * Strict HTML sanitizer.', ' */', 'export function sanitizeHtml(input: string): string {', '  return input', '}', ''].join('\r\n'),
			'utf-8'
		)

		buildComposablesManifest(rootDir, dataDir)
		const raw = readFileSync(join(dataDir, 'composables.manifest.json'), 'utf-8')
		expect(raw).not.toContain('\r')
		const manifest = JSON.parse(raw)
		expect(manifest.useDataProvider.kind).toBe('composable')
		expect(manifest.useDataProvider.autoImported).toBe(true)
		expect(manifest.useDataProvider.signature).toContain('(provider: unknown)')
		expect(manifest.sanitizeHtml.kind).toBe('helper')
		expect(manifest.sanitizeHtml.autoImported).toBe(false)
		expect(manifest.sanitizeHtml.signature).toBe('(input: string) => string')
	})
})
