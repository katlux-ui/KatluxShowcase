<template lang="pug">
h1 Buttons
p.api-description Use the KButton component to allow users to trigger an action or event with a single click.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Button Variants & Sizes")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Large
						KGrid
							KButton(size="large") default
							KButton(type="primary" size="large") primary
							KButton(type="danger" size="large") danger
							KButton(type="success" size="large") success
							KButton(type="warning" size="large") warning
							KButton(type="info" size="large") info
							KButton(type="light" size="large") light
							KButton(type="dark" size="large") dark
					KPanel
						template(#header) Medium(default)
						KGrid
							KButton() default
							KButton(type="primary") primary
							KButton(type="danger") danger
							KButton(type="success") success
							KButton(type="warning") warning
							KButton(type="info") info
							KButton(type="light") light
							KButton(type="dark") dark
					KPanel
						template(#header) Small
						KGrid
							KButton(size="small") default
							KButton(type="primary" size="small") primary
							KButton(type="danger" size="small") danger
							KButton(type="success" size="small") success
							KButton(type="warning" size="small") warning
							KButton(type="info" size="small") info
							KButton(type="light" size="small") light
							KButton(type="dark" size="small") dark
					KPanel
						template(#header) disabled
						KGrid
							KButton(disabled) default
							KButton(type="primary" disabled) primary
							KButton(type="danger" disabled) danger
							KButton(type="success" disabled) success
							KButton(type="warning" disabled) warning
							KButton(type="info" disabled) info
							KButton(type="light" disabled) light
							KButton(type="dark" disabled) dark
					KPanel
						template(#header) loading
						KGrid
							KButton(loading) default
							KButton(type="primary" loading) primary
							KButton(type="danger" loading) danger
							KButton(type="success" loading) success
							KButton(type="warning" loading) warning
							KButton(type="info" loading) info
							KButton(type="light" loading) light
							KButton(type="dark" loading) dark
					KPanel
						template(#header) Icon Buttons (iconOnly)
						KGrid
							KButton(type="primary" iconOnly size="small" aria-label="Edit")
								template(#icon)
									KIcon(iconname="edit" :width="14" :height="14")
							KButton(type="danger" iconOnly size="medium" aria-label="Delete")
								KIcon(iconname="trash" :width="16" :height="16")
							KButton(type="success" iconOnly size="large" aria-label="Confirm")
								template(#icon)
									KIcon(iconname="check" :width="20" :height="20")
			template(#code)
				CodeBlock
					pre.
						// Large Buttons
						KButton(size="large") default
						KButton(type="primary" size="large") primary
						KButton(type="danger" size="large") danger
						...

						// Medium Buttons (Default)
						KButton() default
						KButton(type="primary") primary
						KButton(type="danger") danger
						...

						// Small Buttons
						KButton(size="small") default
						KButton(type="primary" size="small") primary
						KButton(type="danger" size="small") danger
						...

						// Disabled Buttons
						KButton(disabled) default
						KButton(type="primary" disabled) primary
						...

						// Loading Buttons
						KButton(loading) default
						KButton(type="primary" loading) primary
						...

						// Icon Buttons (iconOnly)
						KButton(type="primary" iconOnly size="small")
							template(#icon)
								KIcon(iconname="edit" :width="14" :height="14")
						KButton(type="danger" iconOnly size="medium")
							KIcon(iconname="trash" :width="16" :height="16")
						KButton(type="success" iconOnly size="large")
							template(#icon)
								KIcon(iconname="check" :width="20" :height="20")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KButton component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td type
									td 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark'
									td 'default'
									td Button visual type
								tr
									td size
									td 'large' | 'medium' | 'small'
									td 'medium'
									td Button size
								tr
									td disabled
									td boolean
									td false
									td Disables the button
								tr
									td loading
									td boolean
									td false
									td Shows a loading state
								tr
									td iconOnly
									td boolean
									td false
									td Renders a square icon-only button without text margins
								tr
									td href
									td string
									td undefined
									td Render as a link instead of a button via #[code KBaseLink] (internal routes use #[code NuxtLink] / #[code RouterLink]; external URLs or router-less apps render #[code a])
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KButton component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td click
									td []
									td Fired when the button is clicked
					KPanel
						template(#header) Slots
						p.api-description Customize the content of KButton using these slots.
						table.api-table
							thead
								tr
									th Name
									th Description
							tbody
								tr
									td default
									td Button content
								tr
									td icon
									td Custom icon content rendered inside the button
</template>

<script lang="ts" setup></script>

<style scoped>
/* placeholder */
</style>