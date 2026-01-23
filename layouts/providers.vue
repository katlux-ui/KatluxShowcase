<template lang="pug">
	.layout
		AppHeader
		aside.provider-aside
			UIAccordion
				UIAccordionItem(title="Cache Providers" :isOpen="isCacheOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('cache/application')" @click="navigateToProvider('cache/application')" isLink=true) Application Cache
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('cache/session')" @click="navigateToProvider('cache/session')" isLink=true) Session Cache
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('cache/memory')" @click="navigateToProvider('cache/memory')" isLink=true) Memory Cache
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('cache/localstorage')" @click="navigateToProvider('cache/localstorage')" isLink=true) LocalStorage Cache
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('cache/indexeddb')" @click="navigateToProvider('cache/indexeddb')" isLink=true) IndexedDB Cache
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('cache/cookie')" @click="navigateToProvider('cache/cookie')" isLink=true) Cookie Cache
				UIAccordionItem(title="Data Providers" :isOpen="isDataOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('data/api-client-side')" @click="navigateToProvider('data/api-client-side')" isLink=true) API ClientSide DataProvider
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('data/api-server-side')" @click="navigateToProvider('data/api-server-side')" isLink=true) API ServerSide DataProvider
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('data/client-side')" @click="navigateToProvider('data/client-side')" isLink=true) ClientSide DataProvider
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('data/server-side')" @click="navigateToProvider('data/server-side')" isLink=true) ServerSide DataProvider
				UIAccordionItem(title="Request Providers" :isOpen="isRequestOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentProvider('request/request-provider')" @click="navigateToProvider('request/request-provider')" isLink=true) Request Provider
		main.content
			slot
		AppFooter
</template>

<script lang="ts" setup>
	const route = useRoute()

	function navigateToProvider(provider: string) {
		navigateTo(`/providers/${provider}`)
	}

	const isCacheOpen = computed(() => route.path.startsWith('/providers/cache'))
	const isDataOpen = computed(() => route.path.startsWith('/providers/data'))
	const isRequestOpen = computed(() => route.path.startsWith('/providers/request'))

	function isCurrentProvider(providerPath: string) {
		return route.path === `/providers/${providerPath}`
	}
</script>

<style lang="scss">
	body {
		margin: 0px;
		padding: 0px;
		background-color: var(--background-color-light);
		font-family: var(--font-family);
	}
	ul {
		list-style-type: none;
		padding: 0px;
		margin: 0px;
	}
	.layout {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		> * {
			flex: 1;
		}
		
		aside {
			max-width: 200px;
			padding: 20px;
		}
		main {
			padding: 20px;
			max-width: calc(100% - 200px);
			box-sizing: border-box;
		}
	}
</style>
