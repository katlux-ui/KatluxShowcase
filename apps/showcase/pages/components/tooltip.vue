<template lang="pug">
h1 Tooltip
p.api-description Use the KTooltip component to display informative text when hovering over an element.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Placements")
			template(#showcase)
				KGrid.showcase-placements-grid(justify="center" align="center" gap="16")
					KTooltip(text="Top Tooltip" position="top")
						KButton(type="primary") Top
					KTooltip(text="Bottom Tooltip" position="bottom")
						KButton(type="primary") Bottom
					KTooltip(text="Left Tooltip" position="left")
						KButton(type="primary") Left
					KTooltip(text="Right Tooltip" position="right")
						KButton(type="primary") Right

			template(#code)
				CodeBlock
					pre(v-pre).
						KGrid(justify="center" align="center" gap="16")
							KTooltip(text="Top Tooltip" position="top")
								KButton(type="primary") Top
							
							KTooltip(text="Bottom Tooltip" position="bottom")
								KButton(type="primary") Bottom
							
							KTooltip(text="Left Tooltip" position="left")
								KButton(type="primary") Left
							
							KTooltip(text="Right Tooltip" position="right")
								KButton(type="primary") Right

		ShowcaseViewer(title="Custom Content")
			template(#showcase)
				KGrid.showcase-custom-grid(justify="center")
					KTooltip(position="top")
						template(#content)
							div.rich-content
								KIcon.rich-icon(iconname="file")
								span Document ready for download
						KButton Hover for Rich Content

			template(#code)
				CodeBlock
					pre(v-pre).
						KTooltip(position="top")
							template(#content)
								div.rich-content
									KIcon.rich-icon(iconname="file")
									span Document ready for download
							KButton Hover for Rich Content

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KTooltip component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td text
							td String
							td ''
							td The text contents to display inside the tooltip box.
						tr
							td position
							td String
							td 'top'
							td The placement of the tooltip relative to the target element. Options: 'top', 'bottom', 'left', 'right'.
						tr
							td disabled
							td Boolean
							td false
							td Setting this to true disables the tooltip from opening.

			KPanel
				template(#header) Slots
				p.api-description Customise the KTooltip layout using slots.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td default
							td The trigger element that receives the hover listeners.
						tr
							td content
							td Optional. Rich content to display inside the tooltip instead of the plain text attribute.
</template>

<script lang="ts" setup></script>

<style lang="scss" scoped>
.showcase-placements-grid {
	padding: 3rem 1rem;
}
.showcase-custom-grid {
	padding: 2rem 1rem;
}
.rich-content {
	display: flex;
	align-items: center;
	gap: 6px;
}
.rich-icon {
	color: #60a5fa;
}
</style>
