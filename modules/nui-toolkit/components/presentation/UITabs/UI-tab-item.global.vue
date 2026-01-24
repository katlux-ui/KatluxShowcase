<script lang="ts" setup>
import { useUITabItemLogic, UITabItemDefaultProps, type UITabItemProps } from './UITabItem.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UITabItemDefault from '@nui/toolkit/templates/default/components/UITabs/UITabItem.vue'

const props = defineProps(UITabItemDefaultProps)

const { isOpen, toggleTab } = useUITabItemLogic(props as UITabItemProps)

const templateComponent = useTemplateComponent('UITabItem', UITabItemDefault)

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
