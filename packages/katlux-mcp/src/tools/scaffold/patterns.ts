import type { IScaffoldOptions, ScaffoldDensity } from '../../types.js'

export function renderEmptyPage(
	entity: string,
	entityPlural: string,
	format: 'pug' | 'html',
	density: ScaffoldDensity = 'minimal'
): string {
	if (density === 'minimal') {
		if (format === 'html') {
			return `<template>
  <KPanel title="${entityPlural}">
    <div class="empty-state-wrapper">
      <p class="empty-text">No ${entityPlural.toLowerCase()} recorded yet.</p>
    </div>
  </KPanel>
</template>

<style lang="scss" scoped>
.empty-state-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
}

.empty-text {
  color: var(--primary-600);
  margin: 0;
}
</style>`
		}

		return `<template lang="pug">
KPanel(title="${entityPlural}")
  .empty-state-wrapper
    p.empty-text No ${entityPlural.toLowerCase()} recorded yet.
</template>

<style lang="scss" scoped>
.empty-state-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
}

.empty-text {
  color: var(--primary-600);
  margin: 0;
}
</style>`
	}

	if (format === 'html') {
		return `<template>
  <KPanel title="${entityPlural}">
    <template #header>
      <KGrid direction="row" justify="space-between" align="center">
        <h2 class="title">${entityPlural}</h2>
        <KButton type="primary" icon="plus" @click="handleCreate">Add ${entity}</KButton>
      </KGrid>
    </template>

    <div class="empty-state-wrapper">
      <p class="empty-text">No ${entityPlural.toLowerCase()} recorded yet.</p>
      <KButton type="primary" icon="plus" @click="handleCreate">Create your first ${entity}</KButton>
    </div>
  </KPanel>
</template>

<script setup lang="ts">
function handleCreate(): void {
  // Navigation or modal trigger
}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}

.empty-state-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
  gap: 1rem;
}

.empty-text {
  color: var(--primary-600);
  margin: 0;
}
</style>`
	}

	return `<template lang="pug">
KPanel(title="${entityPlural}")
  template(#header)
    KGrid(direction="row" justify="space-between" align="center")
      h2.title ${entityPlural}
      KButton(type="primary" icon="plus" @click="handleCreate") Add ${entity}

  .empty-state-wrapper
    p.empty-text No ${entityPlural.toLowerCase()} recorded yet.
    KButton(type="primary" icon="plus" @click="handleCreate") Create your first ${entity}
</template>

<script setup lang="ts">
function handleCreate(): void {
  // Navigation or modal trigger
}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}

.empty-state-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
  gap: 1rem;
}

.empty-text {
  color: var(--primary-600);
  margin: 0;
}
</style>`
}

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

