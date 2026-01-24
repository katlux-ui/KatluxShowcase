<script lang="ts" setup>
import { useUITabsLogic, UITabsDefaultProps, type UITabsProps } from './UITabs.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UITabsDefault from '@nui/toolkit/templates/default/components/UITabs/UITabs.vue'

const props = defineProps(UITabsDefaultProps)

const { items, toggleItem, isOpen } = useUITabsLogic()

const templateComponent = useTemplateComponent('UITabs', UITabsDefault)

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
