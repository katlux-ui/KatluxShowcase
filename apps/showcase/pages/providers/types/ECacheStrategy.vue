<template lang="pug">
h1 ECacheStrategy Type / Enum
p.api-description Declares explicitly supported storage mappings across the system handling runtime persistence logic securely.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Type Definition
					p This string literal union type serves as a constant directing Katlux components correctly onto respective storage allocations natively.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Supported Strategies
						p.api-description String literals mapped via ECacheStrategy
						table.api-table
							thead
								tr
									th Value
									th Environment
							tbody
								tr
									td Application
									td Server-Side Memory globally
								tr
									td Session
									td Server-Side specific connection sessions
								tr
									td Memory
									td Client-Side volatile execution memory
								tr
									td Cookie
									td Client/Server Cross-transmission header maps
								tr
									td LocalStorage
									td Client-Side browser storage API
								tr
									td IndexedDB
									td Client-Side Async persistent storage API
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
