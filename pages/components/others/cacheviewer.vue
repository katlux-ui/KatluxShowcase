<template lang="pug">
UIGrid(:flex-child="true")
	UIPanel
		template(#header)
			span Application Cache Viewer
		UIDatatable(:dataProvider="dataProvider" :visibleFields="['key', 'type', 'strategy', 'lifetime']" :rowActions="rowActions")
	UIModal(ref="modalRef")
		template(#header)
			span Cache Data
		template(#content)
			UIGrid
				div
					span {{ selectedRow?.key }}
					span {{ selectedRow?.type }}
					span {{ selectedRow?.strategy }}
					span {{ selectedRow?.lifetime }}
				p {{ selectedRow?.data }}
		template(#footer)
			UIButton(type="success" @click="modalRef?.closeModal()") Close
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import { useNuxtApp } from '#app'
import { CacheProviderFactory } from '~/components/NUIToolkit/services/CacheProvider/CacheProviderFactory'
import { ECacheStrategy, type TDataRow } from '~/components/NUIToolkit/services/types'
import UIDatatable from '~/components/NUIToolkit/components/presentation/UIDatatable/UIDatatable.global.vue'

import { CClientSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CClientSideDataProvider'
import { RequestProvider } from '~/components/NUIToolkit/services/RequestProvider/RequestProvider'
import { useRemainingTime } from '~/components/NUIToolkit/composables/useRemainingTime'

	const { formatRemainingTime } = useRemainingTime()

	const modalRef = ref()
	const selectedRow = ref<TDataRow | null>(null)

	const cacheData = ref<Array<{ key: string, type: string, strategy: string, lifetime: any, data: any }>>([])
	const dataProvider = new CClientSideDataProvider({
		pageSize: 10,
	})
	const loadData = async () => {
		const allData: Array<{ key: string, type: string, strategy: string, lifetime: number, data: any }> = []

		// 1. Fetch Server-Side Cache Data (Application strategy is server-side)
		try {
			const requestProvider = new RequestProvider()
			const serverData = await requestProvider.request<Array<{ key: string, type: string, strategy: string, lifetime: number, data: any }>>('/api/debug/caches')
			if (serverData) {
				allData.push(...serverData)
			}
		} catch (e) {
			console.error('Failed to fetch server cache data', e)
		}

		const clientStrategies = [
			ECacheStrategy.Memory,
			ECacheStrategy.IndexedDB,
			ECacheStrategy.LocalStorage,
			ECacheStrategy.Cookie,
			ECacheStrategy.Session
		]

		// 2. Fetch Client-side Cache Data
		for (const strategy of clientStrategies) {
			try {
				const provider = CacheProviderFactory.getProvider(strategy)
				if (provider) {
					const keys = await provider.getKeyList()
					for (let fullKey of keys) {
						let keyToGet = fullKey
						const prefix = 'cache:'
						
						if (fullKey.startsWith(prefix)) {
							keyToGet = fullKey.substring(prefix.length)
						}
						
						if (!keyToGet) continue

						try {
							const val = await provider.get(keyToGet)
							if (val) {
								const remaining = await provider.getRemainingTime(keyToGet)
								allData.push({
									key: keyToGet,
									type: 'Browser',
									strategy: strategy,
									lifetime: remaining || 0,
									data: val
								})
							}
						} catch(e) {
							// Silent fail for individual keys
						}
					}
				}
			} catch (e) {
				// Silent fail for strategy
			}
		}

		// 3. Process Data for Display
		cacheData.value = allData.map(item => ({
			strategy: item.strategy,
			type: item.type,
			key: item.key,
			lifetime: formatRemainingTime(item.lifetime),
			data: item.data
		}))
		dataProvider.setData(cacheData.value)
	}

	const removeCache = async (row: TDataRow) => {
		try {
			if (row.type === 'Browser') {
				// Remove directly for browser-accessible strategies
				const provider = CacheProviderFactory.getProvider(row.strategy as ECacheStrategy)
				if (provider) {
					await provider.remove(row.key)
				}
			} else {
				// For purely server-side strategies like Application, call the debug API
				const requestProvider = new RequestProvider()
				await requestProvider.request('/api/debug/removeCache', {
					method: 'DELETE',
					body: {
						strategy: row.strategy,
						key: row.key
					}
				})
			}
			await loadData()
		} catch (e) {
			console.error('Failed to remove cache entry', e)
		}
	}

	const rowActions = ref([
		{
			label: 'View data',
			action: (row: TDataRow) => {
				modalRef.value?.openModal()
				selectedRow.value = row
			}
		},
		{
			label: 'Remove',
			action: (row: TDataRow) => {
				removeCache(row)
			}
		}
	])
	
	onMounted(() => {
		loadData()
	})
</script>
<style lang="scss" scoped>
</style>
