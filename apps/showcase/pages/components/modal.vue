<template lang="pug">
h1 Modal
p.api-description Use the KModal component to display critical information or require user interaction while blocking access to the rest of the application.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Critical Information Overlays")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					KCheckbox(v-model="closeOnOutsideClick")
						template(#label) Close on Outside Click
					KCheckbox(v-model="useLongContent")
						template(#label) Use Long Content
					KButton(type="primary" @click="openModal") Open Modal
				KModal(ref="modalRef" :closeOnOutsideClick="closeOnOutsideClick")
					template(#header) Example Modal
					template(#content)
						div(v-if="!useLongContent")
							p You can put any content here!
							p Try selecting this text and dragging the mouse outside before releasing.
							p It should NOT close the modal when dragging out, even if "Close on Outside Click" is enabled.
						div(v-else)
							p(v-for="i in 50" :key="i") This is line {{ i }} of the long content to test scrolling.
						p(v-if="useLongContent") Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.
					template(#footer)
						KGrid(justify="space-between")
							KButton(type="success") Confirm
							KButton(type="danger" @click="cancel") Cancel
			template(#code)
				CodeBlock
					pre.
						KCheckbox(v-model="closeOnOutsideClick")
						template(#label) Close on Outside Click
						KButton(@click="openModal") Open Modal

						KModal(ref="modalRef" :closeOnOutsideClick="closeOnOutsideClick")
						template(#header) Modal Title
						template(#content)
							p Your main content
						template(#footer)
							KButton(@click="modalRef.closeModal()") Close

		ShowcaseViewer(title="Modal with Combobox" subtitle="Demonstrates KCombobox inside a KModal")
			template(#showcase)
				KButton(type="primary" @click="comboboxModalRef.openModal()") Open Modal with Combobox
				KModal(ref="comboboxModalRef")
					template(#header) Modal with Combobox
					template(#content)
						p Choose an item from the list:
						KCombobox(:dataProvider="comboboxDataProvider" labelField="label" v-model="selectedComboboxItem" closeOnSelect placeholder="Select an item" searchbox)
						p(v-if="selectedComboboxItem") Selected: {{ selectedComboboxItem.label }}
					template(#footer)
						KButton(type="primary" @click="comboboxModalRef.closeModal()") Close
			template(#code)
				CodeBlock
					pre.
						KButton(type="primary" @click="modalRef.openModal()") Open Modal
						KModal(ref="modalRef")
							template(#header) Title
							template(#content)
								KCombobox(:dataProvider="provider" labelField="label" v-model="selected")
							template(#footer)
								KButton(@click="modalRef.closeModal()") Close
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KModal component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td v-model / modelValue
									td boolean
									td false
									td Controls modal visibility with two-way data binding.
								tr
									td closeOnOutsideClick
									td Boolean
									td true
									td Whether the modal should close when clicking the backdrop
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KModal component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:modelValue
									td boolean
									td Emitted when modal opens or closes.
					KPanel
						template(#header) Methods
						p.api-description Use template refs to call these methods on the KModal instance.
						table.api-table
							thead
								tr
									th Name
									th Action
							tbody
								tr
									td openModal()
									td Opens the modal overlay
								tr
									td closeModal()
									td Closes the modal overlay
					KPanel
						template(#header) Slots
						table.api-table
							thead
								tr
									th Name
									th Description
							tbody
								tr
									td header
									td Title or custom header region.
								tr
									td content
									td Main dialog body content.
								tr
									td footer
									td Bottom action buttons and confirmation controls.
</template>

<script lang="ts" setup>
	import { ref } from 'vue'
	import { CFlatClientDataProvider } from '@katlux/providers'

	const modalRef = ref()
	const closeOnOutsideClick = ref(true)
	const useLongContent = ref(false)

	const items = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, label: `Item ${i + 1}` }))
	const comboboxDataProvider = new CFlatClientDataProvider()
	comboboxDataProvider.setData(items)
	const selectedComboboxItem = ref(null)
	const comboboxModalRef = ref()

	function openModal() {
		modalRef.value?.openModal()
	}
	function cancel() {
		modalRef.value?.closeModal()
	}
</script>

<style lang="sass"></style>
