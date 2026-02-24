<script lang="ts" setup>
import { useUITabsLogic, KTabsDefaultProps, type KTabsProps } from './KTabs.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KTabsDefault from '@katlux/toolkit/templates/default/components/KTabs/KTabs.vue'

const props = defineProps(KTabsDefaultProps)

const { items, toggleItem, isOpen } = useUITabsLogic()

const templateComponent = useTemplateComponent('KTabs', KTabsDefault)

const templateProps = computed(() => ({
	items: items.value,
	toggleItem,
	isOpen
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
