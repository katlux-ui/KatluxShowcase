<script lang="ts" setup>
import { useUIModalLogic, UIModalDefaultProps, type UIModalProps } from './UIModal.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIModalDefault from '@nui/toolkit/templates/default/components/UIModal/UIModal.vue'

const props = defineProps(UIModalDefaultProps)

const { opened, openModal, closeModal } = useUIModalLogic(props as UIModalProps)

defineExpose({
	openModal,
	closeModal,
})

const templateComponent = useTemplateComponent('UIModal', UIModalDefault)

const templateProps = computed(() => ({
	opened: opened.value,
	closeModal
}))
</script>

<template lang="pug">
component(:is="templateComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
