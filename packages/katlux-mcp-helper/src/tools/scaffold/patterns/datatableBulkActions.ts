import type { ScaffoldDensity } from '../../../types.js'

/** Render a KDatatable + KBulkActions scaffold. */
export function renderDatatableBulkActions(
	entity: string,
	entityPlural: string,
	entityPluralLower: string,
	useServer: boolean,
	format: 'pug' | 'html',
	_density: ScaffoldDensity = 'minimal'
): string {
	if (format === 'html') {
			return `<template>
  <KPanel title="${entityPlural} Operations">
    <template #header>
      <KBulkActions
        :bulkActions="bulkActions"
        :selectedRows="selectedRows"
        :selectAll="selectAll"
      />
    </template>

    <KDatatable
      :dataProvider="dataProvider"
      :visibleFields="visibleFields"
      :bulkActions="bulkActions"
      v-model:selectedRows="selectedRows"
      v-model:selectAll="selectAll"
    />
  </KPanel>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ${useServer ? 'CAPIFlatServerDataProvider' : 'CFlatClientDataProvider'}, type IKDatatableAction } from '@katlux/providers'

interface ${entity}Record {
  id: string | number
  name: string
  status: string
  [key: string]: unknown
}

const selectedRows = ref<${entity}Record[]>([])
const selectAll = ref<boolean>(false)

const dataProvider = new ${useServer ? `CAPIFlatServerDataProvider<${entity}Record>({
  url: '/api/${entityPluralLower}',
  pageSize: 15
})` : `CFlatClientDataProvider<${entity}Record>({
  pageSize: 15
})`}

const visibleFields: string[] = ['id', 'name', 'status']

const bulkActions: IKDatatableAction[] = [
  {
    label: 'Export',
    icon: 'download',
    type: 'primary',
    action: (rows: ${entity}Record[], isAllSelected?: boolean, filter?: any) => {
      if (isAllSelected) {
        console.log('Exporting all records matching query filter', filter)
      } else {
        console.log('Exporting selected records', rows.length)
      }
    }
  },
  {
    label: 'Delete',
    icon: 'trash',
    type: 'danger',
    action: (rows: ${entity}Record[], isAllSelected?: boolean, filter?: any) => {
      if (isAllSelected) {
        console.log('Deleting all records matching query filter', filter)
      } else {
        console.log('Deleting selected records', rows.length)
      }
    }
  }
]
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

		return `<template lang="pug">
KPanel(title="${entityPlural} Operations")
  template(#header)
    KBulkActions(
      :bulkActions="bulkActions"
      :selectedRows="selectedRows"
      :selectAll="selectAll"
    )

  KDatatable(
    :dataProvider="dataProvider"
    :visibleFields="visibleFields"
    :bulkActions="bulkActions"
    v-model:selectedRows="selectedRows"
    v-model:selectAll="selectAll"
  )
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ${useServer ? 'CAPIFlatServerDataProvider' : 'CFlatClientDataProvider'}, type IKDatatableAction } from '@katlux/providers'

interface ${entity}Record {
  id: string | number
  name: string
  status: string
  [key: string]: unknown
}

const selectedRows = ref<${entity}Record[]>([])
const selectAll = ref<boolean>(false)

const dataProvider = new ${useServer ? `CAPIFlatServerDataProvider<${entity}Record>({
  url: '/api/${entityPluralLower}',
  pageSize: 15
})` : `CFlatClientDataProvider<${entity}Record>({
  pageSize: 15
})`}

const visibleFields: string[] = ['id', 'name', 'status']

const bulkActions: IKDatatableAction[] = [
  {
    label: 'Export',
    icon: 'download',
    type: 'primary',
    action: (rows: ${entity}Record[], isAllSelected?: boolean, filter?: any) => {
      if (isAllSelected) {
        console.log('Exporting all records matching query filter', filter)
      } else {
        console.log('Exporting selected records', rows.length)
      }
    }
  },
  {
    label: 'Delete',
    icon: 'trash',
    type: 'danger',
    action: (rows: ${entity}Record[], isAllSelected?: boolean, filter?: any) => {
      if (isAllSelected) {
        console.log('Deleting all records matching query filter', filter)
      } else {
        console.log('Deleting selected records', rows.length)
      }
    }
  }
]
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

