<template lang="pug">
h1 Accordion
p.api-description Use the KAccordion component to display collapsible content panels for presenting information in a limited amount of space.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic Accordion")
			template(#showcase)
				KAccordion
					KAccordionItem(title="Section 1" :isOpen="true")
						p This is the first accordion section content.
						p It can contain multiple paragraphs and other elements.

					KAccordionItem(title="Section 2")
						p This is the second accordion section.
						p You can put any content here including:
						ul
							li Lists
							li Buttons
							li Forms
							li Other components

					KAccordionItem(title="Section 3")
						p This section demonstrates more complex content.
						KButton(type="primary") Action Button
						KButton(type="secondary") Another Button

					KAccordionItem(title="Section 4")
						p This is a longer section with more detailed content.
						p Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
						p Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.

			template(#code)
				CodeBlock
					pre(v-pre).
						KAccordion
						  KAccordionItem(title="Section 1" :isOpen="true")
						    p This is the first accordion section content.
						  KAccordionItem(title="Section 2")
						    p This is the second accordion section.
						  KAccordionItem(title="Section 3")
						    KButton(type="primary") Action Button

		ShowcaseViewer(title="Controlled Accordion with v-model")
			template(#showcase)
				div(style="margin-bottom: 12px;") Currently Open Panel: #[strong {{ activeAccordionPanel }}]
				KAccordion(v-model="activeAccordionPanel")
					KAccordionItem(id="general" title="General Settings")
						p Configuration for system preferences and localization.
					KAccordionItem(id="security" title="Security & Access")
						p Manage two-factor authentication and passwords.
					KAccordionItem(id="notifications" title="Notifications")
						p Notification preferences and email digests.
			template(#code)
				CodeBlock
					pre(v-pre).
						KAccordion(v-model="activeAccordionPanel")
						  KAccordionItem(id="general" title="General Settings")
						    p Configuration for system preferences and localization.
						  KAccordionItem(id="security" title="Security & Access")
						    p Manage two-factor authentication and passwords.
						  KAccordionItem(id="notifications" title="Notifications")
						    p Notification preferences and email digests.

	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) KAccordion Attributes
						p.api-description Configure the KAccordion component using these attributes.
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
									td string | string[] | number | number[]
									td undefined
									td ID or array of IDs of currently open item(s) with two-way data binding
								tr
									td multiOpen
									td boolean
									td false
									td Allow multiple accordion items to be open at the same time
					KPanel
						template(#header) KAccordion Events
						p.api-description Interactivity events emitted by KAccordion.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td @update:modelValue
									td (value: string | string[] | number | number[])
									td Emitted when open panel ID(s) change (enables v-model sync)
								tr
									td @change
									td (value: string | string[] | number | number[])
									td Emitted when open panel ID(s) change
					KPanel
						template(#header) KAccordionItem Attributes
						p.api-description Configure individual accordion items.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td id
									td string | number
									td index
									td Unique identifier for matching with v-model
								tr
									td title
									td string
									td undefined
									td Title of the accordion item
								tr
									td isOpen
									td boolean
									td false
									td Whether the item is open by default (in uncontrolled mode)
					KPanel
						template(#header) Slots
						p.api-description Customize the content of KAccordionItem using these slots.
						table.api-table
							thead
								tr
									th Name
									th Description
							tbody
								tr
									td default
									td Accordion item content
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const activeAccordionPanel = ref<string>('general')
</script>

<style lang="sass"></style>
