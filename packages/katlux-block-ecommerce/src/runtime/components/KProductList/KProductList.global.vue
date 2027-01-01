<script lang="ts" setup>
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import { KProductListDefaultProps } from './KProductList.logic'
import KProductListDefault from './KProductList.vue'

const props = defineProps(KProductListDefaultProps)

const emit = defineEmits<{
	(e: 'update:currentPage' | 'update:pageSize', value: number): void
}>()

const presetComponent = usePresetComponent('KProductList', KProductListDefault)
</script>

<template lang="pug">
component(
	:is="presetComponent"
	v-bind="props"
	@update:current-page="(val) => emit('update:currentPage', val)"
	@update:page-size="(val) => emit('update:pageSize', val)"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
