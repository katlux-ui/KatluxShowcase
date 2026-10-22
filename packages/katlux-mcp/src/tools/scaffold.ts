import { z } from 'zod'
import type { IScaffoldOptions } from '../types.js'

export const scaffoldSchema = {
	template: z
		.enum(['datatable-page', 'form-with-validation', 'tree-explorer', 'chart-dashboard'])
		.describe('Architectural pattern template to generate'),
	entityName: z
		.string()
		.describe("Singular name of entity, e.g. 'Customer', 'User', 'Product'"),
	useServerProvider: z
		.boolean()
		.optional()
		.default(true)
		.describe('Use server-side CAPIFlatServerDataProvider vs client-side CFlatClientDataProvider')
}

export function handleScaffold(args: IScaffoldOptions) {
	const entity = args.entityName.trim()
	const entityLower = entity.toLowerCase()
	const entityPlural = entity.endsWith('s') ? entity : `${entity}s`
	const entityPluralLower = entityPlural.toLowerCase()

	let code = ''

	switch (args.template) {
		case 'datatable-page': {
			if (args.useServerProvider) {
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
      KBadge(:value="value")
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { CAPIFlatServerDataProvider, ECacheStrategy } from '@katlux/providers'

const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession,
  cacheLifetime: 300000
})

const visibleFields = ['id', 'name', 'status', 'createdAt']

const columnHeaders = {
  id: 'ID',
  name: 'Name',
  status: 'Status',
  createdAt: 'Created'
}

const rowActions = [
  { label: 'Edit', icon: 'edit', action: (row: Record<string, unknown>) => handleEdit(row) },
  { label: 'Delete', icon: 'trash', type: 'danger', action: (row: Record<string, unknown>) => handleDelete(row) }
]

function handleCreate() {
  // Navigation or modal trigger
}

function handleEdit(row: Record<string, unknown>) {
  // Edit action
}

function handleDelete(row: Record<string, unknown>) {
  // Delete action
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
import { ref, onMounted } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const dataProvider = new CFlatClientDataProvider({
  pageSize: 20
})

const visibleFields = ['id', 'name', 'category']

const columnHeaders = {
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

function handleCreate() {}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
}
</style>`
			}
			break
		}

		case 'form-with-validation': {
			code = `<template lang="pug">
KPanel(title="New ${entity}")
  form(@submit.prevent="submitForm")
    KGrid(direction="column" gap="1.25rem")
      KTextbox(
        v-model="form.name"
        label="${entity} Name"
        placeholder="Enter name"
        :error="errors.name"
        required
      )

      KCombobox(
        v-model="form.category"
        label="Category"
        :options="categoryOptions"
        :error="errors.category"
      )

      KTextarea(
        v-model="form.description"
        label="Description"
        placeholder="Optional notes"
      )

      KGrid(direction="row" justify="end" gap="1rem")
        KButton(type="secondary" @click="handleCancel") Cancel
        KButton(type="primary" :busy="isSubmitting" htmlType="submit") Save ${entity}
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'

const form = reactive({
  name: '',
  category: '',
  description: ''
})

const errors = reactive({
  name: '',
  category: ''
})

const isSubmitting = ref(false)

const categoryOptions = [
  { label: 'Category A', value: 'a' },
  { label: 'Category B', value: 'b' }
]

async function submitForm() {
  errors.name = form.name.trim() ? '' : 'Name is required'
  errors.category = form.category ? '' : 'Please select a category'

  if (errors.name || errors.category) return

  isSubmitting.value = true
  try {
    await $fetch('/api/${entityPluralLower}', {
      method: 'POST',
      body: form
    })
  } finally {
    isSubmitting.value = false
  }
}

function handleCancel() {
  // Return navigation
}
</script>`
			break
		}

		case 'tree-explorer': {
			code = `<template lang="pug">
KPanel(title="${entity} Hierarchy")
  KTree(
    :dataProvider="treeProvider"
    selectable
    @select="handleSelect"
  )
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { CTreeClientDataProvider, type ITreeNode } from '@katlux/providers'

const treeProvider = new CTreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId'
})

onMounted(async () => {
  const { data } = await useFetch('/api/${entityPluralLower}/tree')
  if (data.value) {
    await treeProvider.setData(data.value as Record<string, unknown>[])
  }
})

function handleSelect(node: ITreeNode) {
  console.log('Selected node:', node)
}
</script>`
			break
		}

		case 'chart-dashboard': {
			code = `<template lang="pug">
KPanel(title="${entity} Analytics")
  KGrid(direction="row" columns="repeat(auto-fit, minmax(360px, 1fr))" gap="1.5rem")
    KPanel(title="Trends Over Time")
      KLineChart(
        :dataProvider="chartProvider"
        xField="date"
        yField="value"
        color="var(--primary-500)"
      )

    KPanel(title="Distribution by Segment")
      KBarChart(
        :dataProvider="chartProvider"
        xField="segment"
        yField="count"
      )
</template>

<script setup lang="ts">
import { CAPIFlatServerDataProvider } from '@katlux/providers'

// Server provider configured with pageSize: -1 to draw full unpaginated charting series
const chartProvider = new CAPIFlatServerDataProvider({
  url: '/api/charts/${entityPluralLower}',
  pageSize: -1
})
</script>`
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
