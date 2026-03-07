<script lang="ts" setup>
import { useKProductListItemLogic, KProductListItemDefaultProps, type KProductListItemProps } from './KProductListItem.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KProductListItemDefault from '@katlux/toolkit/presets/default/components/KProductListItem/KProductListItem.vue'

const props = defineProps(KProductListItemDefaultProps)

const { hasActions, formattedPrice } = useKProductListItemLogic(props as KProductListItemProps)

const presetComponent = usePresetComponent('KProductListItem', KProductListItemDefault)

const templateProps = computed(() => ({
	item: props.item,
	rowActions: props.rowActions,
	hasActions: hasActions.value,
	formattedPrice: formattedPrice.value
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
