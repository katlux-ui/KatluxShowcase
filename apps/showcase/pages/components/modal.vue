<template lang="pug">
h1 Modal
p.api-description Use the KModal component to display critical information or require user interaction while blocking access to the rest of the application.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Critical Information Overlays")
			template(#showcase)
				KButton(type="primary" @click="openModal") Open Modal
				KModal(ref="modalRef")
					template(#header) Example Modal
					template(#content)
						p You can put any content here!
						p It blocks user interaction with the application behind it.
					template(#footer)
						KGrid(justify="space-between")
							KButton(type="success") Confirm
							KButton(type="danger" @click="cancel") Cancel
			template(#code)
				CodeBlock
					pre.
						KButton(@click="openModal") Open Modal

						KModal(ref="modalRef")
						  template(#header) Modal Title
						  template(#content)
						    p Your main content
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
									td(colspan="4") No attributes currently defined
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
</template>

<script lang="ts" setup>
	import { ref } from 'vue'

	const modalRef = ref()

	function openModal() {
		modalRef.value?.openModal()
	}
	function cancel() {
		modalRef.value?.closeModal()
	}
</script>

<style lang="sass"></style>
