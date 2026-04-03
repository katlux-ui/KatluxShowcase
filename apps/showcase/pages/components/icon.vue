<template lang="pug">
h1 Icon
p.api-description Use the KIcon component to display unified SVG icons from the toolkit assets.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Unified SVG Icons")
			template(#showcase)
				KGrid(align="center" style="gap: 1rem;")
					KIcon(iconname="close" width="30" height="30").colorRed
					KIcon(iconname="search" width="30" height="30").hover
					KIcon(iconname="chevron" width="30" height="30")
					KIcon(iconname="chevron" width="30" height="30" rotate="45")
					KIcon(iconname="calendar" width="32" height="32").calendar-blue-pink
			template(#code)
				CodeBlock
					pre.
						// Regular Icon
						KIcon(iconname="close" width="30" height="30")

						// Icon with styling and rotation
						KIcon(iconname="chevron" width="30" height="30" rotate="45").calendar-blue-pink
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KIcon component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td iconname
									td string
									td -
									td Required. The name of the SVG icon file (without the .svg extension)
								tr
									td width
									td number | string
									td undefined
									td The width of the icon (in pixels or css value)
								tr
									td height
									td number | string
									td 12
									td The height of the icon (in pixels or css value)
								tr
									td rotate
									td number | string
									td 0
									td The rotation angle in degrees
</template>

<script lang="ts" setup>
	import _KIcon from '@katlux/toolkit/components/KIcon/KIcon.global.vue'
	// Register KIcon for use in the preset
</script>

<style lang="scss">
	.colorRed {
		color: #ff0000;
	}
	.hover {
		cursor: pointer;
		color: var(--primary-300);
		&:hover {
			color: var(--primary-700);
		}
	}
	.calendar-blue-pink {
		color: var(--primary-700);
		/* Note the usage of CSS variables to color paths in SVG */
		--icon-secondary: var(--primary-900);
	}
</style>