export function renderModalCrudForm(
	entity: string,
	entityPluralLower: string,
	format: 'pug' | 'html',
	density: ScaffoldDensity = 'minimal'
): string {
	const closeProp = density === 'minimal' ? '' : '\n      :closeOnOutsideClick="true"'
	const closePropPug = density === 'minimal' ? '' : '\n    :closeOnOutsideClick="true"'

	if (format === 'html') {
		return `<template>
  <div>
    <KButton type="primary" icon="plus" @click="openModal">Create ${entity}</KButton>

    <KModal
      modalId="create-${entity.toLowerCase()}-modal"
      :opened="isModalOpen"${closeProp}
      :closeModal="closeModal"
    >
      <template #header>
        <h3 class="modal-title">New ${entity}</h3>
      </template>

      <template #content>
        <form @submit.prevent="submitForm">
          <KGrid direction="column" gap="1rem">
            <KTextbox
              v-model="form.name"
              label="${entity} Name"
              placeholder="Enter name"
              :validation="errors.name ? 'error' : null"
              :validationText="errors.name"
              required
            />
            <KCombobox
              v-model="form.category"
              label="Category"
              labelField="label"
              valueField="value"
              :dataProvider="categoryProvider"
              :validation="errors.category ? 'error' : null"
              :validationText="errors.category"
            />
            <KTextarea
              v-model="form.description"
              label="Description"
              placeholder="Optional notes"
            />
          </KGrid>
        </form>
      </template>

      <template #footer>
        <KGrid direction="row" justify="end" gap="0.75rem">
          <KButton type="secondary" @click="closeModal">Cancel</KButton>
          <KButton type="primary" :loading="isSubmitting" @click="submitForm">Save ${entity}</KButton>
        </KGrid>
      </template>
    </KModal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const isModalOpen = ref<boolean>(false)
const isSubmitting = ref<boolean>(false)

const form = reactive({
  name: '',
  category: '',
  description: ''
})

const errors = reactive({
  name: '',
  category: ''
})

const categoryProvider = new CFlatClientDataProvider({
  dataset: [
    { label: 'Type A', value: 'a' },
    { label: 'Type B', value: 'b' }
  ]
})

function openModal(): void {
  isModalOpen.value = true
}

function closeModal(): void {
  isModalOpen.value = false
}

async function submitForm(): Promise<void> {
  errors.name = form.name.trim() ? '' : 'Name is required'
  errors.category = form.category ? '' : 'Category is required'
  if (errors.name || errors.category) return

  isSubmitting.value = true
  try {
    await $fetch('/api/${entityPluralLower}', {
      method: 'POST',
      body: form
    })
    closeModal()
  } finally {
    isSubmitting.value = false
  }
}
</script>

<style lang="scss" scoped>
.modal-title {
  color: var(--primary-900);
  margin: 0;
  font-size: 1.125rem;
}
</style>`
	}

	return `<template lang="pug">
div
  KButton(type="primary" icon="plus" @click="openModal") Create ${entity}

  KModal(
    modalId="create-${entity.toLowerCase()}-modal"
    :opened="isModalOpen"${closePropPug}
    :closeModal="closeModal"
  )
    template(#header)
      h3.modal-title New ${entity}

    template(#content)
      form(@submit.prevent="submitForm")
        KGrid(direction="column" gap="1rem")
          KTextbox(
            v-model="form.name"
            label="${entity} Name"
            placeholder="Enter name"
            :validation="errors.name ? 'error' : null"
            :validationText="errors.name"
            required
          )
          KCombobox(
            v-model="form.category"
            label="Category"
            labelField="label"
            valueField="value"
            :dataProvider="categoryProvider"
            :validation="errors.category ? 'error' : null"
            :validationText="errors.category"
          )
          KTextarea(
            v-model="form.description"
            label="Description"
            placeholder="Optional notes"
          )

    template(#footer)
      KGrid(direction="row" justify="end" gap="0.75rem")
        KButton(type="secondary" @click="closeModal") Cancel
        KButton(type="primary" :loading="isSubmitting" @click="submitForm") Save ${entity}
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const isModalOpen = ref<boolean>(false)
const isSubmitting = ref<boolean>(false)

const form = reactive({
  name: '',
  category: '',
  description: ''
})

const errors = reactive({
  name: '',
  category: ''
})

const categoryProvider = new CFlatClientDataProvider({
  dataset: [
    { label: 'Type A', value: 'a' },
    { label: 'Type B', value: 'b' }
  ]
})

function openModal(): void {
  isModalOpen.value = true
}

function closeModal(): void {
  isModalOpen.value = false
}

async function submitForm(): Promise<void> {
  errors.name = form.name.trim() ? '' : 'Name is required'
  errors.category = form.category ? '' : 'Category is required'
  if (errors.name || errors.category) return

  isSubmitting.value = true
  try {
    await $fetch('/api/${entityPluralLower}', {
      method: 'POST',
      body: form
    })
    closeModal()
  } finally {
    isSubmitting.value = false
  }
}
</script>

<style lang="scss" scoped>
.modal-title {
  color: var(--primary-900);
  margin: 0;
  font-size: 1.125rem;
}
</style>`
}

