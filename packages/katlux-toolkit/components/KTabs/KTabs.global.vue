<script lang="ts" setup>
import { useUITabsLogic, KTabsDefaultProps, type KTabsProps } from './KTabs.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KTabsDefault from '@katlux/toolkit/presets/default/components/KTabs/KTabs.vue'

const props = defineProps(KTabsDefaultProps)

const { items, toggleItem, isOpen } = useUITabsLogic()

const presetComponent = usePresetComponent('KTabs', KTabsDefault)

const templateProps = computed(() => ({
	items: items.value,
	toggleItem,
	isOpen
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
