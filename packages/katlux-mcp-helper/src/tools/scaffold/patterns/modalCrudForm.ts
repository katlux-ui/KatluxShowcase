import type { ScaffoldDensity } from '../../../types.js'

/** Render a modal CRUD form scaffold for creating an entity. */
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

