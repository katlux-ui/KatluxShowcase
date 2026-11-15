import { z } from 'zod'
import type {
	IScaffoldOptions,
	IUnifiedScaffoldOptions,
	IScaffoldComponentOptions,
	IScaffoldProviderOptions,
	ICreatePresetOptions,
	IScaffoldPresetComponentOptions,
	IMcpToolResult,
	ScaffoldKind
} from '../../types.js'
import {
	renderEmptyPage,
	renderDatatableWithFilters,
	renderDatatableBulkActions,
	renderModalCrudForm,
	renderTreeMasterDetail,
	renderChartDashboard
} from './patterns.js'
import { handleScaffoldComponent } from './components.js'
import { handleScaffoldProvider } from './providers.js'
import { handleCreatePreset } from '../createPreset.js'
import { handleScaffoldPresetComponent } from '../scaffoldPresetComponent.js'

export const scaffoldSchema = {
	kind: z
		.enum(['component', 'provider', 'page', 'preset', 'preset-component'])
		.optional()
		.describe("Scaffolding target: 'component', 'provider', 'page', 'preset', or 'preset-component'. Auto-detected if omitted."),
	component: z
		.string()
		.optional()
		.describe("Component name for 'component' or 'preset-component' scaffolding (e.g. 'KDatatable', 'KButton')"),
	provider: z
		.string()
		.optional()
		.describe("Provider class name for 'provider' scaffolding (e.g. 'CAPIFlatServerDataProvider', 'CFlatClientDataProvider')"),
	template: z
		.enum([
			'datatable-page',
			'form-with-validation',
			'tree-explorer',
			'chart-dashboard',
			'empty-page',
			'datatable-with-filters',
			'datatable-bulk-actions',
			'modal-crud-form',
			'tree-master-detail'
		])
		.optional()
		.describe('Architectural pattern or composite template to generate'),
	pattern: z
		.enum([
			'datatable-page',
			'form-with-validation',
			'tree-explorer',
			'chart-dashboard',
			'empty-page',
			'datatable-with-filters',
			'datatable-bulk-actions',
			'modal-crud-form',
			'tree-master-detail'
		])
		.optional()
		.describe('Alias for template: composite pattern name'),
	entityName: z
		.string()
		.optional()
		.describe("Singular name of entity, e.g. 'Customer', 'User', 'Product'"),
	variant: z
		.string()
		.optional()
		.describe("Optional pattern variant, e.g. 'default', 'virtual', 'remote-search', 'range-mode'"),
	features: z
		.array(z.enum(['caching', 'encryption', 'chunked', 'pagination', 'tag-invalidation', 'batch']))
		.optional()
		.describe('Enabled feature presets for provider scaffolding'),
	name: z
		.string()
		.optional()
		.describe("Name of the new preset in kebab-case for 'preset' scaffolding"),
	base: z
		.string()
		.optional()
		.describe("Base preset to inherit from with zero-copy fallback for 'preset' scaffolding"),
	targetDir: z
		.string()
		.optional()
		.describe("Explicit target directory for 'preset' scaffolding"),
	previewOnly: z
		.boolean()
		.optional()
		.default(false)
		.describe("When true, returns 'preset' scaffolding without writing files to disk"),
	addScripts: z
		.boolean()
		.optional()
		.default(false)
		.describe("When true for 'preset' scaffolding, adds a cross-platform 'ai:check' script to package.json if missing"),
	presetName: z
		.string()
		.optional()
		.describe("Target preset name in kebab-case for 'preset-component' scaffolding"),
	targetPresetDir: z
		.string()
		.optional()
		.describe("Explicit target preset directory for 'preset-component' scaffolding"),
	useServerProvider: z
		.boolean()
		.optional()
		.default(true)
		.describe('Use server-side CAPIFlatServerDataProvider vs client-side CFlatClientDataProvider'),
	format: z
		.enum(['pug', 'html'])
		.optional()
		.default('pug')
		.describe("Template syntax: 'pug' (default) or 'html'"),
	density: z
		.enum(['minimal', 'full'])
		.optional()
		.default('minimal')
		.describe("Scaffolding density mode: 'minimal' (default, compact compile-safe code omitting redundant defaults and empty stubs) or 'full' (complete starter boilerplate with handlers, slots, and footers)"),
	writeToDisk: z
		.boolean()
		.optional()
		.default(false)
		.describe("If true, writes the generated component SFC to presets/<presetName>/components/<Component>/<Component>.vue"),
	withTest: z
		.boolean()
		.optional()
		.default(false)
		.describe("If true, returns companion Vitest test snippet in response payload"),
	cwd: z
		.string()
		.optional()
		.describe("Target working directory / project root path (defaults to process.cwd())")
}

export function detectScaffoldKind(args: Partial<IUnifiedScaffoldOptions>): ScaffoldKind {
	if (args.kind) {
		return args.kind
	}
	if (
		args.presetName ||
		(args.component && (args.writeToDisk !== undefined || args.withTest !== undefined || args.targetPresetDir))
	) {
		return 'preset-component'
	}
	if (args.component) {
		return 'component'
	}
	if (args.provider) {
		return 'provider'
	}
	if (args.name && (args.base || !args.entityName)) {
		return 'preset'
	}
	return 'page'
}

