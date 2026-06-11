<template lang="pug">
h1 Alert
p.api-description Use the KAlert component to display important messages, alerts, and notifications to the user.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic Alert")
			template(#showcase)
				KAlert(type="info") This is an alert
			template(#code)
				CodeBlock
					pre(v-pre).
						KAlert(type="info") This is an alert
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
						p.api-description Configure the KAlert component using these attributes.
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
									td string
									td undefined
									td The type of the alert (e.g., info, success, warning, danger)
</template>

<script lang="ts" setup></script>

<style lang="sass"></style>
