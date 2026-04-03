<template lang="pug">
h1 Accordion
p.api-description Use the KAccordion component to display collapsible content panels for presenting information in a limited amount of space.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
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
					pre.
						KAccordion
						  KAccordionItem(title="Section 1" :isOpen="true")
						    p This is the first accordion section content.
						  KAccordionItem(title="Section 2")
						    p This is the second accordion section.
						  KAccordionItem(title="Section 3")
						    KButton(type="primary") Action Button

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
									td multiOpen
									td boolean
									td false
									td Allow multiple accordion items to be open at the same time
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
									td title
									td string
									td undefined
									td Title of the accordion item
								tr
									td isOpen
									td boolean
									td false
									td Whether the item is open by default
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

<script lang="ts" setup></script>

<style lang="sass"></style>