export function handleScaffold(args: IUnifiedScaffoldOptions): IMcpToolResult {
	const kind = detectScaffoldKind(args)

	switch (kind) {
		case 'component': {
			if (!args.component) {
				return {
					isError: true,
					content: [
						{
							type: 'text' as const,
							text: "Component name is required for component scaffolding (e.g. 'KDatatable', 'KButton')"
						}
					]
				}
			}
			return handleScaffoldComponent(args as unknown as IScaffoldComponentOptions)
		}

		case 'provider': {
			if (!args.provider) {
				return {
					isError: true,
					content: [
						{
							type: 'text' as const,
							text: "Provider name is required for provider scaffolding (e.g. 'CAPIFlatServerDataProvider')"
						}
					]
				}
			}
			return handleScaffoldProvider(args as unknown as IScaffoldProviderOptions)
		}

		case 'preset': {
			if (!args.name) {
				return {
					isError: true,
					content: [
						{
							type: 'text' as const,
							text: "Preset name is required for preset creation (e.g. 'cyber-brand', 'my-theme')"
						}
					]
				}
			}
			return handleCreatePreset(args as unknown as ICreatePresetOptions)
		}

		case 'preset-component': {
			if (!args.component) {
				return {
					isError: true,
					content: [
						{
							type: 'text' as const,
							text: "Component name is required for preset component scaffolding (e.g. 'KButton')"
						}
					]
				}
			}
			return handleScaffoldPresetComponent(args as unknown as IScaffoldPresetComponentOptions)
		}

		case 'page':
		default: {
			if (!args.entityName) {
				return {
					isError: true,
					content: [
						{
							type: 'text' as const,
							text: "entityName is required for page scaffolding (e.g. 'Customer', 'Order', 'Product')"
						}
					]
				}
			}
			const rawTemplate = args.pattern || args.template || 'datatable-page'
			const entity = args.entityName.trim()
			const entityPlural = entity.endsWith('s') ? entity : `${entity}s`
			const entityPluralLower = entityPlural.toLowerCase()
			const useServer = args.useServerProvider !== false
			const format = args.format || 'pug'
			const density = args.density || 'minimal'

			let code = ''

	switch (rawTemplate) {
		case 'empty-page': {
			code = renderEmptyPage(entity, entityPlural, format, density)
			break
		}

		case 'datatable-with-filters': {
			code = renderDatatableWithFilters(entity, entityPlural, entityPluralLower, useServer, format, density)
			break
		}

		case 'datatable-bulk-actions': {
			code = renderDatatableBulkActions(entity, entityPlural, entityPluralLower, useServer, format, density)
			break
		}

		case 'modal-crud-form': {
			code = renderModalCrudForm(entity, entityPluralLower, format, density)
			break
		}

		case 'tree-master-detail': {
			code = renderTreeMasterDetail(entity, entityPluralLower, format)
			break
		}

		case 'chart-dashboard': {
			code = renderChartDashboard(entity, entityPluralLower, format)
			break
		}

		case 'form-with-validation': {
			code = renderModalCrudForm(entity, entityPluralLower, format, density)
			break
		}

		case 'tree-explorer': {
			code = renderTreeMasterDetail(entity, entityPluralLower, format)
			break
		}

		case 'datatable-page':
		default: {
			if (useServer) {
				if (density === 'minimal') {
					if (format === 'html') {
						code = `<template>
  <KPanel title="${entityPlural} Management">
    <KDatatable
      :dataProvider="dataProvider"
      :visibleFields="visibleFields"
    />
  </KPanel>
</template>

<script setup lang="ts">
const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15
})

const visibleFields: string[] = ['id', 'name', 'status']
</script>`
					} else {
						code = `<template lang="pug">
KPanel(title="${entityPlural} Management")
  KDatatable(
    :dataProvider="dataProvider"
    :visibleFields="visibleFields"
  )
</template>

<script setup lang="ts">
const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15
})

const visibleFields: string[] = ['id', 'name', 'status']
</script>`
					}
				} else if (format === 'html') {
					code = `<template>
  <KPanel title="${entityPlural} Management">
    <template #header>
      <KGrid direction="row" justify="space-between" align="center">
        <h2 class="title">${entityPlural}</h2>
        <KButton type="primary" icon="plus" @click="handleCreate">Add ${entity}</KButton>
      </KGrid>
    </template>

    <KDatatable
      :dataProvider="dataProvider"
      :visibleFields="visibleFields"
      :columnHeaders="columnHeaders"
      :rowActions="rowActions"
    >
      <template #cell-status="{ value }">
        <span class="badge">{{ value }}</span>
      </template>
    </KDatatable>
  </KPanel>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { CAPIFlatServerDataProvider, ECacheStrategy, type IKDatatableAction } from '@katlux/providers'

const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession,
  cacheLifetime: 300000
})

const visibleFields: string[] = ['id', 'name', 'status', 'createdAt']

const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  status: 'Status',
  createdAt: 'Created'
}

const rowActions: IKDatatableAction[] = [
  { label: 'Edit', icon: 'edit', action: (row: Record<string, unknown>) => handleEdit(row) },
  { label: 'Delete', icon: 'trash', type: 'danger', action: (row: Record<string, unknown>) => handleDelete(row) }
]

function handleCreate(): void {}
function handleEdit(row: Record<string, unknown>): void {
  console.log('Edit row:', row)
}
function handleDelete(row: Record<string, unknown>): void {
  console.log('Delete row:', row)
}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}
</style>`
				} else {
					code = `<template lang="pug">
KPanel(title="${entityPlural} Management")
  template(#header)
    KGrid(direction="row" justify="space-between" align="center")
      h2.title ${entityPlural}
      KButton(type="primary" icon="plus" @click="handleCreate") Add ${entity}

  KDatatable(
    :dataProvider="dataProvider"
    :visibleFields="visibleFields"
    :columnHeaders="columnHeaders"
    :rowActions="rowActions"
  )
    template(#cell-status="{ value }")
      span.badge {{ value }}
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { CAPIFlatServerDataProvider, ECacheStrategy, type IKDatatableAction } from '@katlux/providers'

const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession,
  cacheLifetime: 300000
})

const visibleFields: string[] = ['id', 'name', 'status', 'createdAt']

const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  status: 'Status',
  createdAt: 'Created'
}

const rowActions: IKDatatableAction[] = [
  { label: 'Edit', icon: 'edit', action: (row: Record<string, unknown>) => handleEdit(row) },
  { label: 'Delete', icon: 'trash', type: 'danger', action: (row: Record<string, unknown>) => handleDelete(row) }
]

function handleCreate(): void {}
function handleEdit(row: Record<string, unknown>): void {
  console.log('Edit row:', row)
}
function handleDelete(row: Record<string, unknown>): void {
  console.log('Delete row:', row)
}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}
</style>`
				}
			} else if (density === 'minimal') {
				if (format === 'html') {
					code = `<template>
  <KPanel title="${entityPlural} Overview">
    <KDatatable
      :dataProvider="dataProvider"
      :visibleFields="visibleFields"
    />
  </KPanel>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'

const dataProvider = new CFlatClientDataProvider({
  pageSize: 20
})

const visibleFields: string[] = ['id', 'name', 'category']

onMounted(async () => {
  const { data } = await useFetch('/api/${entityPluralLower}')
  if (data.value) {
    await dataProvider.setData(data.value as Record<string, unknown>[])
  }
})
</script>`
				} else {
					code = `<template lang="pug">
KPanel(title="${entityPlural} Overview")
  KDatatable(
    :dataProvider="dataProvider"
    :visibleFields="visibleFields"
  )
</template>

<script setup lang="ts">
import { onMounted } from 'vue'

const dataProvider = new CFlatClientDataProvider({
  pageSize: 20
})

const visibleFields: string[] = ['id', 'name', 'category']

onMounted(async () => {
  const { data } = await useFetch('/api/${entityPluralLower}')
  if (data.value) {
    await dataProvider.setData(data.value as Record<string, unknown>[])
  }
})
</script>`
				}
			} else {
				if (format === 'html') {
					code = `<template>
  <KPanel title="${entityPlural} Overview">
    <template #header>
      <KGrid direction="row" justify="space-between" align="center">
        <h2 class="title">${entityPlural}</h2>
        <KButton type="primary" icon="plus" @click="handleCreate">Add ${entity}</KButton>
      </KGrid>
    </template>

    <KDatatable
      :dataProvider="dataProvider"
      :visibleFields="visibleFields"
      :columnHeaders="columnHeaders"
    />
  </KPanel>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const dataProvider = new CFlatClientDataProvider({
  pageSize: 20
})

const visibleFields: string[] = ['id', 'name', 'category']

const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  category: 'Category'
}

onMounted(async () => {
  const { data } = await useFetch('/api/${entityPluralLower}')
  if (data.value) {
    await dataProvider.setData(data.value as Record<string, unknown>[])
  }
})

function handleCreate(): void {}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
}
</style>`
				} else {
					code = `<template lang="pug">
KPanel(title="${entityPlural} Overview")
  template(#header)
    KGrid(direction="row" justify="space-between" align="center")
      h2.title ${entityPlural}
      KButton(type="primary" icon="plus" @click="handleCreate") Add ${entity}

  KDatatable(
    :dataProvider="dataProvider"
    :visibleFields="visibleFields"
    :columnHeaders="columnHeaders"
  )
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const dataProvider = new CFlatClientDataProvider({
  pageSize: 20
})

const visibleFields: string[] = ['id', 'name', 'category']

const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  category: 'Category'
}

onMounted(async () => {
  const { data } = await useFetch('/api/${entityPluralLower}')
  if (data.value) {
    await dataProvider.setData(data.value as Record<string, unknown>[])
  }
})

function handleCreate(): void {}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
}
</style>`
				}
			}
			break
		}
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: code
			}
		]
	}
		}
	}
}
