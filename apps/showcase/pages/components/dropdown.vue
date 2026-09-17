<template lang="pug">
h1 Dropdown
p.api-description Use the KDropdown component to display contextual overlays or menus attached to an element.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic Dropdown")
			template(#showcase)
				div(ref="activatorContainer" @click.stop="openDropdown")
					KButton(type="primary") Open Dropdown
				KDropdown(:isOpen="isOpen" @update:isOpen="isOpen = $event" :anchorEl="activatorContainer") Lorem ipsum dolor sit amet, consectetur adipiscing elit sed.
		ShowcaseViewer(title="Dropdown inside Modal")
			template(#showcase)
				div
					KButton(type="primary" @click="isModalOpen = true") Open Modal with Dropdown
					KModal(:opened="isModalOpen" @update:opened="isModalOpen = $event")
						template(#header)
							h2 Dropdown inside Modal
						template(#content)
							KGrid(direction="column" gap="1rem")
								p This DatePicker uses a dropdown that is automatically teleported into the modal's Top Layer context.
								KDatePicker(label="Select Date")
						template(#footer)
							KButton(@click="isModalOpen = false") Close
			template(#code)
				CodeBlock
					pre.
						KButton(@click="isModalOpen = true") Open Modal
						KModal(:opened="isModalOpen")
						  template(#content)
						    KDatePicker(label="Select Date")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KDropdown component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td isOpen (v-model)
									td boolean
									td false
									td Controls the visibility of the dropdown
								tr
									td fullWidth
									td boolean
									td false
									td Makes the dropdown span the full width of its reference target
								tr
									td anchorEl
									td HTMLElement
									td undefined
									td The element the dropdown should be anchored to
								tr
									td direction
									td 'auto' | 'bottom' | 'top' | 'left' | 'right'
									td 'auto'
									td Preferred opening direction. Auto measures viewport space and chooses the best fit.
								tr
									td align
									td 'left' | 'right' | 'top' | 'bottom'
									td 'left'
									td Secondary cross-axis alignment relative to the anchor.
								tr
									td teleportTo
									td string
									td 'body'
									td CSS selector or portal target for dropdown teleportation.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KDropdown component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:isOpen
									td boolean
									td Fired when the dropdown is opened or closed (e.g. by clicking outside)
</template>

<script lang="ts" setup>
	import { ref } from 'vue'
	const isOpen = ref(false)
	const isModalOpen = ref(false)
	const activatorContainer = ref(null)
	function openDropdown() {
		isOpen.value = !isOpen.value
	}
</script>

<style lang="sass"></style>
