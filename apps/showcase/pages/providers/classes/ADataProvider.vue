<template lang="pug">
h1 ADataProvider Abstract Class
p.api-description The #[code ADataProvider] is the foundational abstract class that powers structured data views in the Katlux ecosystem. It is specifically designed for complex UI components that require pagination, filtering, and sorting, rather than for arbitrary application state. It is extended by specialized Flat Providers (for tabular data) and Tree Providers (for hierarchical tree data).

h2 Flat Data Providers
p.api-description Manage standard flat arrays of data. Ideal for datatables, lists, and standard grids.
ul
	li
		NuxtLink(to="/providers/data/flat-client-side") Flat ClientSide DataProvider
		|  &mdash; Manages a local, in-memory array of flat data. Handles pagination, filtering, and sorting entirely on the client side.
	li
		NuxtLink(to="/providers/data/flat-server-side") Flat ServerSide DataProvider
		|  &mdash; Delegates data fetching to a custom handler function. Useful when fetching logic is non-standard.
	li
		NuxtLink(to="/providers/data/flat-api-client-side") Flat API ClientSide DataProvider
		|  &mdash; Connects to an API to fetch data but manages the dataset locally on the client.
	li
		NuxtLink(to="/providers/data/flat-api-server-side") Flat API ServerSide DataProvider
		|  &mdash; Automatically pushes pagination, sorting, and filtering state to your backend API as query parameters.

h2 Tree Data Providers
p.api-description Manage hierarchical data. Ideal for tree views, nested lists, and category structures.
ul
	li
		NuxtLink(to="/providers/data/tree-client-side") Tree ClientSide DataProvider
		|  &mdash; Manages a local, in-memory array of nested data, building the tree locally.
	li
		NuxtLink(to="/providers/data/tree-server-side") Tree ServerSide DataProvider
		|  &mdash; Delegates hierarchical data fetching to a custom handler function.
	li
		NuxtLink(to="/providers/data/tree-api-client-side") Tree API ClientSide DataProvider
		|  &mdash; Fetches tree data from an API, then manages the hierarchical structure and node expansion locally.
	li
		NuxtLink(to="/providers/data/tree-api-server-side") Tree API ServerSide DataProvider
		|  &mdash; Automatically syncs expanded nodes, pagination, and tree traversal with your backend API.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass">
h2
	margin-top: 2rem
	margin-bottom: 1rem
ul
	margin-left: 1.5rem
	li
		margin-bottom: 0.5rem
</style>
