<script lang="ts" setup>
import { useKTabsLogic, KTabsDefaultProps, type KTabsProps, type KTabsEmits } from './KTabs.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KTabsDefault from '../../presets/default/components/KTabs/KTabs.vue'

const props = defineProps(KTabsDefaultProps)
const emit = defineEmits<KTabsEmits>()

const { items, openIndexes, toggleItem, isOpen, onTabKeyDown } = useKTabsLogic(
	props as KTabsProps,
	emit
)

defineExpose({
	openIndexes,
	toggleItem,
	isOpen,
	onTabKeyDown,
})

const presetComponent = usePresetComponent('KTabs', KTabsDefault)

const templateProps = computed(() => ({
	items: items.value,
	toggleItem,
	isOpen,
	onTabKeyDown
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