export function renderTreeMasterDetail(
	entity: string,
	entityPluralLower: string,
	format: 'pug' | 'html'
): string {
	if (format === 'html') {
		return `<template>
  <KPanel title="${entity} Hierarchy">
    <KGrid direction="row" gap="1.5rem">
      <!-- Master Tree Navigation -->
      <KPanel title="Navigation" style="min-width: 320px;">
        <KTree
          :dataProvider="treeProvider"
          :selectable="true"
          @select="handleSelect"
        />
      </KPanel>

      <!-- Detail View Pane -->
      <KPanel :title="selectedNode ? selectedNode.name : 'Select a node'">
        <div v-if="selectedNode">
          <p><strong>ID:</strong> {{ selectedNode.id }}</p>
          <p><strong>Name:</strong> {{ selectedNode.name }}</p>
        </div>
        <p v-else class="empty-hint">Choose a tree node from the left to view details.</p>
      </KPanel>
    </KGrid>
  </KPanel>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { CTreeClientDataProvider, type ITreeNode } from '@katlux/providers'

interface ${entity}Node extends ITreeNode {
  name: string
  [key: string]: unknown
}

const selectedNode = ref<${entity}Node | null>(null)

const treeProvider = new CTreeClientDataProvider<${entity}Node>({
  idKey: 'id',
  parentIdKey: 'parentId'
})

function handleSelect(node: ITreeNode): void {
  selectedNode.value = node as ${entity}Node
}
</script>

<style lang="scss" scoped>
.empty-hint {
  color: var(--primary-600);
}
</style>`
	}

	return `<template lang="pug">
KPanel(title="${entity} Hierarchy")
  KGrid(direction="row" gap="1.5rem")
    //- Master Tree Navigation
    KPanel(title="Navigation" style="min-width: 320px;")
      KTree(
        :dataProvider="treeProvider"
        :selectable="true"
        @select="handleSelect"
      )

    //- Detail View Pane
    KPanel(:title="selectedNode ? selectedNode.name : 'Select a node'")
      div(v-if="selectedNode")
        p #[strong ID:] {{ selectedNode.id }}
        p #[strong Name:] {{ selectedNode.name }}
      p.empty-hint(v-else) Choose a tree node from the left to view details.
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { CTreeClientDataProvider, type ITreeNode } from '@katlux/providers'

interface ${entity}Node extends ITreeNode {
  name: string
  [key: string]: unknown
}

const selectedNode = ref<${entity}Node | null>(null)

const treeProvider = new CTreeClientDataProvider<${entity}Node>({
  idKey: 'id',
  parentIdKey: 'parentId'
})

function handleSelect(node: ITreeNode): void {
  selectedNode.value = node as ${entity}Node
}
</script>

<style lang="scss" scoped>
.empty-hint {
  color: var(--primary-600);
}
</style>`
}

export function renderChartDashboard(
	entity: string,
	entityPluralLower: string,
	format: 'pug' | 'html'
): string {
	if (format === 'html') {
		return `<template>
  <KPanel title="${entity} Analytics">
    <KGrid direction="row" columns="repeat(auto-fit, minmax(360px, 1fr))" gap="1.5rem">
      <KPanel title="Trends Over Time">
        <KLineChart
          :dataProvider="chartProvider"
          xField="date"
          yField="value"
          color="var(--primary-500)"
        />
      </KPanel>

      <KPanel title="Distribution by Segment">
        <KBarChart
          :dataProvider="chartProvider"
          xField="segment"
          yField="count"
        />
      </KPanel>
    </KGrid>
  </KPanel>
</template>

<script setup lang="ts">
const chartProvider = new CAPIFlatServerDataProvider({
  url: '/api/charts/${entityPluralLower}',
  pageSize: -1
})
</script>`
	}

	return `<template lang="pug">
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
const chartProvider = new CAPIFlatServerDataProvider({
  url: '/api/charts/${entityPluralLower}',
  pageSize: -1
})
</script>`
}
