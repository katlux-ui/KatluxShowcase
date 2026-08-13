<template lang="pug">
h1 Panel
p.api-description Use the KPanel component to group content logically, providing a clear visual structure with headers and distinct boundaries.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Content Framing & Grouping")
			template(#showcase)
				KGrid(direction="column")
					KPanel(title="Panel with Title Prop")
						| This panel uses the "title" prop for its header.
					KPanel
						template(#header) Panel with Header Slot
						| This panel uses the #header slot for customized header content.
						KButton(type="primary" size="small" style="margin-left: 10px;") Header Action
					KPanel(title="Flex Content Panel" flexContent)
						| This panel uses "flexContent" so its body behaves like a flex container.
						| The elements inside will flow according to your styles.

					KPanel(title="Panel with Footer")
						| Panels also support a dedicated footer area.
						template(#footer)
							KButton(type="default" size="small") Cancel
							KButton(type="primary" size="small" style="margin-left: auto;") Save Changes
			template(#code)
				CodeBlock
					pre(v-pre).
						// Using Title Prop
						KPanel(title="General Information")
						  | Panel content here

						// Using Header Slot (overrides title prop)
						KPanel
						  template(#header)
						    | Advanced Options
						    KButton(type="primary" size="small" style="margin-left: 10px;") View Log
						  | Panel content here

						// Using Footer Slot
						KPanel(title="Configuration")
						  | Main content of the panel
						  template(#footer)
						    KButton(type="default" size="small") Cancel
						    KButton(type="primary" size="small" style="margin-left: auto;") Save

		ShowcaseViewer(title="Semantic Variants")
			template(#showcase)
				KGrid(direction="column" gap="20px")
					KPanel(title="Primary Panel" type="primary")
						| This panel uses the "primary" type variant.
					KPanel(title="Success Panel" type="success")
						| This panel uses the "success" type variant.
					KPanel(title="Warning Panel" type="warning")
						| This panel uses the "warning" type variant.
					KPanel(title="Danger Panel" type="danger")
						| This panel uses the "danger" type variant.
					KPanel(title="Info Panel" type="info")
						| This panel uses the "info" type variant.
			template(#code)
				CodeBlock
					pre(v-pre).
						// Semantic Variants with Title
						KPanel(title="Update Available" type="info")
						  | A new software version is ready for installation.

						// Semantic Variants with Header & Footer Slots
						KPanel(type="danger")
						  template(#header)
						    | System Error
						    KButton(type="danger" size="small" style="margin-left: auto;") Report issue
						  | The database connection has been lost.
						  template(#footer)
						    KButton(type="default" size="small") Ignore
						    KButton(type="danger" size="small" style="margin-left: 10px;") Reconnect
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KPanel component using these attributes.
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
							td ''
							td Optional panel title. Can also be provided via #header slot
						tr
							td noGap
							td boolean
							td true
							td Removes default spacing around content
						tr
							td flexContent
							td boolean
							td false
							td Applies basic flexbox layout to the inner content wrapper
						tr
							td type
							td string
							td 'default'
							td Semantic variant: 'default', 'primary', 'success', 'warning', 'danger', 'info'
			KPanel
				template(#header) Slots
				p.api-description Customize the content of KPanel using these slots.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td default
							td Main body content of the panel
						tr
							td header
							td Custom header content (overrides the 'title' prop)
						tr
							td footer
							td Bottom action/info area
</template>

<script lang="ts" setup></script>

<style lang="sass"></style>
