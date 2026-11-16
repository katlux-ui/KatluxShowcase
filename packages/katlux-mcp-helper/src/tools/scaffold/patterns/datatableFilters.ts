import type { ScaffoldDensity } from '../../../types.js'

/** Render a KDatatable + top filter toolbar scaffold. */
export function renderDatatableWithFilters(
	entity: string,
	entityPlural: string,
	entityPluralLower: string,
	useServer: boolean,
	format: 'pug' | 'html',
	density: ScaffoldDensity = 'minimal'
): string {
	if (density === 'minimal') {
		if (format === 'html') {
			return `<template>
  <KPanel title="${entityPlural} Management">
    <template #header>
      <KGrid direction="column" gap="1rem">
        <h2 class="title">${entityPlural}</h2>

        <!-- Top Filter Toolbar -->
        <KGrid direction="row" gap="1rem" align="center" wrap="wrap">
          <KTextbox
            v-model="searchQuery"
            placeholder="Search by name..."
            prefixIcon="search"
            @input="applyFilters"
          />
          <KCombobox
            v-model="selectedCategory"
            label="Category"
            labelField="label"
            valueField="value"
            :dataProvider="categoryProvider"
            @change="applyFilters"
          />
          <KDatePicker
            v-model="dateFilter"
            placeholder="Created date"
            format="####-##-##"
            :showClear="true"
            @change="applyFilters"
          />
          <KButton size="small" type="secondary" @click="resetFilters">Reset</KButton>
        </KGrid>
      </KGrid>
    </template>

    <KDatatable
      :dataProvider="dataProvider"
      :visibleFields="visibleFields"
    />
  </KPanel>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ${useServer ? 'CAPIFlatServerDataProvider, ECacheStrategy, ' : ''}CFlatClientDataProvider, type IDataFilter, EDataFilterOperator } from '@katlux/providers'

const searchQuery = ref<string>('')
const selectedCategory = ref<string>('')
const dateFilter = ref<string>('')

const dataProvider = new ${useServer ? `CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession
})` : `CFlatClientDataProvider({
  pageSize: 15
})`}

const visibleFields: string[] = ['id', 'name', 'category', 'status', 'createdAt']

const categoryProvider = new CFlatClientDataProvider({
  dataset: [
    { label: 'All Categories', value: '' },
    { label: 'Electronics', value: 'electronics' },
    { label: 'Software', value: 'software' }
  ]
})

function applyFilters(): void {
  const filterGroup: IDataFilter[] = []

  if (searchQuery.value.trim()) {
    filterGroup.push({
      operator: EDataFilterOperator.Equal,
      field: { name: searchQuery.value.trim() },
      active: true
    })
  }

  dataProvider.setFilter(filterGroup.length > 0 ? filterGroup[0] : null)
}

function resetFilters(): void {
  searchQuery.value = ''
  selectedCategory.value = ''
  dateFilter.value = ''
  dataProvider.setFilter(null)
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

		return `<template lang="pug">
KPanel(title="${entityPlural} Management")
  template(#header)
    KGrid(direction="column" gap="1rem")
      h2.title ${entityPlural}

      //- Top Filter Toolbar
      KGrid(direction="row" gap="1rem" align="center" wrap="wrap")
        KTextbox(
          v-model="searchQuery"
          placeholder="Search by name..."
          prefixIcon="search"
          @input="applyFilters"
        )
        KCombobox(
          v-model="selectedCategory"
          label="Category"
          labelField="label"
          valueField="value"
          :dataProvider="categoryProvider"
          @change="applyFilters"
        )
        KDatePicker(
          v-model="dateFilter"
          placeholder="Created date"
          format="####-##-##"
          :showClear="true"
          @change="applyFilters"
        )
        KButton(size="small" type="secondary" @click="resetFilters") Reset

  KDatatable(
    :dataProvider="dataProvider"
    :visibleFields="visibleFields"
  )
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ${useServer ? 'CAPIFlatServerDataProvider, ECacheStrategy, ' : ''}CFlatClientDataProvider, type IDataFilter, EDataFilterOperator } from '@katlux/providers'

const searchQuery = ref<string>('')
const selectedCategory = ref<string>('')
const dateFilter = ref<string>('')

const dataProvider = new ${useServer ? `CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession
})` : `CFlatClientDataProvider({
  pageSize: 15
})`}

const visibleFields: string[] = ['id', 'name', 'category', 'status', 'createdAt']

const categoryProvider = new CFlatClientDataProvider({
  dataset: [
    { label: 'All Categories', value: '' },
    { label: 'Electronics', value: 'electronics' },
    { label: 'Software', value: 'software' }
  ]
})

function applyFilters(): void {
  const filterGroup: IDataFilter[] = []

  if (searchQuery.value.trim()) {
    filterGroup.push({
      operator: EDataFilterOperator.Equal,
      field: { name: searchQuery.value.trim() },
      active: true
    })
  }

  dataProvider.setFilter(filterGroup.length > 0 ? filterGroup[0] : null)
}

function resetFilters(): void {
  searchQuery.value = ''
  selectedCategory.value = ''
  dateFilter.value = ''
  dataProvider.setFilter(null)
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

	if (format === 'html') {
		return `<template>
  <KPanel title="${entityPlural} Management">
    <template #header>
      <KGrid direction="column" gap="1rem">
        <KGrid direction="row" justify="space-between" align="center">
          <h2 class="title">${entityPlural}</h2>
          <KButton type="primary" icon="plus" @click="handleCreate">New ${entity}</KButton>
        </KGrid>

        <!-- Top Filter Toolbar -->
        <KGrid direction="row" gap="1rem" align="center" wrap="wrap">
          <KTextbox
            v-model="searchQuery"
            placeholder="Search by name..."
            prefixIcon="search"
            @input="applyFilters"
          />
          <KCombobox
            v-model="selectedCategory"
            label="Category"
            labelField="label"
            valueField="value"
            :dataProvider="categoryProvider"
            @change="applyFilters"
          />
          <KDatePicker
            v-model="dateFilter"
            placeholder="Created date"
            format="####-##-##"
            :showClear="true"
            @change="applyFilters"
          />
          <KButton size="small" type="secondary" @click="resetFilters">Reset</KButton>
        </KGrid>
      </KGrid>
    </template>

    <KDatatable
      :dataProvider="dataProvider"
      :visibleFields="visibleFields"
      :columnHeaders="columnHeaders"
      :rowActions="rowActions"
    />
  </KPanel>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ${useServer ? 'CAPIFlatServerDataProvider, ECacheStrategy, ' : ''}CFlatClientDataProvider, type IDataFilter, EDataFilterOperator, type IKDatatableAction } from '@katlux/providers'

const searchQuery = ref<string>('')
const selectedCategory = ref<string>('')
const dateFilter = ref<string>('')

const dataProvider = new ${useServer ? `CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession
})` : `CFlatClientDataProvider({
  pageSize: 15
})`}

const visibleFields: string[] = ['id', 'name', 'category', 'status', 'createdAt']

const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  category: 'Category',
  status: 'Status',
  createdAt: 'Created'
}

const categoryProvider = new CFlatClientDataProvider({
  dataset: [
    { label: 'All Categories', value: '' },
    { label: 'Electronics', value: 'electronics' },
    { label: 'Software', value: 'software' }
  ]
})

const rowActions: IKDatatableAction[] = [
  { label: 'Edit', icon: 'edit', action: (row: Record<string, unknown>) => console.log('Edit', row) }
]

function applyFilters(): void {
  const filterGroup: IDataFilter[] = []

  if (searchQuery.value.trim()) {
    filterGroup.push({
      operator: EDataFilterOperator.Equal,
      field: { name: searchQuery.value.trim() },
      active: true
    })
  }

  dataProvider.setFilter(filterGroup.length > 0 ? filterGroup[0] : null)
}

function resetFilters(): void {
  searchQuery.value = ''
  selectedCategory.value = ''
  dateFilter.value = ''
  dataProvider.setFilter(null)
}

function handleCreate(): void {}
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
KPanel(title="${entityPlural} Management")
  template(#header)
    KGrid(direction="column" gap="1rem")
      KGrid(direction="row" justify="space-between" align="center")
        h2.title ${entityPlural}
        KButton(type="primary" icon="plus" @click="handleCreate") New ${entity}

      //- Top Filter Toolbar
      KGrid(direction="row" gap="1rem" align="center" wrap="wrap")
        KTextbox(
          v-model="searchQuery"
          placeholder="Search by name..."
          prefixIcon="search"
          @input="applyFilters"
        )
        KCombobox(
          v-model="selectedCategory"
          label="Category"
          labelField="label"
          valueField="value"
          :dataProvider="categoryProvider"
          @change="applyFilters"
        )
        KDatePicker(
          v-model="dateFilter"
          placeholder="Created date"
          format="####-##-##"
          :showClear="true"
          @change="applyFilters"
        )
        KButton(size="small" type="secondary" @click="resetFilters") Reset

  KDatatable(
    :dataProvider="dataProvider"
    :visibleFields="visibleFields"
    :columnHeaders="columnHeaders"
    :rowActions="rowActions"
  )
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ${useServer ? 'CAPIFlatServerDataProvider, ECacheStrategy, ' : ''}CFlatClientDataProvider, type IDataFilter, EDataFilterOperator, type IKDatatableAction } from '@katlux/providers'

const searchQuery = ref<string>('')
const selectedCategory = ref<string>('')
const dateFilter = ref<string>('')

const dataProvider = new ${useServer ? `CAPIFlatServerDataProvider({
  url: '/api/${entityPluralLower}',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession
})` : `CFlatClientDataProvider({
  pageSize: 15
})`}

const visibleFields: string[] = ['id', 'name', 'category', 'status', 'createdAt']

const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  category: 'Category',
  status: 'Status',
  createdAt: 'Created'
}

const categoryProvider = new CFlatClientDataProvider({
  dataset: [
    { label: 'All Categories', value: '' },
    { label: 'Electronics', value: 'electronics' },
    { label: 'Software', value: 'software' }
  ]
})

const rowActions: IKDatatableAction[] = [
  { label: 'Edit', icon: 'edit', action: (row: Record<string, unknown>) => console.log('Edit', row) }
]

function applyFilters(): void {
  const filterGroup: IDataFilter[] = []

  if (searchQuery.value.trim()) {
    filterGroup.push({
      operator: EDataFilterOperator.Equal,
      field: { name: searchQuery.value.trim() },
      active: true
    })
  }

  dataProvider.setFilter(filterGroup.length > 0 ? filterGroup[0] : null)
}

function resetFilters(): void {
  searchQuery.value = ''
  selectedCategory.value = ''
  dateFilter.value = ''
  dataProvider.setFilter(null)
}

function handleCreate(): void {}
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

