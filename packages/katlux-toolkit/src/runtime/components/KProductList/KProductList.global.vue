<script lang="ts" setup>
import { useKProductListLogic, KProductListDefaultProps, type KProductListProps } from './KProductList.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KProductListDefault from '@katlux/toolkit/presets/default/components/KProductList/KProductList.vue'

const props = defineProps(KProductListDefaultProps)

const { isGrid, gridStyles, listStyles, items } = useKProductListLogic(props as unknown as KProductListProps)

const presetComponent = usePresetComponent('KProductList', KProductListDefault)

const templateProps = computed(() => ({
	dataProvider: props.dataProvider,
	layout: props.layout,
	rowActions: props.rowActions,
	gridColumns: props.gridColumns,
	gap: props.gap,
	isGrid: isGrid.value,
	gridStyles: gridStyles.value,
	listStyles: listStyles.value
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
