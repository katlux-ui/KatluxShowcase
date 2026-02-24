<script lang="ts" setup>
import { useUITabItemLogic, KTabItemDefaultProps, type KTabItemProps } from './KTabItem.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KTabItemDefault from '@katlux/toolkit/templates/default/components/KTabs/KTabItem.vue'

const props = defineProps(KTabItemDefaultProps)

const { isOpen, toggleTab } = useUITabItemLogic(props as KTabItemProps)

const templateComponent = useTemplateComponent('KTabItem', KTabItemDefault)

const templateProps = computed(() => ({
	title: props.title,
	isOpen: isOpen.value,
	toggleTab
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
