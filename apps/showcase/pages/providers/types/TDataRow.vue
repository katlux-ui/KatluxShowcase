<template lang="pug">
h1 TDataRow Type
p.api-description A flat property map typing a generic array structure object binding to components handling arbitrary JSON.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Type Structure
					p This type exposes dynamic key access locally bypassing explicit `interface` constraints naturally.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) TDataRow Map
						p.api-description Simple mapping primitive
						table.api-table
							thead
								tr
									th TypeScript Signature
							tbody
								tr
									td
										pre
											code
												| export type TDataRow = { [key: string]: any }
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
